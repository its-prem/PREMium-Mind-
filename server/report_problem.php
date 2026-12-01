<?php
/**
 * Upload to Hostinger premind/ as: report_problem.php
 *
 * A student who owns a product tells the admin about a problem with it (the "Report" button of My Courses, shown when the
 * admin switched "Show Report button" ON for that product). The admin reads it in Admin -> Reports.
 *   POST  report_problem.php   { "course_id": 12, "message": "The PDF page 4 is blank" }      (login token in the X-PM-Session header)
 * Answer: { status: "success", message } or { status: "error", message, code }
 * Who sends it comes ONLY from the signed login token.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['POST']);

require_once __DIR__ . '/pm_session_token.php';
require_once __DIR__ . '/pm_orders.php';
include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_rate_limit.php';

function pm_rep_fail(string $msg, int $http, string $code): void {
    http_response_code($http);
    echo json_encode(['status' => 'error', 'message' => $msg, 'code' => $code]);
    exit;
}

$body  = pm_request_body();
$email = strtolower(trim(pm_session_email(pm_request_token($body))));
if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) pm_rep_fail('Please log in again.', 401, 'login_required');
if (!pm_rate_limit($conn, 'report:' . $email, 6, 3600)) pm_rep_fail('You have sent many reports. Please wait a while.', 429, 'rate_limited');
require_once __DIR__ . '/pm_user_guard.php';
pm_user_check($conn, $email);

$courseId = (int)($body['course_id'] ?? 0);
$message  = trim(str_replace("\r\n", "\n", (string)($body['message'] ?? '')));
if ($courseId <= 0) pm_rep_fail('Bad product.', 400, 'bad_course');
if (mb_strlen($message) < 5) pm_rep_fail('Please describe the problem (at least a few words).', 400, 'bad_message');
if (mb_strlen($message) > 1000) $message = mb_substr($message, 0, 1000);

// only a student who really owns the product can report on it
pm_orders_ensure_tables($conn);
if (!pm_user_owns($conn, $email, $courseId)) pm_rep_fail('You can report only a product you own.', 403, 'not_owned');

// the table exists on the live server already; this only creates it on a fresh database
$conn->query("CREATE TABLE IF NOT EXISTS reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    course_id INT NOT NULL,
    message TEXT NOT NULL,
    screenshot VARCHAR(255) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

// one open report per student and product: a second one is not needed until the first is answered
$chk = $conn->prepare("SELECT id FROM reports WHERE email = ? AND course_id = ? AND status = 'pending' LIMIT 1");
if ($chk) {
    $chk->bind_param('si', $email, $courseId);
    $chk->execute();
    $chk->store_result();
    if ($chk->num_rows > 0) {
        echo json_encode(['status' => 'success', 'message' => 'Your earlier report is still open. The admin will look at it soon.']);
        exit;
    }
    $chk->close();
}

$stmt = $conn->prepare("INSERT INTO reports (email, course_id, message, status) VALUES (?, ?, ?, 'pending')");
if (!$stmt) pm_rep_fail('Could not save the report. Please try again.', 500, 'db');
$stmt->bind_param('sis', $email, $courseId, $message);
if (!$stmt->execute()) pm_rep_fail('Could not save the report. Please try again.', 500, 'db');

echo json_encode(['status' => 'success', 'message' => 'Report sent. The admin will look at it soon.']);
