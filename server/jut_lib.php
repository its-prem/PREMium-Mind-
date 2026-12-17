<?php
/**
 * Upload to Hostinger premind/ as: jut_lib.php
 * Reads the notices from the JUT website. Used by jut_notices.php and jut_push.php (needs pm_settings.php).
 */
require_once __DIR__ . '/pm_settings.php';

const JUT_PAGE = 'https://jutranchi.ac.in/?page_id=1113';
const JUT_KEEP = 1800;              // seconds before the page is read again
const JUT_MAX  = 30 * 1048576;      // biggest file we copy

/** Downloads an https address into a string. Returns '' when it fails or is too big. */
function pm_jut_get(string $url, int $max, int $timeout): string {
    if (!function_exists('curl_init')) return '';
    $body = '';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 4,
        CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
        CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (compatible; NoticeReader/1.0)',
        CURLOPT_WRITEFUNCTION  => function ($c, $chunk) use (&$body, $max) {
            if (strlen($body) + strlen($chunk) > $max) return 0;
            $body .= $chunk;
            return strlen($chunk);
        },
    ]);
    $ok = curl_exec($ch) !== false && (int)curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200;
    curl_close($ch);
    return $ok ? $body : '';
}

function pm_jut_drive_id(string $url): string {
    return preg_match('~^https://(?:drive|docs)\.google\.com/(?:file/d/|open\?id=|uc\?(?:export=[a-z]+&)?id=)([A-Za-z0-9_-]{20,80})~', $url, $m) ? $m[1] : '';
}

/** One notice: what it is decides how the website opens it. Returns null for unusable links. */
function pm_jut_item(string $title, string $href, int $time): ?array {
    $url = preg_replace('~^http://(?=(?:www\.)?jutranchi\.ac\.in)~i', 'https://', trim($href));
    $title = trim((string)preg_replace('/\s+/u', ' ', $title));
    if ($title === '' || !preg_match('~^https?://~i', $url)) return null;
    $path = strtolower((string)parse_url($url, PHP_URL_PATH));
    $ours = (bool)preg_match('~^https://(?:www\.)?jutranchi\.ac\.in/~i', $url);
    $drive = pm_jut_drive_id($url);
    if ($drive !== '') $type = 'drive';
    elseif (preg_match('/\.(jpe?g|png|webp|gif)$/', $path)) $type = 'image';
    elseif ($ours && substr($path, -4) === '.pdf') $type = 'pdf';
    else $type = 'link';
    $item = ['key' => md5($url), 'title' => $title, 'url' => $url, 'type' => $type, 'date' => $time ? date('Y-m-d', $time) : ''];
    if ($drive !== '') $item['drive'] = $drive;
    return $item;
}

function pm_jut_parse(string $html): array {
    $doc = new DOMDocument();
    libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8">' . $html);
    libxml_clear_errors();
    $x = new DOMXPath($doc);
    $latest = [];
    $archive = [];
    // the side boxes "Notice" and "Latest News": the new notices, each with its date
    foreach ($x->query('//div[contains(@class,"boxsidebar")]//li/a[@href]') as $a) {
        $date = '';
        $title = '';
        foreach ($a->childNodes as $n) {
            if ($n->nodeName === 'span') $date = $n->textContent;
            else $title .= $n->textContent;
        }
        $date = trim((string)preg_replace('/[\s\x{00A0}]+/u', ' ', $date));
        $item = pm_jut_item($title, $a->getAttribute('href'), (int)strtotime($date));
        if ($item) $latest[$item['key']] = $item;
    }
    // the table of the page (Sl.No | Title | Download), oldest first there
    foreach ($x->query('//article//table//tr') as $tr) {
        $td = $x->query('./td', $tr);
        if ($td->length < 3) continue;
        $a = $x->query('.//a[@href]', $td->item(2))->item(0);
        if (!$a) continue;
        $item = pm_jut_item($td->item(1)->textContent, $a->getAttribute('href'), 0);
        if ($item) $archive[] = $item;
    }
    $latest = array_values($latest);
    usort($latest, function ($p, $q) { return strcmp($q['date'], $p['date']); });
    return ['latest' => $latest, 'archive' => array_reverse($archive)];
}

/** The saved list, read again from JUT when it is older than JUT_KEEP (or when $force). */
function pm_jut_list(mysqli $conn, bool $force = false): array {
    $data = pm_setting_get($conn, 'jut_notices');
    $data = is_array($data) ? $data : ['at' => 0, 'latest' => [], 'archive' => []];
    if (!$force && time() - (int)$data['at'] <= JUT_KEEP) return $data;
    $html = pm_jut_get(JUT_PAGE, 3 * 1048576, 20);
    $new = $html !== '' ? pm_jut_parse($html) : ['latest' => [], 'archive' => []];
    if ($new['latest'] || $new['archive']) {
        $data = ['at' => time()] + $new;
    } else {
        $data['at'] = time() - JUT_KEEP + 300; // JUT is down: keep the old list, try again in 5 minutes
    }
    pm_setting_set($conn, 'jut_notices', $data);
    return $data;
}
