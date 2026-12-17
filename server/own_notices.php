<?php
/**
 * Upload to Hostinger premind/ as: own_notices.php   (needs pm_cors.php, pm_settings.php, db_connect.php)
 *
 * PUBLIC, read-only. The notices the admin wrote (Admin -> Notice board).
 *   GET own_notices.php            -> { items: [{ id, title, text, date, link, file: ''|'pdf'|'image' }] }
 *   GET own_notices.php?file=ID    -> the PDF or photo of that notice
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET'], true);

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_settings.php';

$saved = pm_setting_get($conn, 'own_notices');
$items = is_array($saved) && isset($saved['items']) && is_array($saved['items']) ? $saved['items'] : [];
$site = pm_setting_get($conn, 'site');
if (is_array($site) && isset($site['noticeBoard']) && empty($site['noticeBoard'])) $items = []; // board switched off

$want = (string)($_GET['file'] ?? '');
if ($want !== '') {
    foreach ($items as $n) {
        if (($n['id'] ?? '') !== $want || empty($n['file'])) continue;
        $path = __DIR__ . '/uploads/notices/' . basename((string)$n['file']);
        if (!is_file($path)) break;
        $types = ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
        header('Content-Type: ' . ($types[pathinfo($path, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
        header('Content-Length: ' . filesize($path));
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: public, max-age=86400');
        readfile($path);
        exit;
    }
    http_response_code(404);
    echo json_encode(['status' => 'error', 'message' => 'File not available']);
    exit;
}

$out = [];
foreach ($items as $n) {
    $ext = pathinfo((string)($n['file'] ?? ''), PATHINFO_EXTENSION);
    $out[] = [
        'id'    => (string)($n['id'] ?? ''),
        'title' => (string)($n['title'] ?? ''),
        'text'  => (string)($n['text'] ?? ''),
        'date'  => (string)($n['date'] ?? ''),
        'link'  => (string)($n['link'] ?? ''),
        'file'  => $ext === '' ? '' : ($ext === 'pdf' ? 'pdf' : 'image'),
    ];
}
echo json_encode(['status' => 'success', 'items' => $out], JSON_UNESCAPED_UNICODE);
