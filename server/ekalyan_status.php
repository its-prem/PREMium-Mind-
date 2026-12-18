<?php
/**
 * Upload to Hostinger premind/ as: ekalyan_status.php   (needs pm_cors.php, pm_rate_limit.php, pm_ip_guard.php, db_connect.php)
 *
 * Shows a student's eKalyan application status on our page. The student logs in with the one-time OTP that eKalyan sends
 * to their own mobile, exactly as on the eKalyan site. A password is NEVER accepted here.
 *   POST {action:'send',   mobile}              -> { status:'success', token, message }
 *   POST {action:'verify', token, otp}          -> { status:'success', tables:[[[cell,...],...]], text } | { status:'error', message }
 * Nothing is stored or logged: the mobile number and the OTP are used for this one call only, the eKalyan session
 * lives in a temporary file for at most 10 minutes and is deleted when the status has been read.
 * The number of tries is limited per address and per mobile, so this cannot be used to send OTP messages to other people.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['POST']);
require_once __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_rate_limit.php';

const PM_EK_BASE = 'https://ekalyan.cgg.gov.in/';

function pm_ek_out(array $data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/** one request to eKalyan with the session file of this student; returns [httpCode, body, ok] */
function pm_ek_call(string $path, string $jar, ?array $post = null, bool $ajax = false): array {
    $body = '';
    $headers = ['Accept-Language: en-IN,en;q=0.9'];
    if ($ajax) $headers[] = 'X-Requested-With: XMLHttpRequest';
    $ch = curl_init(PM_EK_BASE . $path);
    $opt = [
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_REFERER        => PM_EK_BASE . 'student.do',
        CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
        CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 5,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT        => 30,
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        CURLOPT_COOKIEFILE     => $jar,
        CURLOPT_COOKIEJAR      => $jar,
        CURLOPT_WRITEFUNCTION  => function ($c, $chunk) use (&$body) {
            if (strlen($body) + strlen($chunk) > 2 * 1024 * 1024) return 0;
            $body .= $chunk;
            return strlen($chunk);
        },
    ];
    if ($post !== null) {
        $opt[CURLOPT_POST] = true;
        $opt[CURLOPT_POSTFIELDS] = http_build_query($post);
    }
    curl_setopt_array($ch, $opt);
    $ok = curl_exec($ch) !== false;
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$http, $body, $ok];
}

/** the temporary session files: removed when used, and anything older than 15 minutes is swept */
function pm_ek_jar(string $token): string {
    return sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'pm_ek_' . $token . '.txt';
}
foreach ((array)glob(sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'pm_ek_*') as $old) {
    if (is_file($old) && filemtime($old) < time() - 900) @unlink($old);
}

$in = json_decode((string)file_get_contents('php://input', false, null, 0, 2000), true);
$action = (string)($in['action'] ?? '');
$ip = pm_client_ip();

if ($action === 'send') {
    $mobile = (string)($in['mobile'] ?? '');
    if (!preg_match('/^[6-9]\d{9}$/', $mobile)) pm_ek_out(['status' => 'error', 'message' => 'Enter your 10 digit mobile number.'], 400);
    // phones on one mobile network often share an address, so the per-address limit is the roomier one
    if (!pm_rate_limit($conn, 'ek-send-ip:' . $ip, 10, 900) || !pm_rate_limit($conn, 'ek-send-mob:' . hash('sha256', $mobile), 3, 900)) {
        pm_ek_out(['status' => 'error', 'message' => 'Too many tries. Please wait 15 minutes.'], 429);
    }
    $token = bin2hex(random_bytes(16));
    $jar = pm_ek_jar($token);
    [$http, , $ok] = pm_ek_call('student.do', $jar);                       // opens the eKalyan session
    if (!$ok || $http !== 200) {
        @unlink($jar);
        pm_ek_out(['status' => 'error', 'message' => 'eKalyan is not answering. Try again in a while.'], 502);
    }
    [$http, $body, $ok] = pm_ek_call('student.do?mode=sendStudOTP', $jar, ['mobileNo' => $mobile], true);
    $body = trim($body);
    if (!$ok || $http !== 200 || strpos($body, '1:') !== 0) {
        @unlink($jar);
        // eKalyan's own words ("number not found" etc.), cut short and without markup
        $msg = trim(strip_tags(preg_replace('/^\d:/', '', $body)));
        pm_ek_out(['status' => 'error', 'message' => $msg !== '' && strlen($msg) < 200 ? $msg : 'Could not send the OTP. Check the number you used for the scholarship.'], 400);
    }
    // keep the mobile number only inside the temporary session file, next to the cookies
    file_put_contents($jar . '.m', $mobile);
    pm_ek_out(['status' => 'success', 'token' => $token, 'message' => 'OTP sent to your registered mobile number.']);
}

