<?php
/**
 * Upload to Hostinger premind/ as: jut_lib.php
 * Reads the notices from the JUT website. Used by jut_notices.php and jut_push.php (needs pm_settings.php).
 */
require_once __DIR__ . '/pm_settings.php';

const JUT_PAGE = 'https://jutranchi.ac.in/?page_id=1113';
const JUT_KEEP = 1800;              // seconds before the page is read again
const JUT_MAX  = 30 * 1048576;      // biggest file we copy

/**
 * jutranchi.ac.in sends only its own certificate, not the GoDaddy one between it and the trusted root,
 * so a Linux server refuses it. This adds that missing certificate to a copy of the server's trusted
 * list (the check stays ON). Returns the path of that list, or '' to use the normal one.
 */
function pm_jut_ca(): string {
    $file = __DIR__ . '/uploads/notices/jut_ca.pem';
    if (is_file($file) && time() - filemtime($file) < 30 * 86400) return $file;
    $system = '';
    $places = [(string)ini_get('curl.cainfo'), openssl_get_cert_locations()['default_cert_file'] ?? '',
        '/etc/pki/tls/certs/ca-bundle.crt', '/etc/ssl/certs/ca-certificates.crt'];
    foreach ($places as $p) {
        if ($p !== '' && @is_readable($p)) { $system = $p; break; }
    }
    if ($system === '') return '';
    // the address written inside JUT's certificate (plain http, so what comes back is checked below)
    $ch = curl_init('http://certificates.godaddy.com/repository/gdig2.crt');
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 20]);
    $raw = (string)curl_exec($ch);
    curl_close($ch);
    if ($raw === '' || strlen($raw) > 20000) return '';
    $pem = strpos($raw, '-----BEGIN') !== false ? $raw
        : "-----BEGIN CERTIFICATE-----\n" . chunk_split(base64_encode($raw), 64, "\n") . "-----END CERTIFICATE-----\n";
    // accept it only if a root the server already trusts has signed it
    if (openssl_x509_checkpurpose($pem, X509_PURPOSE_ANY, [$system]) !== true) return '';
    $dir = dirname($file);
    if (!is_dir($dir) && !@mkdir($dir, 0755, true)) return '';
    return @file_put_contents($file, file_get_contents($system) . "\n" . $pem, LOCK_EX) !== false ? $file : '';
}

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
    if (preg_match('~^https://(?:www\.)?jutranchi\.ac\.in/~i', $url)) {
        $ca = pm_jut_ca();
        if ($ca !== '') curl_setopt($ch, CURLOPT_CAINFO, $ca);
    }
    $ok = curl_exec($ch) !== false && (int)curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200;
    $GLOBALS['pm_jut_http'] = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if (!$ok) $GLOBALS['pm_jut_why'] = curl_errno($ch) . ': ' . curl_error($ch) . ' (HTTP ' . (int)curl_getinfo($ch, CURLINFO_HTTP_CODE) . ')';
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

const JUT_MEDIA = 'https://jutranchi.ac.in/?rest_route=/wp/v2/media&mime_type=application/pdf&per_page=100&_fields=date,title,source_url&page=';

/**
 * Every PDF JUT ever uploaded, newest first, up to 100 to a page (JUT hides some, so a page is often shorter): how students look further back than the
 * side boxes. The title is what JUT named the file. Saved per page (page 1 for 30 minutes, older for a day).
 */
function pm_jut_older(mysqli $conn, int $page): ?array {
    $key = 'jut_media_' . $page;
    $saved = pm_setting_get($conn, $key);
    if (isset($saved['items']) && time() - (int)$saved['at'] < ($page === 1 ? JUT_KEEP : 86400)) return $saved;
    $GLOBALS['pm_jut_http'] = 0;
    $body = pm_jut_get(JUT_MEDIA . $page, 2 * 1048576, 30);
    $rows = $body === '' ? null : json_decode($body, true);
    $items = [];
    $valid = is_array($rows) && (!$rows || isset($rows[0]));
    if ($valid) {
        foreach ($rows as $r) {
            if (empty($r['source_url'])) continue;
            $title = html_entity_decode((string)($r['title']['rendered'] ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8');
            $title = (string)preg_replace('/[_\-]+/', ' ', $title);
            $item = pm_jut_item($title !== '' ? $title : 'JUT document', (string)$r['source_url'], (int)strtotime((string)($r['date'] ?? '')));
            if ($item) $items[] = $item;
        }
    }
    if (!$valid) {
        if (is_array($saved)) return $saved;
        // "400" is WordPress saying there is no such page: the end. Anything else is a failure to retry.
        return $GLOBALS['pm_jut_http'] === 400 ? ['at' => 0, 'items' => [], 'more' => false] : null;
    }
    $data = ['at' => time(), 'items' => $items, 'more' => true];
    pm_setting_set($conn, $key, $data);
    return $data;
}

/** The saved list, read again from JUT when it is older than JUT_KEEP (or when $force). */
function pm_jut_list(mysqli $conn, bool $force = false): array {
    $data = pm_setting_get($conn, 'jut_notices');
    $data = is_array($data) ? $data : ['at' => 0, 'latest' => [], 'archive' => []];
    $empty = empty($data['latest']) && empty($data['archive']);
    // an empty list is tried again after a minute, a filled one after JUT_KEEP
    if (!$force && time() - (int)$data['at'] <= ($empty ? 60 : JUT_KEEP)) return $data;
    $html = pm_jut_get(JUT_PAGE, 3 * 1048576, 20);
    $new = $html !== '' ? pm_jut_parse($html) : ['latest' => [], 'archive' => []];
    if ($new['latest'] || $new['archive']) {
        $data = ['at' => time()] + $new;
        $GLOBALS['pm_jut_fresh'] = true; // read just now: jut_notices.php then looks for new ones to alert about
    } else {
        $data['at'] = $empty ? time() : time() - JUT_KEEP + 300; // JUT is down: keep the old list, try again soon
        $data['why'] = (string)($GLOBALS['pm_jut_why'] ?? 'page read, but no notices found in it');
    }
    pm_setting_set($conn, 'jut_notices', $data);
    return $data;
}
