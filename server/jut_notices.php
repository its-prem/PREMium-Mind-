<?php
/**
 * Upload to Hostinger premind/ as: jut_notices.php   (needs jut_lib.php, pm_cors.php, pm_settings.php, db_connect.php)
 *
 * PUBLIC, read-only. Reads the notices from the JUT website and gives them to our website.
 *   GET jut_notices.php            -> { latest: [...], archive: [...] }   (refreshed every 30 minutes)
 *   GET jut_notices.php?older=1    -> { items, more }: every PDF JUT uploaded, newest first, by page
 *   GET jut_notices.php?file=KEY   -> the PDF of one listed notice, so it opens in our own reader (&page=N for an older one)
 *
 * ?file= only takes the key of a notice already in the list, never an address from the visitor.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET'], true);

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/jut_lib.php';

$older = (int)($_GET['older'] ?? 0);
if ($older > 0) {
    $o = pm_jut_older($conn, min($older, 200));
    echo json_encode($o === null ? ['status' => 'error', 'message' => 'JUT is not answering']
        : ['status' => 'success', 'items' => $o['items'], 'more' => !empty($o['more'])], JSON_UNESCAPED_UNICODE);
    exit;
}

$data = pm_jut_list($conn);

$key = (string)($_GET['file'] ?? '');
if ($key !== '') {
    $item = null;
    $page = (int)($_GET['page'] ?? 0);
    $known = $page > 0 ? (pm_jut_older($conn, min($page, 200))['items'] ?? []) : array_merge($data['latest'], $data['archive']);
    foreach ($known as $n) {
        if ($n['key'] === $key) { $item = $n; break; }
    }
    $path = '';
    if ($item && ($item['type'] === 'pdf' || $item['type'] === 'drive')) {
        $dir = __DIR__ . '/uploads/notices/';
        $path = $dir . $key . '.pdf';
        if (!is_file($path)) {
            $src = $item['type'] === 'drive'
                ? 'https://drive.usercontent.google.com/download?export=download&confirm=t&id=' . rawurlencode($item['drive'])
                : str_replace(' ', '%20', $item['url']);
            $pdf = pm_jut_get($src, JUT_MAX, 60);
            if (strncmp($pdf, '%PDF-', 5) !== 0 || (!is_dir($dir) && !@mkdir($dir, 0755, true))) $path = '';
            elseif (@file_put_contents($path, $pdf, LOCK_EX) === false) $path = '';
        }
    }
    if ($path === '') {
        http_response_code(404);
        echo json_encode(['status' => 'error', 'message' => 'File not available']);
        exit;
    }
    header('Content-Type: application/pdf');
    header('Content-Length: ' . filesize($path));
    header('Content-Disposition: inline; filename="notice.pdf"');
    header('Cache-Control: public, max-age=86400');
    readfile($path);
    exit;
}

$out = ['status' => 'success', 'latest' => $data['latest'], 'archive' => $data['archive']];
if (!$data['latest'] && !$data['archive'] && !empty($data['why'])) $out['why'] = $data['why']; // why the list is empty
echo json_encode($out, JSON_UNESCAPED_UNICODE);

// The list was read from JUT just now: once this visitor has the answer, alert the subscribers about new notices.
if (!empty($GLOBALS['pm_jut_fresh']) && is_file(__DIR__ . '/jut_push_lib.php')) {
    ignore_user_abort(true);
    @set_time_limit(120);
    if (function_exists('litespeed_finish_request')) litespeed_finish_request();
    elseif (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    require_once __DIR__ . '/jut_push_lib.php';
    pm_push_table($conn);
    try { pm_push_check($conn, $data, 'visit'); } catch (Throwable $e) { error_log('jut alert: ' . $e->getMessage()); }
}
