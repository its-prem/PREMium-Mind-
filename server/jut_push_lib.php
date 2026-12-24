<?php
/**
 * Upload to Hostinger premind/ as: jut_push_lib.php   (helper, needs jut_lib.php and pm_settings.php)
 *
 * Everything the phone / browser alerts need. Used by jut_push.php (the website's switch and the cron job),
 * jut_notices.php (looks for new notices while visitors read the list) and admin/push.php (Admin -> Phone alerts).
 *
 * The push carries no text: the browser is only woken up and then asks jut_push.php?latest=1.
 * Kept in pm_settings: jut_vapid (the key pair, made by itself), jut_seen (notices already known),
 * jut_push_latest (what the alert says), jut_push_run (last check), jut_push_log (last alerts), jut_push_conf (auto on/off).
 */
if (basename((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === basename(__FILE__)) {
    http_response_code(403);
    exit('Forbidden');
}
require_once __DIR__ . '/jut_lib.php';

function pm_push_table(mysqli $conn): void {
    $conn->query('CREATE TABLE IF NOT EXISTS pm_push_subs (
        id CHAR(64) NOT NULL PRIMARY KEY,
        endpoint TEXT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
}

function pm_push_count(mysqli $conn): int {
    return (int)$conn->query('SELECT COUNT(*) FROM pm_push_subs')->fetch_row()[0];
}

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

/** Wakes every subscribed browser (or only $rows), 50 at a time. Dead addresses are removed. Returns how many accepted. */
function pm_push_all(mysqli $conn, array $v, ?array $rows = null): int {
    if ($rows === null) $rows = $conn->query('SELECT id, endpoint FROM pm_push_subs')->fetch_all(MYSQLI_ASSOC);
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

/** Sends one alert to every subscriber and writes it in the list the admin sees. $msg: title, count, head, url. Returns how many got it, -1 = no key. */
function pm_push_send(mysqli $conn, array $msg, string $by): int {
    $v = pm_vapid($conn);
    if (!$v) return -1;
    pm_setting_set($conn, 'jut_push_latest', $msg);
    $sent = pm_push_all($conn, $v);
    $log = pm_setting_get($conn, 'jut_push_log');
    $items = isset($log['items']) && is_array($log['items']) ? $log['items'] : [];
    array_unshift($items, ['at' => time(), 'title' => ($msg['head'] ?? '') !== '' ? $msg['head'] : $msg['title'], 'count' => (int)$msg['count'], 'sent' => $sent, 'by' => $by]);
    pm_setting_set($conn, 'jut_push_log', ['items' => array_slice($items, 0, 20)]);
    return $sent;
}

/** Alerts for new JUT notices are on unless the admin switched them off. */
function pm_push_auto(mysqli $conn): bool {
    $conf = pm_setting_get($conn, 'jut_push_conf');
    return !isset($conf['auto']) || !empty($conf['auto']);
}

/**
 * Compares the list ($data from pm_jut_list) with the notices already known and alerts everyone when one is new.
 * $by: 'cron', 'visit' or 'admin'. Returns a line that says what happened.
 */
function pm_push_check(mysqli $conn, array $data, string $by): string {
    $keys = array_column($data['latest'] ?? [], 'key');
    $text = 'JUT gave no notices this time.';
    if ($keys) {
        // one check at a time, so two visitors in the same second never send the alert twice
        $lock = $conn->query("SELECT GET_LOCK('pm_jut_push', 0)");
        if (!$lock || (int)$lock->fetch_row()[0] !== 1) return 'Another check is running.';
        $seen = pm_setting_get($conn, 'jut_seen');
        $old = isset($seen['keys']) && is_array($seen['keys']) ? $seen['keys'] : null;
        $new = $old === null ? [] : array_values(array_filter($data['latest'], function ($n) use ($old) { return !in_array($n['key'], $old, true); }));
        // remember before sending, so a stopped run never notifies twice
        if ($old === null || $new) {
            pm_setting_set($conn, 'jut_seen', ['keys' => array_slice(array_values(array_unique(array_merge($keys, $old ?? []))), 0, 500)]);
        }
        $conn->query("SELECT RELEASE_LOCK('pm_jut_push')");
        $site = pm_setting_get($conn, 'site');
        $board = !isset($site['noticeBoard']) || !empty($site['noticeBoard']);
        if ($old === null) $text = 'First check: today\'s notices are remembered. The next new one sends an alert.';
        elseif (!$new) $text = 'No new notice.';
        elseif (!pm_push_auto($conn) || !$board) $text = count($new) . ' new, no alert sent (switched off).';
        else {
            $sent = pm_push_send($conn, ['title' => $new[0]['title'], 'count' => count($new), 'head' => '', 'url' => '/notices'], 'auto');
            $text = $sent < 0 ? 'Could not make the key.' : count($new) . ' new, sent to ' . $sent . '.';
        }
    }
    $run = pm_setting_get($conn, 'jut_push_run') ?? [];
    $run = ['at' => time(), 'by' => $by, 'text' => $text, 'cron' => $by === 'cron' ? time() : (int)($run['cron'] ?? 0)];
    pm_setting_set($conn, 'jut_push_run', $run);
    return $text;
}
