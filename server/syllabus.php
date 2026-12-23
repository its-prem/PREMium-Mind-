<?php
/**
 * Upload to Hostinger premind/ as: syllabus.php
 *
 * PUBLIC, read-only. The website asks for the subjects the admin uploaded (Admin -> Syllabus).
 * They are stored in the pm_settings table under the key "syllabus" (no new table needed).
 *   GET syllabus.php?pdf=cse   -> the official syllabus PDF of one branch (uploaded in Admin -> Syllabus)
 *                                 A Google Drive link is downloaded once, kept here and served the same way,
 *                                 so the website shows it in its own reader (no Drive share button or page count).
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET'], true);

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_settings.php';

// official syllabus of each branch: key "syllabus_pdfs" = { branch: { file, at } } (uploaded PDF) or { branch: { drive, at } } (Drive file id)
$pdfCfg = pm_setting_get($conn, 'syllabus_pdfs');
$pdfCfg = is_array($pdfCfg) ? $pdfCfg : [];

/** Local copy of a public Drive PDF (max 30 MB). Returns '' when it cannot be fetched. */
function pm_drive_pdf(string $id, int $at): string {
    if (!preg_match('/^[A-Za-z0-9_-]{20,80}$/', $id) || !function_exists('curl_init')) return '';
    $dir = __DIR__ . '/uploads/syllabus/';
    $path = $dir . 'drive_' . $id . '_' . $at . '.pdf'; // saving the link again fetches a fresh copy
    if (is_file($path)) return $path;
    if (!is_dir($dir) && !@mkdir($dir, 0755, true)) return '';
    $tmp = $path . '.' . bin2hex(random_bytes(4)) . '.part';
    $out = @fopen($tmp, 'wb');
    if (!$out) return '';
    $size = 0;
    $ch = curl_init('https://drive.usercontent.google.com/download?export=download&confirm=t&id=' . rawurlencode($id));
    curl_setopt_array($ch, [
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 4,
        CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT        => 60,
        CURLOPT_WRITEFUNCTION  => function ($c, $chunk) use ($out, &$size) {
            $size += strlen($chunk);
            return $size > 30 * 1048576 ? 0 : (int)fwrite($out, $chunk); // 0 stops the download
        },
    ]);
    $ok = curl_exec($ch) !== false && (int)curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200;
    curl_close($ch);
    fclose($out);
    // a private file answers with a sign-in page, not a PDF
    if ($ok && (string)@file_get_contents($tmp, false, null, 0, 5) === '%PDF-' && @rename($tmp, $path)) return $path;
    @unlink($tmp);
    return '';
}

$want = (string)($_GET['pdf'] ?? '');
if ($want !== '') {
    $file = isset($pdfCfg[$want]['file']) ? basename((string)$pdfCfg[$want]['file']) : '';
    $path = $file !== '' ? __DIR__ . '/uploads/syllabus/' . $file : '';
    if ($path === '' && !empty($pdfCfg[$want]['drive'])) {
        $path = pm_drive_pdf((string)$pdfCfg[$want]['drive'], (int)($pdfCfg[$want]['at'] ?? 0));
    }
    if ($path === '' || !is_file($path)) {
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
$json = (string)json_encode(['status' => 'success', 'subjects' => $subjects, 'pdfs' => (object)$pdfs, 'drive' => (object)$drive]);

// The browser keeps its copy and only asks if it changed: an unchanged list costs an empty 304 instead of 130 KB
$tag = md5($json);
header('Cache-Control: no-cache');
header('ETag: W/"' . $tag . '"');
if (strpos((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''), $tag) !== false) {
    http_response_code(304);
    exit;
}
echo $json;
