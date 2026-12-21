<?php
/**
 * Upload to Hostinger premind/ as: video_resource.php
 *
 * One lecture-notes / book PDF of a Video course, for the people who bought it (or an admin).
 *   GET video_resource.php?course_id=12&n=0      (login token in the X-PM-Session header)
 *
 * The teacher keeps the PDF on Google Drive ("Anyone with the link"); this server reads it from Drive when it is opened
 * (and keeps a copy for 7 days under a name nobody can guess), and answers with the PDF itself. The student never gets the
 * Drive address. Same idea as the JUT syllabus files (jut_syllabus.php).
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET', 'POST']);

require_once __DIR__ . '/pm_session_token.php';
require_once __DIR__ . '/pm_orders.php';
require_once __DIR__ . '/pm_admin_emails.php';
require_once __DIR__ . '/pm_video.php';
require_once __DIR__ . '/pm_load_secrets.php';
include __DIR__ . '/db_connect.php';

function pm_vr_fail(string $msg, int $http, string $code): void {
    http_response_code($http);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['status' => 'error', 'message' => $msg, 'code' => $code]);
    exit;
}

$body  = pm_request_body();
$email = strtolower(trim(pm_session_email(pm_request_token($body))));
if ($email === '') pm_vr_fail('Please log in first.', 401, 'login_required');
require_once __DIR__ . '/pm_rate_limit.php';
if (!pm_rate_limit($conn, 'videores:' . $email, 60, 600)) pm_vr_fail('Too many requests. Please wait a few minutes.', 429, 'rate_limited');
require_once __DIR__ . '/pm_user_guard.php';
pm_user_check($conn, $email);

$isAdmin = in_array($email, pm_admin_email_list(), true);
$dir = __DIR__ . '/uploads/videores/';

/** Sends a PDF file and stops. */
function pm_vr_send(string $path): void {
    header('Content-Type: application/pdf');
    header('Content-Length: ' . filesize($path));
    header('Content-Disposition: inline; filename="document.pdf"');
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    readfile($path);
    exit;
}

/** A Drive file as a PDF on this server (kept 7 days under a name nobody can guess), or '' when Drive cannot give it. */
function pm_vr_drive_copy(string $drive, string $dir): string {
    $path = $dir . substr(hash_hmac('sha256', $drive, pm_pdf_hmac_secret() . 'videores'), 0, 40) . '.pdf';
    if (!is_file($path) || time() - filemtime($path) > 7 * 86400) {
        [$saved, $err] = pm_drive_download_pdf($drive, 60 * 1048576, __DIR__);
        if ($err === '') {
            if (!is_dir($dir)) @mkdir($dir, 0755, true);
            @rename(__DIR__ . '/' . $saved, $path);
        }
    }
    return is_file($path) ? $path : '';
}

// an admin looking at a row before it is saved: ?drive=<file id or link> or ?file=uploads/pdfs/x.pdf
if ($isAdmin && (isset($_GET['drive']) || isset($_GET['file']))) {
    if (isset($_GET['file'])) {
        $f = (string)$_GET['file'];
        if (!preg_match('#^uploads/pdfs/[\w.-]+\.pdf$#', $f) || !is_file(__DIR__ . '/' . $f)) pm_vr_fail('File not found.', 404, 'not_found');
        pm_vr_send(__DIR__ . '/' . $f);
    }
    $d = trim((string)$_GET['drive']);
    $id = preg_match('/^[\w-]{20,100}$/', $d) ? $d : pm_drive_file_id($d);
    if ($id === '') pm_vr_fail('Not a Google Drive file link.', 400, 'bad_request');
    $path = pm_vr_drive_copy($id, $dir);
    if ($path === '') pm_vr_fail('Drive could not give this file. Is it shared as "Anyone with the link"?', 502, 'unavailable');
    pm_vr_send($path);
}

$courseId = (int)($_GET['course_id'] ?? $body['course_id'] ?? 0);
$n = isset($_GET['n']) ? (int)$_GET['n'] : (int)($body['n'] ?? -1);
if ($courseId <= 0 || $n < 0) pm_vr_fail('Bad request.', 400, 'bad_request');

$stmt = $conn->prepare('SELECT * FROM courses WHERE id = ? AND is_deleted = 0 LIMIT 1');
$stmt->bind_param('i', $courseId);
$stmt->execute();
$row = $stmt->get_result()->fetch_assoc();
$stmt->close();
if (!$row) pm_vr_fail('Course not found.', 404, 'not_found');

if (!$isAdmin && !pm_user_owns($conn, $email, $courseId)) pm_vr_fail('Buy this course to read this.', 403, 'not_owned');
if ((int)($row['app_only'] ?? 0) === 1) {
    require_once __DIR__ . '/pm_pdf_access.php';
    if (!pm_is_native_app_request()) pm_vr_fail('This course can be opened only in the PREMium Mind app.', 403, 'app_only');
}

$list = pm_video_resources_list($row['video_resources'] ?? '');
if (!isset($list[$n]) || $list[$n]['drive'] === '') pm_vr_fail('File not found.', 404, 'not_found');
$drive = $list[$n]['drive'];

$path = pm_vr_drive_copy($drive, $dir);
if ($path === '') pm_vr_fail('This PDF is not available right now. Please try again later.', 502, 'unavailable');
pm_vr_send($path);