if ($action === 'verify') {
    $token = (string)($in['token'] ?? '');
    $otp = (string)($in['otp'] ?? '');
    if (!preg_match('/^[a-f0-9]{32}$/', $token) || !preg_match('/^\d{4,8}$/', $otp)) pm_ek_out(['status' => 'error', 'message' => 'Enter the OTP you received.'], 400);
    if (!pm_rate_limit($conn, 'ek-verify-ip:' . $ip, 20, 900)) pm_ek_out(['status' => 'error', 'message' => 'Too many tries. Please wait 15 minutes.'], 429);
    $jar = pm_ek_jar($token);
    if (!is_file($jar) || !is_file($jar . '.m') || filemtime($jar) < time() - 600) {
        @unlink($jar);
        @unlink($jar . '.m');
        pm_ek_out(['status' => 'error', 'message' => 'The OTP time is over. Please start again.'], 410);
    }
    $mobile = (string)file_get_contents($jar . '.m');
    // one OTP try per session: a wrong OTP asks for a new one, so this cannot be used to guess OTPs
    [$http, $body, $ok] = pm_ek_call('student.do', $jar, [
        'mode'              => 'studentServiceForward',
        'dyna(userType)'    => 't',
        'dyna(loginType)'   => 'otp',
        'dyna(mobileNo)'    => $mobile,
        'dyna(otp)'         => $otp,
    ]);
    @unlink($jar);
    @unlink($jar . '.m');
    if (!$ok || $http !== 200 || $body === '') pm_ek_out(['status' => 'error', 'message' => 'eKalyan is not answering. Try again in a while.'], 502);
    // the login form again means the OTP was refused
    if (strpos($body, 'name="studLoginForm"') !== false) pm_ek_out(['status' => 'error', 'message' => 'The OTP is wrong or has expired. Please start again.'], 401);

    // pull the tables and the text out of the page the student is taken to
    $body = preg_replace('~<(script|style|noscript)\b.*?</\1>~is', '', $body);
    $dom = new DOMDocument();
    libxml_use_internal_errors(true);
    $dom->loadHTML('<?xml encoding="utf-8"?>' . $body);
    libxml_clear_errors();
    $clean = fn($s) => trim(preg_replace('/\s+/u', ' ', (string)$s));
    $tables = [];
    foreach ($dom->getElementsByTagName('table') as $t) {
        if (count($tables) >= 8) break;
        $rows = [];
        foreach ($t->getElementsByTagName('tr') as $tr) {
            $cells = [];
            foreach ($tr->childNodes as $td) {
                if ($td->nodeName === 'td' || $td->nodeName === 'th') $cells[] = $clean($td->textContent);
            }
            if (array_filter($cells, fn($c) => $c !== '')) $rows[] = array_slice($cells, 0, 10);
            if (count($rows) >= 40) break;
        }
        if ($rows) $tables[] = $rows;
    }
    $main = $dom->getElementsByTagName('body')->item(0);
    $text = $main ? $clean($main->textContent) : '';
    pm_ek_out(['status' => 'success', 'tables' => $tables, 'text' => $tables ? '' : mb_substr($text, 0, 1500)]);
}

pm_ek_out(['status' => 'error', 'message' => 'Unknown request.'], 400);
