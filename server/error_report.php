<?php
/**
 * Upload to Hostinger premind/ as: error_report.php
 *
 * PUBLIC. The website sends the errors it saw here (src/lib/errorReport.js).
 *   POST  { "errors": [ { kind, message, detail, page, device } ] }   (at most 10)
 * No login and nothing personal is stored. Limited per address, and the text is cleaned before saving.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['POST']);

if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 20000) {
    http_response_code(413);
    echo json_encode(['status' => 'error', 'message' => 'Too big']);
    exit;
}

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_rate_limit.php';
require_once __DIR__ . '/pm_errors.php';

if (!pm_rate_limit($conn, 'errors:' . pm_client_ip(), 30, 600)) {
    http_response_code(429);
    echo json_encode(['status' => 'error', 'message' => 'Too many reports']);
    exit;
}

$body = pm_request_body();
$tell = [];
foreach (array_slice((array)($body['errors'] ?? []), 0, 10) as $e) {
    if (!is_array($e)) continue;
    $row = pm_errors_record($conn, $e);
    if ($row) $tell[] = $row;
}
if (random_int(1, 30) === 1) pm_errors_tidy($conn);
pm_errors_mail($conn, $tell);

echo json_encode(['status' => 'success']);
