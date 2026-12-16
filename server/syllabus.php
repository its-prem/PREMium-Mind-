<?php
/**
 * Upload to Hostinger premind/ as: syllabus.php
 *
 * PUBLIC, read-only. The website asks for the subjects the admin uploaded (Admin -> Syllabus).
 * They are stored in the pm_settings table under the key "syllabus" (no new table needed).
 *   GET syllabus.php?pdf=cse   -> the official syllabus PDF of one branch (uploaded in Admin -> Syllabus)
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET'], true);

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_settings.php';

// official syllabus of each branch: key "syllabus_pdfs" = { branch: { file, at } } (uploaded PDF) or { branch: { drive, at } } (Drive file id)
$pdfCfg = pm_setting_get($conn, 'syllabus_pdfs');
$pdfCfg = is_array($pdfCfg) ? $pdfCfg : [];

$want = (string)($_GET['pdf'] ?? '');
if ($want !== '') {
    $file = isset($pdfCfg[$want]['file']) ? basename((string)$pdfCfg[$want]['file']) : '';
    $path = __DIR__ . '/uploads/syllabus/' . $file;
    if ($file === '' || !is_file($path)) {
        http_response_code(404);
        echo json_encode(['status' => 'error', 'message' => 'PDF not found']);
        exit;
    }
    header('Content-Type: application/pdf');
    header('Content-Length: ' . filesize($path));
    header('Content-Disposition: inline; filename="syllabus.pdf"');
    header('Cache-Control: public, max-age=86400');   // a new upload gets a new ?v= number
    readfile($path);
    exit;
}

$pdfs = [];
$drive = [];
foreach ($pdfCfg as $branch => $p) {
    if (!is_array($p)) continue;
    if (!empty($p['file'])) $pdfs[$branch] = (int)($p['at'] ?? 0);
    elseif (!empty($p['drive'])) $drive[$branch] = (string)$p['drive'];
}

$cfg = pm_setting_get($conn, 'syllabus');
$subjects = (is_array($cfg) && isset($cfg['subjects']) && is_array($cfg['subjects'])) ? array_values($cfg['subjects']) : [];
echo json_encode(['status' => 'success', 'subjects' => $subjects, 'pdfs' => (object)$pdfs, 'drive' => (object)$drive]);
