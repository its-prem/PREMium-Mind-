<?php
/**
 * Upload to Hostinger premind/ as: jut_notices.php   (needs jut_lib.php, pm_cors.php, pm_settings.php, db_connect.php)
 *
 * PUBLIC, read-only. Reads the notices from the JUT website and gives them to our website.
 *   GET jut_notices.php            -> { latest: [...], archive: [...] }   (refreshed every 30 minutes)
 *   GET jut_notices.php?file=KEY   -> the PDF of one listed notice, so it opens in our own reader
 *
 * ?file= only takes the key of a notice already in the list, never an address from the visitor.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET'], true);

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/jut_lib.php';

$data = pm_jut_list($conn);

$key = (string)($_GET['file'] ?? '');
if ($key !== '') {
    $item = null;
    foreach (array_merge($data['latest'], $data['archive']) as $n) {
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
