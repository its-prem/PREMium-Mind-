<?php
/**
 * Hostinger: public_html/premind/api.php
 *
 * Store catalog + this user's enrolment. The catalog stays public (people must
 * be able to browse the store), but two leaks the old version had are closed:
 *
 *   1. Premium file paths (pdf_file) are returned ONLY for a course the caller
 *      actually owns, and only when ownership is proven by the signed
 *      pm_pdf_session token. Nobody can scrape "uploads/pdfs/..." paths for
 *      content they didn't buy.
 *   2. Enrolment is tied to the token's verified email. The ?email= param is
 *      still accepted for showing a logged-in user's own owned-state (so the
 *      store/My-Courses keep working), but it can NEVER reveal a file path.
 */
error_reporting(0);
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, X-PM-Session, X-PM-App-Ts, X-PM-App-Sign");
header("Content-Type: application/json; charset=UTF-8");
header("Cache-Control: no-store");
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

include 'db_connect.php';
require_once __DIR__ . '/pm_session_token.php';
require_once __DIR__ . '/pm_video.php';

// --- verified identity (signed token) ---
$token = '';
if (!empty($_SERVER['HTTP_X_PM_SESSION'])) $token = (string)$_SERVER['HTTP_X_PM_SESSION'];
if ($token === '' && isset($_GET['pdf_session']))  $token = (string)$_GET['pdf_session'];
if ($token === '' && isset($_POST['pdf_session'])) $token = (string)$_POST['pdf_session'];
$verified_email = ($token !== '') ? pm_session_email($token) : '';
if ($verified_email !== '') {
    require_once __DIR__ . '/pm_user_guard.php';
    if (pm_user_is_blocked($conn, $verified_email)) $verified_email = '';   // a blocked student sees the store like a visitor
    else pm_user_touch($conn, strtolower($verified_email));
}

// For owned-state display we may use the token email, or fall back to the raw
// ?email= (so a logged-in user without a fresh token still sees their courses).
// This value is used ONLY for is_enrolled/req_status — never to expose paths.
// Only the VERIFIED (token) email is used. A raw ?email= is ignored: it let anybody ask "does this person own this product /
// has he sent a report?" for any email address.
$display_email = $verified_email;

$courses = array();

// The order of the store is the one the admin set in Admin -> Home order (courses.sort_order, lower = first); newest first inside the same rank.
// (It used to be "newest first" only, so dragging products in the admin changed nothing on the website.)
$orderBy = 'c.id DESC';
$colSort = @$conn->query("SHOW COLUMNS FROM courses LIKE 'sort_order'");
if ($colSort && $colSort->num_rows > 0) $orderBy = 'c.sort_order ASC, c.id DESC';

if ($display_email !== '') {
    $sql = "SELECT c.*,
            IF(uc.course_id IS NOT NULL, 1, 0) as is_enrolled,
            (SELECT status FROM course_requests WHERE user_email = ? AND course_id = c.id ORDER BY id DESC LIMIT 1) as req_status,
            (SELECT status FROM reports WHERE email = ? AND course_id = c.id ORDER BY id DESC LIMIT 1) as report_status
            FROM courses c
            LEFT JOIN user_courses uc ON c.id = uc.course_id AND uc.user_email = ?
            ORDER BY {$orderBy}";
    $stmt = $conn->prepare($sql);
    $result = false;
    if ($stmt) {
        $stmt->bind_param('sss', $display_email, $display_email, $display_email);
        $stmt->execute();
        $result = $stmt->get_result();
    }
} else {
    $sql = "SELECT *, 0 as is_enrolled, NULL as req_status, NULL as report_status FROM courses ORDER BY " . str_replace('c.', '', $orderBy);
    $result = $conn->query($sql);
}

// D2D PYQ access given by email in the admin: that product shows as owned (token-proven email only).
$granted_ids = [];
if ($verified_email !== '' && is_file(__DIR__ . '/d2d_pyq_check.php')) {
    require_once __DIR__ . '/d2d_pyq_check.php';
    if (function_exists('pm_d2d_pyq_granted_course_ids')) $granted_ids = pm_d2d_pyq_granted_course_ids($conn, $verified_email);
}

if ($result) {
    while ($row = $result->fetch_assoc()) {
        if (in_array((int)($row['id'] ?? 0), $granted_ids, true)) $row['is_enrolled'] = 1;
        $row['has_pdf'] = (isset($row['pdf_file']) && trim((string)$row['pdf_file']) !== '') ? 1 : 0;
        // The text of an Important Questions product is served only to its buyers (qa_text.php).
        // The public list just says whether the product has text.
        $row['has_qa'] = (isset($row['qa_text']) && trim((string)$row['qa_text']) !== '') ? 1 : 0;
        unset($row['qa_text']);
        // Video course: the public list only says how many lectures there are; the lectures themselves are served to buyers only (video_lectures.php).
        $row['video_count'] = count(pm_video_lectures_list($row['video_lectures'] ?? ''));
        unset($row['video_lectures'], $row['video_resources']);
        $row['micro_enabled'] = !empty($row['micro_enabled']) ? 1 : 0;
        unset($row['micro_tnc_text']);
        // Reveal premium content locators ONLY when the caller owns the course
        // AND identity was proven by the token. Email-only (unverified) callers
        // never get them, so they can't be scraped by spoofing an email.
        $owns_verified = ($verified_email !== '' && (int)($row['is_enrolled'] ?? 0) === 1);
        $is_project    = (strtolower(trim((string)($row['category'] ?? ''))) === 'projects');
        if (!$owns_verified) {
            // PDF path + any paid-content links are hidden from non-owners.
            if (array_key_exists('pdf_file', $row)) $row['pdf_file'] = '';
            if (array_key_exists('pdf_link', $row)) $row['pdf_link'] = '';
            if (array_key_exists('link', $row))     $row['link']     = '';
            // website_link is a PUBLIC "see project" demo for category=projects,
            // but a PAID access link (e.g. D2D PYQ) for every other category —
            // so keep it for projects, gate it for paid courses.
            if (!$is_project && array_key_exists('website_link', $row)) {
                $row['website_link'] = '';
            }
        }
        $courses[] = $row;
    }
    echo json_encode($courses);
} else {
    // SQL Error Handler (same shape as before). The real reason goes to the server log, not to visitors.
    error_log('api.php query failed: ' . $conn->error);
    echo json_encode([[
        "id" => 0,
        "title" => "⚠️ Database Error",
        "desc1" => "Query Fail: Check if tables exist.",
        "desc2" => "Please try again in a moment.",
        "price" => 0,
        "old_price" => 0,
        "image" => "small-logo.png",
        "btn_text" => "System Error",
        "btn_type" => "disabled",
        "is_enrolled" => 0,
        "req_status" => null,
        "report_status" => null
    ]]);
}

$conn->close();
