<?php
/**
 * Upload to Hostinger premind/ as: video_lectures.php
 *
 * The lectures (title + video) of a Video course, for the people who bought it.
 *   GET/POST video_lectures.php?course_id=12      (login token in the X-PM-Session header)
 *
 * Answer: { status, title, count, lectures: [ { n, title, id, chapter } ], resources: [ { n, title, type, chapter, kind: drive|file|link, file, url } ] }
 *   - sent only to a buyer of the course (or an admin); the public store list (api.php) only says that the course has lectures.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET', 'POST']);

require_once __DIR__ . '/pm_session_token.php';
require_once __DIR__ . '/pm_orders.php';
require_once __DIR__ . '/pm_admin_emails.php';
require_once __DIR__ . '/pm_video.php';
include __DIR__ . '/db_connect.php';

function pm_vl_fail(string $msg, int $http, string $code): void {
    http_response_code($http);
    echo json_encode(['status' => 'error', 'message' => $msg, 'code' => $code]);
    exit;
}

$body  = pm_request_body();
$email = strtolower(trim(pm_session_email(pm_request_token($body))));
if ($email === '') pm_vl_fail('Please log in first.', 401, 'login_required');
require_once __DIR__ . '/pm_rate_limit.php';
if (!pm_rate_limit($conn, 'videolec:' . $email, 120, 600)) pm_vl_fail('Too many requests. Please wait a few minutes.', 429, 'rate_limited');
require_once __DIR__ . '/pm_user_guard.php';
pm_user_check($conn, $email);

$courseId = (int)($_GET['course_id'] ?? $body['course_id'] ?? 0);
if ($courseId <= 0) pm_vl_fail('Bad course id.', 400, 'bad_course');

$stmt = $conn->prepare('SELECT * FROM courses WHERE id = ? LIMIT 1');
$stmt->bind_param('i', $courseId);
$stmt->execute();
$row = $stmt->get_result()->fetch_assoc();
$stmt->close();
if (!$row) pm_vl_fail('Course not found.', 404, 'not_found');

$isAdmin = in_array($email, pm_admin_email_list(), true);
if (!$isAdmin && !pm_user_owns($conn, $email, $courseId)) {
    pm_vl_fail('Buy this course to watch it.', 403, 'not_owned');
}

// "app only" course: the lectures are given only to the real Android app (an admin too, so a test in Chrome shows what a student gets).
if ((int)($row['app_only'] ?? 0) === 1) {
    require_once __DIR__ . '/pm_pdf_access.php';
    if (!pm_is_native_app_request()) pm_vl_fail('This course can be opened only in the PREMium Mind app.', 403, 'app_only');
}

$list = pm_video_lectures_list($row['video_lectures'] ?? '');
if (!$list) pm_vl_fail('The lectures for this course are not added yet.', 404, 'no_lectures');

$out = [];
foreach ($list as $i => $l) $out[] = ['n' => $i + 1, 'title' => $l['title'], 'id' => $l['id'], 'chapter' => $l['chapter']];

$resources = [];
foreach (pm_video_resources_list($row['video_resources'] ?? '') as $i => $r) {
    $resources[] = [
        'n'       => $i,
        'title'   => $r['title'],
        'type'    => $r['type'],
        'chapter' => $r['chapter'],
        'kind'    => $r['drive'] !== '' ? 'drive' : ($r['file'] !== '' ? 'file' : 'link'),
        'file'    => $r['drive'] !== '' ? '' : $r['file'],
        'url'     => $r['drive'] !== '' || $r['file'] !== '' ? '' : $r['url'],
    ];
}

echo json_encode([
    'status'   => 'success',
    'title'    => (string)($row['title'] ?? ''),
    'count'    => count($out),
    'lectures' => $out,
    // lecture notes and books of the course, for the buyer. A Google Drive file id is never sent: a PDF is opened with
    // video_resource.php?course_id=..&n=<number>, which reads it from Drive on the server.
    'resources' => $resources,
]);
