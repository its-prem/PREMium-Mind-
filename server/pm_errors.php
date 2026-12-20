<?php
/**
 * Upload to Hostinger premind/ as: pm_errors.php
 *
 * The website's error report: table pm_errors (created by itself). The same error is one row with a counter.
 * An email goes to ADMIN_EMAILS (.env) when something new breaks, at most once in 30 minutes.
 */
require_once __DIR__ . '/pm_settings.php';
require_once __DIR__ . '/pm_admin_emails.php';

const PM_ERROR_KINDS = ['crash', 'script', 'server', 'network', 'slow', 'load'];
const PM_ERROR_ROWS_MAX = 500;

function pm_errors_ensure(mysqli $conn): void {
    static $done = false;
    if ($done) return;
    $conn->query('CREATE TABLE IF NOT EXISTS pm_errors (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        hash CHAR(64) NOT NULL UNIQUE,
        kind VARCHAR(12) NOT NULL,
        message VARCHAR(300) NOT NULL,
        detail VARCHAR(1000) NOT NULL DEFAULT "",
        page VARCHAR(200) NOT NULL DEFAULT "",
        device VARCHAR(80) NOT NULL DEFAULT "",
        hits INT UNSIGNED NOT NULL DEFAULT 1,
        first_seen INT UNSIGNED NOT NULL,
        last_seen INT UNSIGNED NOT NULL,
        fixed TINYINT(1) NOT NULL DEFAULT 0,
        KEY last_seen (last_seen)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $done = true;
}

/** Cuts a text to size and takes out what must never be stored (emails, tokens, phone numbers, ?query parts). */
function pm_errors_clean($v, int $max): string {
    $s = trim((string)(is_scalar($v) ? $v : ''));
    $s = preg_replace('~\?[^\s"\')]*~', '', $s);
    $s = preg_replace('~[^\s@/]+@[^\s@/]+\.[a-z]{2,}~i', '[email]', $s);
    $s = preg_replace('~[A-Za-z0-9_-]{32,}(\.[A-Za-z0-9_-]+)*~', '[long]', $s);
    $s = preg_replace('~\d{9,}~', '[number]', $s);
    $s = (string)$s;
    return function_exists('mb_substr') ? mb_substr($s, 0, $max) : substr($s, 0, $max);
}

/** Saves one report. Returns the row when it is worth an email, otherwise null. */
function pm_errors_record(mysqli $conn, array $e): ?array {
    pm_errors_ensure($conn);
    $kind = (string)($e['kind'] ?? '');
    if (!in_array($kind, PM_ERROR_KINDS, true)) return null;
    $message = pm_errors_clean($e['message'] ?? '', 300);
    if ($message === '') return null;
    $detail = pm_errors_clean($e['detail'] ?? '', 1000);
    $page   = pm_errors_clean($e['page'] ?? '', 200);
    $device = pm_errors_clean($e['device'] ?? '', 80);
    $now = time();
    // server and network problems are one row per message; page errors also differ by page
    $hash = hash('sha256', $kind . '|' . $message . '|' . (in_array($kind, ['server', 'network', 'slow'], true) ? '' : $page));

    $stmt = $conn->prepare('SELECT hits, fixed FROM pm_errors WHERE hash = ?');
    if (!$stmt) return null;
    $stmt->bind_param('s', $hash);
    $stmt->execute();
    $stmt->bind_result($hits, $fixed);
    $known = (bool)$stmt->fetch();
    $stmt->close();

    $stmt = $conn->prepare(
        'INSERT INTO pm_errors (hash, kind, message, detail, page, device, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE hits = hits + 1, last_seen = VALUES(last_seen), detail = VALUES(detail),
           page = VALUES(page), device = VALUES(device), fixed = 0'
    );
    if (!$stmt) return null;
    $stmt->bind_param('ssssssii', $hash, $kind, $message, $detail, $page, $device, $now, $now);
    $stmt->execute();
    $stmt->close();

    $count = $known ? (int)$hits + 1 : 1;
    // one student's weak internet is not news: network / slow tell only from the 3rd time
    if ($kind === 'network' || $kind === 'slow') $worth = ($count === 3);
    else $worth = !$known || (int)$fixed === 1;
    return $worth ? ['kind' => $kind, 'message' => $message, 'page' => $page, 'device' => $device, 'hits' => $count] : null;
}

/** Keeps the table small. */
function pm_errors_tidy(mysqli $conn): void {
    pm_errors_ensure($conn);
    $conn->query('DELETE FROM pm_errors WHERE last_seen < ' . (time() - 60 * 86400));
    $conn->query('DELETE FROM pm_errors WHERE id NOT IN (SELECT id FROM (SELECT id FROM pm_errors ORDER BY last_seen DESC LIMIT ' . PM_ERROR_ROWS_MAX . ') k)');
}

/** Email to the admins about new problems. At most one in 30 minutes, so it can never flood the inbox. */
function pm_errors_mail(mysqli $conn, array $rows): void {
    if (!$rows || !function_exists('mail')) return;
    $last = pm_setting_get($conn, 'error_mail') ?? [];
    if (time() - (int)($last['at'] ?? 0) < 1800) return;
    $to = pm_admin_email_list();
    if (!$to) return;
    $text = "Something is not working on PREMium Mind.\n\n";
    foreach (array_slice($rows, 0, 5) as $r) {
        $text .= "- [{$r['kind']}] {$r['message']}\n  page: {$r['page']}  |  device: {$r['device']}  |  times: {$r['hits']}\n";
    }
    $text .= "\nSee all: https://premind.netlify.app/admin/errors\n";
    $headers = "From: PREMium Mind <noreply@premind.diplomawallah.in>\r\nContent-Type: text/plain; charset=utf-8";
    pm_setting_set($conn, 'error_mail', ['at' => time()]);
    @mail(implode(',', $to), 'PREMium Mind: something broke', $text, $headers);
}
