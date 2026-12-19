<?php
/**
 * Upload to Hostinger premind/ as: ekalyan_notices.php   (needs pm_cors.php)
 *
 * The public Notice Board lines from the eKalyan home page (no login, no student data), kept for one hour.
 *   GET ekalyan_notices.php -> { status:'success', items:['...'], fetched:'2026-12-19T10:00:00+05:30' }
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET']);

$cache = __DIR__ . '/ekalyan_notices_cache.json';
$old = is_file($cache) ? json_decode((string)file_get_contents($cache), true) : null;
if (is_array($old) && time() - (int)filemtime($cache) < 3600) {
    echo json_encode(['status' => 'success'] + $old, JSON_UNESCAPED_UNICODE);
    exit;
}

$page = '';
$ch = curl_init('https://ekalyan.cgg.gov.in/');
curl_setopt_array($ch, [
    CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
    CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_MAXREDIRS      => 3,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT        => 25,
    CURLOPT_WRITEFUNCTION  => function ($c, $chunk) use (&$page) {
        if (strlen($page) + strlen($chunk) > 2 * 1024 * 1024) return 0;
        $page .= $chunk;
        return strlen($chunk);
    },
]);
$ok = curl_exec($ch) !== false && (int)curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200;
curl_close($ch);

$items = [];
$page = preg_replace('~<!--.*?-->~s', '', $page) ?? '';
if ($ok && preg_match('~<ul[^>]*class="notice-list"[^>]*>(.*?)</ul>~s', $page, $list)) {
    preg_match_all('~<li[^>]*>(.*?)</li>~s', $list[1], $lines);
    foreach ($lines[1] as $line) {
        $text = trim((string)preg_replace('~\s+~u', ' ', html_entity_decode(strip_tags($line), ENT_QUOTES, 'UTF-8')));
        if ($text !== '') $items[] = substr($text, 0, 300);
        if (count($items) >= 10) break;
    }
}

if ($items) {
    $old = ['items' => $items, 'fetched' => date('c')];
    @file_put_contents($cache, json_encode($old, JSON_UNESCAPED_UNICODE), LOCK_EX);
}
if (!is_array($old)) {
    http_response_code(502);
    echo json_encode(['status' => 'error', 'message' => 'Could not read eKalyan notices.']);
    exit;
}
// eKalyan not reachable: the last copy is shown with its own date
echo json_encode(['status' => 'success'] + $old, JSON_UNESCAPED_UNICODE);
