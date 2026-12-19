<?php
/**
 * Upload to Hostinger premind/ as: demo_admit_card.php   (needs pm_cors.php)
 *
 * LEARNING DEMO. "Demo University" does not exist and every value below is made up.
 *   POST demo_admit_card.php {reg, sem, course}  -> { status: 'success', card } | { status: 'error', message }
 * This is the shape of a real connection: the page sends a form, the server checks it, gets the data and answers
 * in JSON. Here the "data" is invented in this file, so no other website is contacted.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['POST']);

$in = json_decode((string)file_get_contents('php://input', false, null, 0, 500), true);
$reg = (string)($in['reg'] ?? '');
$sem = (int)($in['sem'] ?? 0);
$course = (string)($in['course'] ?? '');
$courses = ['cs' => 'Computer Science', 'me' => 'Mechanical', 'ee' => 'Electrical'];

if (!preg_match('/^\d{11}$/', $reg) || $sem < 1 || $sem > 8 || !isset($courses[$course])) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Enter 11 digits, a semester and a course.']);
    exit;
}

echo json_encode(['status' => 'success', 'card' => [
    'university' => 'Demo University',
    'reg'        => $reg,
    'name'       => 'Sample Student',
    'course'     => $courses[$course],
    'semester'   => (string)$sem,
    'center'     => 'Demo Exam Hall, Room 1',
    'subjects'   => [
        ['code' => 'DM101', 'name' => 'Sample Mathematics', 'date' => '01-01-2030', 'time' => '10:00 AM'],
        ['code' => 'DM102', 'name' => 'Sample Physics', 'date' => '03-01-2030', 'time' => '10:00 AM'],
        ['code' => 'DM103', 'name' => 'Sample Programming', 'date' => '05-01-2030', 'time' => '02:00 PM'],
    ],
]]);
