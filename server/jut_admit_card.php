<?php
/**
 * Upload to Hostinger premind/ as: jut_admit_card.php   (needs pm_cors.php, pm_rate_limit.php, pm_ip_guard.php, db_connect.php)
 *
 * JUT's admit card, so our page can show it. JUT gives it without a password (registration number, semester, course).
 *   POST jut_admit_card.php {reg, sem, course}  -> { status: 'success', card } | { status: 'not_found' }
 * Nothing is saved, cached or written to a log: the answer goes straight back to the student who asked.
 * The number of tries is limited, so this cannot be used to collect other students' cards in bulk.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['POST']);
require_once __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_rate_limit.php';

function pm_admit_out(array $data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/pm_settings.php';
$site = pm_setting_get($conn, 'site');
if (!is_array($site) || empty($site['admitCard'])) pm_admit_out(['status' => 'error', 'message' => 'Admit card is closed right now.'], 403);

$in = json_decode((string)file_get_contents('php://input', false, null, 0, 500), true);
$reg = (string)($in['reg'] ?? '');
$sem = (int)($in['sem'] ?? 0);
$course = (int)($in['course'] ?? 0);
// course 3 (Ph.D) has a different card at JUT: it is only opened on their page
if (!preg_match('/^\d{11}$/', $reg) || $sem < 1 || $sem > 8 || !in_array($course, [1, 2, 4, 5, 6, 7, 8, 9], true)) {
    pm_admit_out(['status' => 'error', 'message' => 'Check the registration number, semester and course.'], 400);
}
// phones on one mobile network often share an address, so the per-address limit is the roomier one
if (!pm_rate_limit($conn, 'admit-ip:' . pm_client_ip(), 30, 900) || !pm_rate_limit($conn, 'admit-reg:' . $reg, 10, 900)) {
    pm_admit_out(['status' => 'error', 'message' => 'Too many tries. Please wait 15 minutes.'], 429);
}

$body = '';
$ch = curl_init('https://jutgyanjyoti.jharkhand.gov.in/AdmitCard/GetAdmitCardData');
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => json_encode(['RegistrationNo' => $reg, 'SemesterCode' => (string)$sem, 'CourseID' => (string)$course]),
    CURLOPT_HTTPHEADER     => ['Content-Type: application/json; charset=utf-8', 'X-Requested-With: XMLHttpRequest'],
    CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT        => 30,
    CURLOPT_USERAGENT      => 'Mozilla/5.0 (compatible; AdmitCardReader/1.0)',
    CURLOPT_WRITEFUNCTION  => function ($c, $chunk) use (&$body) {
        if (strlen($body) + strlen($chunk) > 3 * 1024 * 1024) return 0;
        $body .= $chunk;
        return strlen($chunk);
    },
]);
$ok = curl_exec($ch);
$http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$data = json_decode($body, true);
if (is_string($data)) $data = json_decode($data, true);
if ($ok === false || $http !== 200 || !is_array($data)) {
    pm_admit_out(['status' => 'error', 'message' => 'JUT server is not answering. Try again in a while.'], 502);
}
if (empty($data['Table'][0]) || empty($data['Table1'])) pm_admit_out(['status' => 'not_found']);

$text = fn($v) => trim((string)(is_scalar($v) ? $v : ''));
$date = function ($v) use ($text) {
    $v = $text($v);
    if (preg_match('~/Date\((\d+)~', $v, $m)) return gmdate('d-m-Y', intdiv((int)$m[1], 1000) + 19800); // India time
    if (preg_match('~^(\d{4})-(\d{2})-(\d{2})~', $v, $m)) return "$m[3]-$m[2]-$m[1]";
    return $v;
};
$head = $data['Table'][0];
$photo = $text($data['Table2'][0]['photo'] ?? '');
$subjects = [];
foreach ($data['Table1'] as $s) {
    $subjects[] = [
        'name' => $text($s['SubjectName'] ?? ''),
        'code' => $text($s['subjectCode'] ?? ''),
        'date' => $date($s['exam_date'] ?? ''),
        'time' => $text($s['timing'] ?? ''),
    ];
}
pm_admit_out(['status' => 'success', 'card' => [
    'reg'       => $text($head['registrationNo'] ?? $reg),
    'name'      => $text($head['StudentName'] ?? ''),
    'father'    => $text($head['FatherName'] ?? ''),
    'exam'      => $text($head['ExamName'] ?? ''),
    'branch'    => $text($head['BranchName'] ?? ''),
    'institute' => $text($head['InstituteName'] ?? ''),
    'center'    => $text($head['Center_Name'] ?? ''),
    'photo'     => preg_match('~^[A-Za-z0-9+/=\s]+$~', $photo) ? $photo : '',
    'subjects'  => $subjects,
]]);
