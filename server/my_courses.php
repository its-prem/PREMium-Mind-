<?php
/**
 * Upload to Hostinger premind/ as: my_courses.php
 *
 * The courses the logged-in user owns (ids + when they bought them).
 * The new website uses it to show "Purchased" on store cards and to fill My Courses.
 * Identity comes only from the signed login token.
 *
 * GET -> { "status":"success", "courses":[ { "course_id":12, "purchased_at":"2026-11-25 10:00:00" }, ... ] }
 */

require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET', 'POST']);

require_once __DIR__ . '/pm_session_token.php';
include __DIR__ . '/db_connect.php';

$body  = pm_request_body();
$email = strtolower(trim(pm_session_email(pm_request_token($body))));
if ($email === '') {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'Login required', 'code' => 'login_required']);
    exit;
}

require_once __DIR__ . '/pm_user_guard.php';
pm_user_check($conn, $email);

$hasPurchasedAt = false;
$col = @$conn->query("SHOW COLUMNS FROM user_courses LIKE 'purchased_at'");
if ($col && $col->num_rows > 0) $hasPurchasedAt = true;

$sql = $hasPurchasedAt
    ? 'SELECT course_id, purchased_at FROM user_courses WHERE user_email = ? ORDER BY purchased_at DESC'
    : 'SELECT course_id, NULL AS purchased_at FROM user_courses WHERE user_email = ?';
$stmt = $conn->prepare($sql);
$stmt->bind_param('s', $email);
$stmt->execute();
$res = $stmt->get_result();

$list = [];
while ($r = $res->fetch_assoc()) {
    $list[] = ['course_id' => (int)$r['course_id'], 'purchased_at' => $r['purchased_at']];
}
$stmt->close();

// D2D PYQ access given by email in the admin: that product counts as owned too.
if (is_file(__DIR__ . '/d2d_pyq_check.php')) {
    require_once __DIR__ . '/d2d_pyq_check.php';
    if (function_exists('pm_d2d_pyq_granted_course_ids')) {
        $have = array_column($list, 'course_id');
        foreach (pm_d2d_pyq_granted_course_ids($conn, $email) as $cid) {
            if (!in_array($cid, $have, true)) $list[] = ['course_id' => $cid, 'purchased_at' => null];
        }
    }
}

// is_admin only tells the website to show the "Admin Panel" link (the token's email against ADMIN_EMAILS in .env).
// Every admin file checks the login again by itself.
$is_admin = false;
if (is_file(__DIR__ . '/pm_admin_emails.php')) {
    require_once __DIR__ . '/pm_admin_emails.php';
    $is_admin = in_array($email, pm_admin_email_list(), true);
}

echo json_encode(['status' => 'success', 'courses' => $list, 'is_admin' => $is_admin]);
