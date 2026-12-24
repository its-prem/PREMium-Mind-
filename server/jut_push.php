<?php
/**
 * Upload to Hostinger premind/ as: jut_push.php   (needs jut_push_lib.php, jut_lib.php, pm_cors.php, pm_settings.php, db_connect.php)
 *
 * Web notifications for new JUT notices (standard Web Push, no outside service).
 *   GET  jut_push.php            -> { key }              the public key the browser subscribes with
 *   GET  jut_push.php?latest=1   -> { title, count, head, url }   what the notification says
 *   POST jut_push.php {action:'subscribe'|'unsubscribe', endpoint}
 *
 * CRON (hPanel -> Advanced -> Cron Jobs, every 30 minutes):   php /home/USER/.../premind/jut_push.php
 * Run that way it reads JUT and notifies every subscriber when a notice is new. It cannot be run from the web.
 * Without the cron job alerts still go out, but only when somebody opens the notices (jut_notices.php checks then).
 *
 * The push carries no text: the browser is only woken up and then asks ?latest=1.
 * The key pair is made by itself on first use and kept in the database (pm_settings "jut_vapid").
 */
$cli = PHP_SAPI === 'cli';
if (!$cli) {
    require_once __DIR__ . '/pm_cors.php';
    pm_cors_json(['GET', 'POST'], ($_SERVER['REQUEST_METHOD'] ?? '') === 'GET');
}

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/jut_push_lib.php';
pm_push_table($conn);

if ($cli) {
    echo pm_push_check($conn, pm_jut_list($conn, true), 'cron') . "\n";
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (isset($_GET['latest'])) {
        $l = pm_setting_get($conn, 'jut_push_latest');
        echo json_encode(['title' => (string)($l['title'] ?? ''), 'count' => (int)($l['count'] ?? 0),
            'head' => (string)($l['head'] ?? ''), 'url' => (string)($l['url'] ?? '/notices')], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $v = pm_vapid($conn);
    if (!$v) { http_response_code(500); echo json_encode(['status' => 'error']); exit; }
    echo json_encode(['key' => $v['pub']]);
    exit;
}

$in = json_decode((string)file_get_contents('php://input'), true);
$endpoint = (string)($in['endpoint'] ?? '');
if (!pm_push_endpoint_ok($endpoint)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Bad address']);
    exit;
}
$id = hash('sha256', $endpoint);
if (($in['action'] ?? '') === 'unsubscribe') {
    pm_push_delete($conn, $id);
} else {
    if (pm_push_count($conn) >= 50000) { http_response_code(429); echo json_encode(['status' => 'error']); exit; }
    $stmt = $conn->prepare('INSERT IGNORE INTO pm_push_subs (id, endpoint) VALUES (?, ?)');
    $stmt->bind_param('ss', $id, $endpoint);
    $stmt->execute();
    $stmt->close();
}
echo json_encode(['status' => 'success']);
