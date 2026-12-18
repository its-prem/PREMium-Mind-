<?php
/**
 * Upload to Hostinger premind/ as: ekalyan_status.php   (needs pm_cors.php, pm_rate_limit.php, pm_ip_guard.php, db_connect.php)
 *
 * Shows a student's eKalyan application status on our page. The student logs in with the one-time OTP that eKalyan sends
 * to their own mobile, exactly as on the eKalyan site. A password is NEVER accepted here.
 *   POST {action:'send',   mobile}              -> { status:'success', token, message }
 *   POST {action:'verify', token, otp}          -> { status:'success', years:['2025-26',...] } | { status:'error', message }
 *   POST {action:'status', token, year}         -> { status:'success', details, state, docs } | { status:'success', empty:true }
 *   POST {action:'end',    token}               -> forgets the session at once
 * Nothing is stored or logged: the mobile number and the OTP are used for this one call only, the eKalyan session
 * lives in a temporary file for at most 10 minutes (it is deleted when the student taps "Check again", or after 15 minutes).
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
    @unlink($jar . '.m'); // the mobile number is not needed any more
    // one OTP try per session: a wrong OTP asks for a new one, so this cannot be used to guess OTPs
    [$http, $body, $ok] = pm_ek_call('student.do', $jar, [
        'mode'              => 'studentServiceForward',
        'dyna(userType)'    => 't',
        'dyna(loginType)'   => 'otp',
        'dyna(mobileNo)'    => $mobile,
        'dyna(otp)'         => $otp,
    ]);
    if (!$ok || $http !== 200 || $body === '') {
        @unlink($jar);
        pm_ek_out(['status' => 'error', 'message' => 'eKalyan is not answering. Try again in a while.'], 502);
    }
    // after a right OTP the student is taken to the academic year page; ask for it ourselves, so it does not matter how
    // eKalyan sends the browser there (redirect, script or menu page)
    if (strpos($body, 'id="acYear"') === false) {
        [$http2, $body2, $ok2] = pm_ek_call('studApplStatus.htm', $jar);
        if ($ok2 && $http2 === 200 && strpos($body2, 'id="acYear"') !== false) $body = $body2;
    }
    if (strpos($body, 'id="acYear"') === false) {
        @unlink($jar);
        // eKalyan's own words for a wrong OTP, when the page has them (a short alert message, no markup)
        $why = '';
        if (preg_match('~(?:showAlert\(\s*["\'][a-z]+["\']\s*,\s*|alert\(\s*)["\']([^"\'<>]{4,160})["\']~i', $body, $mm)) $why = trim($mm[1]);
        if ($why === '' && preg_match('~class="[^"]*(?:error|alert|danger)[^"]*"[^>]*>\s*([^<]{4,160})<~i', $body, $mm)) $why = trim($mm[1]);
        pm_ek_out(['status' => 'error', 'message' => $why !== '' ? $why . ' (ask for a new OTP)' : 'The OTP is wrong or has expired. Please start again.'], 401);
    }
    $years = [];
    if (preg_match('~<select[^>]*id="acYear".*?</select>~is', $body, $m) && preg_match_all('~<option[^>]*value="(\d{4}-\d{2})"~', $m[0], $o)) $years = $o[1];
    touch($jar); // the student has 10 more minutes to pick a year
    pm_ek_out(['status' => 'success', 'years' => $years]);
}

if ($action === 'status') {
    $token = (string)($in['token'] ?? '');
    $year = (string)($in['year'] ?? '');
    if (!preg_match('/^[a-f0-9]{32}$/', $token) || !preg_match('/^\d{4}-\d{2}$/', $year)) pm_ek_out(['status' => 'error', 'message' => 'Choose the academic year.'], 400);
    if (!pm_rate_limit($conn, 'ek-status-ip:' . $ip, 40, 900)) pm_ek_out(['status' => 'error', 'message' => 'Too many tries. Please wait 15 minutes.'], 429);
    $jar = pm_ek_jar($token);
    if (!is_file($jar) || filemtime($jar) < time() - 600) {
        @unlink($jar);
        pm_ek_out(['status' => 'error', 'message' => 'Your session is over. Please start again.'], 410);
    }
    [$http, $body, $ok] = pm_ek_call('getStudentApplDetails.htm', $jar, ['acYear' => $year]);
    if (!$ok || $http !== 200 || $body === '') pm_ek_out(['status' => 'error', 'message' => 'eKalyan is not answering. Try again in a while.'], 502);
    if (strpos($body, 'name="studLoginForm"') !== false) {
        @unlink($jar);
        pm_ek_out(['status' => 'error', 'message' => 'Your session is over. Please start again.'], 410);
    }
    touch($jar);

    $body = preg_replace('~<(script|style|noscript)\b.*?</\1>~is', '', $body);
    $dom = new DOMDocument();
    libxml_use_internal_errors(true);
    $dom->loadHTML('<?xml encoding="utf-8"?>' . $body);
    libxml_clear_errors();
    $clean = fn($s) => trim(preg_replace('/\s+/u', ' ', (string)$s));
    // the tables of the page by their heading: "Applicant Details", "Applicant Status", "Documents Uploaded Status"
    $byTitle = [];
    foreach ($dom->getElementsByTagName('table') as $t) {
        $first = $t->getElementsByTagName('tr')->item(0);
        if ($first) $byTitle[strtolower($clean($first->textContent))] = $t;
    }
    $cells = fn($tr) => array_values(array_filter(iterator_to_array($tr->childNodes), fn($n) => $n->nodeName === 'td' || $n->nodeName === 'th'));
    $details = [];   // [label, value]; labels come from the header row, values from the row under it
    if (isset($byTitle['applicant details'])) {
        $rows = iterator_to_array($byTitle['applicant details']->getElementsByTagName('tr'));
        if (isset($rows[1], $rows[2])) {
            $labels = array_map(fn($c) => $clean($c->textContent), $cells($rows[1]));
            $values = array_map(fn($c) => $clean($c->textContent), $cells($rows[2]));
            foreach ($labels as $k => $label) {
                if ($label !== '' && stripos($label, 'academic year') === false && ($values[$k] ?? '') !== '') $details[] = [$label, $values[$k]];
            }
        }
    }
    $state = [];     // [label, value]: "Status" and anything else eKalyan puts there (for example a reason)
    if (isset($byTitle['applicant status'])) {
        foreach ($byTitle['applicant status']->getElementsByTagName('tr') as $n => $tr) {
            if ($n === 0) continue;
            $c = array_map(fn($x) => $clean($x->textContent), $cells($tr));
            if (count($c) >= 2 && $c[1] !== '') $state[] = [$c[0], $c[1]];
        }
    }
    $docs = [];      // [name, uploaded?]: only whether it is there, never the document itself
    if (isset($byTitle['documents uploaded status'])) {
        foreach ($byTitle['documents uploaded status']->getElementsByTagName('tr') as $n => $tr) {
            if ($n === 0) continue;
            $c = $cells($tr);
            if (count($c) < 2) continue;
            $has = $c[1]->getElementsByTagName('a')->length > 0 || $c[1]->getElementsByTagName('img')->length > 0;
            $docs[] = [$clean($c[0]->textContent), $has];
        }
    }
    if (!$details && !$state) pm_ek_out(['status' => 'success', 'empty' => true, 'year' => $year]);
    pm_ek_out(['status' => 'success', 'year' => $year, 'details' => $details, 'state' => $state, 'docs' => $docs]);
}

if ($action === 'end') {
    $token = (string)($in['token'] ?? '');
    if (preg_match('/^[a-f0-9]{32}$/', $token)) {
        @unlink(pm_ek_jar($token));
        @unlink(pm_ek_jar($token) . '.m');
    }
    pm_ek_out(['status' => 'success']);
}

pm_ek_out(['status' => 'error', 'message' => 'Unknown request.'], 400);
