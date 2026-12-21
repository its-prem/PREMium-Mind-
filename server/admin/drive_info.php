<?php
/**
 * Upload to Hostinger premind/admin/ as: drive_info.php
 *
 * Admin only. The file names of Google Drive files, so the admin does not have to type a title:
 *   POST { urls: [ "<drive link>", ... ] }   ->   { status, names: [ { name } | { name: "", error } ] }   (same order as urls, at most 40)
 * The name is read from the public Drive page of the file ("Anyone with the link"); ".pdf" is cut off.
 */
require_once __DIR__ . '/_boot.php';
require_once __DIR__ . '/../pm_video.php';
pm_admin_require();
if (!pm_rate_limit($conn, 'driveinfo:' . pm_client_ip(), 60, 600)) pm_admin_fail('Too many tries. Please wait a few minutes.', 429, 'rate_limited');

$urls = pm_in('urls', []);
if (!is_array($urls)) $urls = [];
$urls = array_slice(array_values($urls), 0, 40);

$names = [];
$handles = [];
$mh = curl_multi_init();
foreach ($urls as $k => $u) {
    $id = pm_drive_file_id((string)$u);
    if ($id === '' && preg_match('/^[\w-]{25,}$/', trim((string)$u))) $id = trim((string)$u);
    $names[$k] = ['name' => '', 'error' => 'Not a Google Drive file link.'];
    if ($id === '' || !function_exists('curl_init')) continue;
    $ch = curl_init('https://drive.google.com/file/d/' . rawurlencode($id) . '/view?hl=en');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 3,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_ENCODING       => '',
        CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
        CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_HTTPHEADER     => ['Accept-Language: en-US,en;q=0.9'],
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    ]);
    curl_multi_add_handle($mh, $ch);
    $handles[$k] = $ch;
}
if ($handles) {
    do {
        $status = curl_multi_exec($mh, $running);
        if ($running) curl_multi_select($mh, 1.0);
    } while ($running > 0 && $status === CURLM_OK);
}
foreach ($handles as $k => $ch) {
    $html = (string)curl_multi_getcontent($ch);
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_multi_remove_handle($mh, $ch);
    curl_close($ch);
    if ($http !== 200 || !preg_match('#<title>(.*?)</title>#is', $html, $m)) {
        $names[$k] = ['name' => '', 'error' => 'Could not read this file. Is it shared as "Anyone with the link"?'];
        continue;
    }
    $t = trim(html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    $t = preg_replace('/\s*-\s*Google Drive\s*$/i', '', $t) ?? $t;
    $t = preg_replace('/\.pdf$/i', '', trim($t)) ?? $t;
    $t = trim($t);
    if ($t === '' || stripos($t, 'Sign in') === 0 || stripos($t, 'Google Drive') === 0) {
        $names[$k] = ['name' => '', 'error' => 'Could not read this file. Is it shared as "Anyone with the link"?'];
        continue;
    }
    if (function_exists('mb_substr')) $t = mb_substr($t, 0, 150);
    $names[$k] = ['name' => $t];
}
curl_multi_close($mh);
pm_admin_ok(['names' => array_values($names)]);
