<?php
/**
 * Upload to Hostinger premind/admin/ as: trace.php
 *
 * Admin only: who does a leak code belong to?   POST { code: "K7M2-9QXA-TR4B" }   (or codes: [ ...readings ] from a picture)
 *   -> { status, student: { id, name, email, phone, blocked } }
 * (Blocking itself is students.php action=block_user.)
 */
require_once __DIR__ . '/_boot.php';
pm_admin_require();

// a missing or broken helper file must show its real reason, not just "unexpected answer"
try {
    if (!is_file(__DIR__ . '/../pm_trace.php')) throw new RuntimeException('pm_trace.php is not uploaded to premind/ (next to api.php).');
    require_once __DIR__ . '/../pm_trace.php';
    if (!function_exists('pm_trace_decode')) throw new RuntimeException('pm_trace.php is old or broken: upload it again.');
    pm_trace_run($conn);
} catch (Throwable $e) {
    pm_admin_fail('Server problem: ' . $e->getMessage(), 500);
}

function pm_trace_run(mysqli $conn): void {

// one code, or a list of readings (from a picture: some letters may be misread): the first one that is really ours counts
$codes = pm_in('codes', []);
$codes = is_array($codes) ? array_slice(array_values($codes), 0, 400) : [];
array_unshift($codes, (string)pm_in('code', ''));
$id = 0;
foreach ($codes as $c) {
    if (!is_string($c) || $c === '') continue;
    $id = pm_trace_decode($c);
    if ($id > 0) break;
}
if ($id <= 0) pm_admin_fail('This code is not one of ours. Check every letter and number.');

$st = $conn->prepare('SELECT id, name, email, phone FROM users WHERE id = ? LIMIT 1');
$st->bind_param('i', $id);
$st->execute();
$row = $st->get_result()->fetch_assoc();
$st->close();
if (!$row) pm_admin_fail('This code belongs to a student who is no longer on the website.');

$blocked = false;
$st = $conn->prepare('SELECT 1 FROM pm_blocked_users WHERE email = ? LIMIT 1');
if ($st) {
    $st->bind_param('s', $row['email']);
    $st->execute();
    $blocked = (bool)$st->get_result()->fetch_row();
    $st->close();
}
pm_admin_ok(['student' => ['id' => (int)$row['id'], 'name' => (string)$row['name'], 'email' => (string)$row['email'], 'phone' => (string)$row['phone'], 'blocked' => $blocked]]);
}
