<?php
/**
 * Upload to Hostinger premind/ as: jut_push.php   (needs jut_lib.php, pm_cors.php, pm_settings.php, db_connect.php)
 *
 * Web notifications for new JUT notices (standard Web Push, no outside service).
 *   GET  jut_push.php            -> { key }              the public key the browser subscribes with
 *   GET  jut_push.php?latest=1   -> { title, count }     what the notification says
 *   POST jut_push.php {action:'subscribe'|'unsubscribe', endpoint}
 *
 * CRON (hPanel -> Advanced -> Cron Jobs, every 30 minutes):   php /home/USER/.../premind/jut_push.php
 * Run that way it reads JUT and notifies every subscriber when a notice is new. It cannot be run from the web.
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
require_once __DIR__ . '/jut_lib.php';

$conn->query('CREATE TABLE IF NOT EXISTS pm_push_subs (
    id CHAR(64) NOT NULL PRIMARY KEY,
    endpoint TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');

function pm_b64(string $raw): string {
    return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
}

/** ['pem' => private key, 'pub' => base64url public key], made once. */
function pm_vapid(mysqli $conn): ?array {
    $v = pm_setting_get($conn, 'jut_vapid');
    if (!empty($v['pem']) && !empty($v['pub'])) return $v;
    $key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
    if (!$key || !openssl_pkey_export($key, $pem)) return null;
    $ec = openssl_pkey_get_details($key)['ec'] ?? null;
    if (!$ec) return null;
    $pad = function ($n) { return str_pad($n, 32, "\0", STR_PAD_LEFT); };
    $v = ['pem' => $pem, 'pub' => pm_b64("\x04" . $pad($ec['x']) . $pad($ec['y']))];
    return pm_setting_set($conn, 'jut_vapid', $v) ? $v : null;
}

/** The sign-in header a push service asks for (a short ES256 token). */
function pm_vapid_header(array $v, string $endpoint): string {
    $u = parse_url($endpoint);
    $body = pm_b64(json_encode(['typ' => 'JWT', 'alg' => 'ES256'])) . '.' . pm_b64(json_encode([
        'aud' => $u['scheme'] . '://' . $u['host'],
        'exp' => time() + 12 * 3600,
        'sub' => 'https://premind.netlify.app',
    ], JSON_UNESCAPED_SLASHES));
    if (!openssl_sign($body, $der, $v['pem'], OPENSSL_ALGO_SHA256)) return '';
    // OpenSSL gives DER (30 len 02 rlen r 02 slen s); the token wants r and s as 32 bytes each
    $rlen = ord($der[3]);
    $r = substr($der, 4, $rlen);
    $s = substr($der, 6 + $rlen, ord($der[5 + $rlen]));
    $fix = function ($n) { return str_pad(ltrim($n, "\0"), 32, "\0", STR_PAD_LEFT); };
    return 'vapid t=' . $body . '.' . pm_b64($fix($r) . $fix($s)) . ', k=' . $v['pub'];
}

/** Only the browsers' own push services: the address comes from a visitor. */
function pm_push_endpoint_ok(string $url): bool {
    if (strlen($url) > 1000) return false;
    $u = parse_url($url);
    if (($u['scheme'] ?? '') !== 'https' || isset($u['port']) || isset($u['user'])) return false;
    return (bool)preg_match('~^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$~', strtolower($u['host'] ?? ''));
}

function pm_push_delete(mysqli $conn, string $id): void {
    $stmt = $conn->prepare('DELETE FROM pm_push_subs WHERE id = ?');
    $stmt->bind_param('s', $id);
    $stmt->execute();
    $stmt->close();
}

/** Wakes every subscribed browser, 50 at a time. Dead addresses are removed. Returns how many accepted. */
function pm_push_all(mysqli $conn, array $v): int {
    $rows = $conn->query('SELECT id, endpoint FROM pm_push_subs')->fetch_all(MYSQLI_ASSOC);
    $sent = 0;
    foreach (array_chunk($rows, 50) as $batch) {
        $multi = curl_multi_init();
        $handles = [];
        foreach ($batch as $row) {
            $auth = pm_vapid_header($v, $row['endpoint']);
            if ($auth === '') continue;
            $ch = curl_init($row['endpoint']);
            curl_setopt_array($ch, [
                CURLOPT_POST           => true,
                CURLOPT_POSTFIELDS     => '',
                CURLOPT_HTTPHEADER     => ['Authorization: ' . $auth, 'TTL: 86400', 'Content-Length: 0'],
                CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT        => 15,
            ]);
            curl_multi_add_handle($multi, $ch);
            $handles[$row['id']] = $ch;
        }
        do {
            $status = curl_multi_exec($multi, $running);
            if ($running) curl_multi_select($multi, 1.0);
        } while ($running && $status === CURLM_OK);
        foreach ($handles as $id => $ch) {
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            if ($code >= 200 && $code < 300) $sent++;
            elseif ($code === 404 || $code === 410) pm_push_delete($conn, (string)$id);
            curl_multi_remove_handle($multi, $ch);
            curl_close($ch);
        }
        curl_multi_close($multi);
    }
    return $sent;
}

if ($cli) {
    $data = pm_jut_list($conn, true);
    $keys = array_column($data['latest'], 'key');
    if (!$keys) exit("No notices read.\n");
    $seen = pm_setting_get($conn, 'jut_seen');
    $old = isset($seen['keys']) && is_array($seen['keys']) ? $seen['keys'] : null;
    $new = $old === null ? [] : array_values(array_filter($data['latest'], function ($n) use ($old) { return !in_array($n['key'], $old, true); }));
    // remember before sending, so a stopped run never notifies twice
    pm_setting_set($conn, 'jut_seen', ['keys' => array_slice(array_values(array_unique(array_merge($keys, $old ?? []))), 0, 500)]);
    if ($old === null) exit("First run: notices remembered, nothing sent.\n");
    if (!$new) exit("Nothing new.\n");
    pm_setting_set($conn, 'jut_push_latest', ['title' => $new[0]['title'], 'count' => count($new)]);
    $v = pm_vapid($conn);
    if (!$v) exit("Could not make the key.\n");
    echo count($new) . ' new, sent to ' . pm_push_all($conn, $v) . "\n";
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (isset($_GET['latest'])) {
        $l = pm_setting_get($conn, 'jut_push_latest');
        echo json_encode(['title' => (string)($l['title'] ?? ''), 'count' => (int)($l['count'] ?? 0)], JSON_UNESCAPED_UNICODE);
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
    $count = (int)$conn->query('SELECT COUNT(*) FROM pm_push_subs')->fetch_row()[0];
    if ($count >= 50000) { http_response_code(429); echo json_encode(['status' => 'error']); exit; }
    $stmt = $conn->prepare('INSERT IGNORE INTO pm_push_subs (id, endpoint) VALUES (?, ?)');
    $stmt->bind_param('ss', $id, $endpoint);
    $stmt->execute();
    $stmt->close();
}
echo json_encode(['status' => 'success']);
