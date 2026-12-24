<?php
/**
 * Upload to Hostinger premind/admin/ as: push.php   (admin only, needs ../jut_push_lib.php)
 * The alerts on the students' phones and browsers (Admin -> Phone alerts).
 *   GET   admin/push.php                 -> { subs, auto, run, log, cron_command }
 *   POST  {action:'check'}               reads JUT now and alerts everyone when a notice is new
 *   POST  {action:'auto', on}            alerts for new JUT notices on / off
 *   POST  {action:'test', endpoint}      only the browser of the admin (it must have alerts switched on)
 *   POST  {action:'send', head, title, url}   your own message to everyone
 */
require_once __DIR__ . '/_boot.php';
require_once __DIR__ . '/../jut_push_lib.php';
pm_admin_require();
pm_push_table($conn);

const PM_PUSH_PAGES = ['/notices', '/', '/syllabus', '/tools'];
$message = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    ignore_user_abort(true);
    @set_time_limit(120);
    $action = (string)pm_in('action');
    if ($action === 'check') {
        $message = pm_push_check($conn, pm_jut_list($conn, true), 'admin');
    } elseif ($action === 'auto') {
        if (!pm_setting_set($conn, 'jut_push_conf', ['auto' => pm_in_flag('on') === 1])) pm_admin_fail('Could not save.', 500);
    } elseif ($action === 'test') {
        $id = hash('sha256', (string)pm_in('endpoint'));
        $stmt = $conn->prepare('SELECT id, endpoint FROM pm_push_subs WHERE id = ?');
        $stmt->bind_param('s', $id);
        $stmt->execute();
        $stmt->bind_result($rowId, $rowEndpoint);
        $found = $stmt->fetch();
        $stmt->close();
        if (!$found) pm_admin_fail('Alerts are off in this browser. Switch them on first.');
        $v = pm_vapid($conn);
        if (!$v) pm_admin_fail('Could not make the key.', 500);
        if (pm_push_all($conn, $v, [['id' => $rowId, 'endpoint' => $rowEndpoint]]) !== 1) pm_admin_fail('The push service of this browser refused it. Switch alerts off and on, then try again.');
        $message = 'Test sent to this browser.';
    } elseif ($action === 'send') {
        $head = trim((string)pm_in('head'));
        $title = trim((string)pm_in('title'));
        $url = (string)pm_in('url', '/notices');
        if ($head === '' || mb_strlen($head) > 80) pm_admin_fail('Write a heading (up to 80 characters).');
        if ($title === '' || mb_strlen($title) > 200) pm_admin_fail('Write the message (up to 200 characters).');
        if (!in_array($url, PM_PUSH_PAGES, true)) pm_admin_fail('Choose a page from the list.');
        // a second open tab must not alert everyone twice
        $last = (pm_setting_get($conn, 'jut_push_log')['items'] ?? [])[0] ?? null;
        if ($last && $last['title'] === $head && time() - (int)$last['at'] < 60) pm_admin_fail('A message with this heading was sent a moment ago. Wait a minute.');
        $sent = pm_push_send($conn, ['title' => $title, 'count' => 1, 'head' => $head, 'url' => $url], 'you');
        if ($sent < 0) pm_admin_fail('Could not make the key.', 500);
        $message = 'Sent to ' . $sent . '.';
    } else {
        pm_admin_fail('Unknown action.');
    }
}

$log = pm_setting_get($conn, 'jut_push_log');
pm_admin_ok([
    'message'      => $message,
    'subs'         => pm_push_count($conn),
    'auto'         => pm_push_auto($conn),
    'run'          => pm_setting_get($conn, 'jut_push_run'),
    'log'          => $log['items'] ?? [],
    'cron_command' => '/usr/bin/php ' . (realpath(__DIR__ . '/../jut_push.php') ?: dirname(__DIR__) . '/jut_push.php'),
]);
