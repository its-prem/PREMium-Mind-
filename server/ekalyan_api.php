<?php
/**
 * Upload to Hostinger premind/ as: ekalyan_api.php   (needs pm_cors.php, pm_rate_limit.php, pm_ip_guard.php, pm_settings.php, db_connect.php)
 *
 * eKalyan application data for a student, only through an OFFICIALLY APPROVED eKalyan API. It is OFF unless the admin
 * switch is on AND ekalyan_config.php (copy ekalyan_config.example.php) says password login is approved by eKalyan.
 *   POST {action:'check'}                     -> { status:'success', enabled:true|false }
 *   POST {action:'login', userId, password}   -> { status:'success', data }
 * The password is passed once to eKalyan's approved API and is never saved, logged or sent back. The token and the
 * answer live only for this request.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['POST']);
require_once __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_rate_limit.php';
require_once __DIR__ . '/pm_settings.php';
header('Cache-Control: no-store');

function pm_ek_out(array $data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function pm_ek_fail(string $message, int $code): void {
    pm_ek_out(['status' => 'error', 'message' => $message], $code);
}

$in = json_decode((string)file_get_contents('php://input', false, null, 0, 2000), true);
$action = (string)($in['action'] ?? '');

$site = pm_setting_get($conn, 'site');
$config = is_file(__DIR__ . '/ekalyan_config.php') ? require __DIR__ . '/ekalyan_config.php' : null;
$enabled = is_array($site) && !empty($site['ekalyan']) && is_array($config) && ($config['password_login_approved'] ?? false) === true;
if ($enabled) {
    foreach (['login_url', 'data_url'] as $key) {
        $url = (string)($config[$key] ?? '');
        // a password can only ever go to a government address over HTTPS
        if (parse_url($url, PHP_URL_SCHEME) !== 'https' || !preg_match('~\.gov\.in$~i', (string)parse_url($url, PHP_URL_HOST))) $enabled = false;
    }
}
if ($action === 'check') pm_ek_out(['status' => 'success', 'enabled' => $enabled]);
if (!$enabled) pm_ek_fail('eKalyan login is not available on PREMium Mind yet.', 503);
if ($action !== 'login') pm_ek_fail('Bad request.', 400);

if (!pm_rate_limit($conn, 'ekapi-ip:' . pm_client_ip(), 30, 900)) pm_ek_fail('Too many tries. Please wait 15 minutes.', 429);

$userId = is_string($in['userId'] ?? null) ? trim($in['userId']) : '';
$password = is_string($in['password'] ?? null) ? $in['password'] : '';
if (!preg_match('~^[A-Za-z0-9@._\-]{4,60}$~', $userId) || $password === '' || strlen($password) > 200) pm_ek_fail('Check your user ID and password.', 400);
if (!pm_rate_limit($conn, 'ekapi-user:' . hash('sha256', strtolower($userId)), 5, 900)) pm_ek_fail('Too many tries. Please wait 15 minutes.', 429);

/** one HTTPS call that returns decoded JSON, or null */
function pm_ek_json(string $url, array $headers, ?array $post = null): ?array {
    $body = '';
    $ch = curl_init($url);
    $options = [
        CURLOPT_HTTPHEADER     => array_merge(['Accept: application/json'], $headers),
        CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT        => 30,
        CURLOPT_WRITEFUNCTION  => function ($c, $chunk) use (&$body) {
            if (strlen($body) + strlen($chunk) > 2 * 1024 * 1024) return 0;
            $body .= $chunk;
            return strlen($chunk);
        },
    ];
    if ($post !== null) {
        $options[CURLOPT_POST] = true;
        $options[CURLOPT_POSTFIELDS] = http_build_query($post);
    }
    curl_setopt_array($ch, $options);
    $ok = curl_exec($ch) !== false;
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $json = $ok && $http === 200 ? json_decode($body, true) : null;
    return is_array($json) ? $json : null;
}

// change the field names here to the ones in eKalyan's API document
$login = pm_ek_json($config['login_url'], (array)($config['headers'] ?? []), ['userId' => $userId, 'password' => $password]);
unset($password, $in);
if (empty($login['access_token'])) pm_ek_fail('eKalyan did not accept this login.', 401);

$raw = pm_ek_json($config['data_url'], array_merge((array)($config['headers'] ?? []), ['Authorization: Bearer ' . $login['access_token']]));
if ($raw === null) pm_ek_fail('eKalyan did not send your details. Try again in a while.', 502);

// 'map' turns eKalyan's own field names into the ones the dashboard shows (see the example config)
pm_ek_out(['status' => 'success', 'data' => isset($config['map']) ? $config['map']($raw) : $raw]);
