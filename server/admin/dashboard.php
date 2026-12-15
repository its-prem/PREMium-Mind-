<?php
/**
 * POST admin/dashboard.php {days, dash_key}
 *   needs the extra password; the server .env holds only its scrambled form (DASHBOARD_HASH). Not set = locked for everybody.
 *   -> stats, last 14 days of sales (from orders) and the latest purchases.
 * Add a new number: add one line to $stats below; the React page shows every key
 * listed in src/admin/tabs/Dashboard.jsx (STAT_CARDS).
 */
require_once __DIR__ . '/_boot.php';
pm_admin_require();

// second lock: the numbers only open with the dashboard password. The server keeps only a scrambled version of it
// (DASHBOARD_HASH in the .env, made by scripts/make-dash-hash.mjs), never the password itself. Not set = locked for everybody.
// Every refusal says the same neutral thing, so a visitor learns nothing.
function pm_dash_refuse(): void {
    pm_admin_fail('No results.', 403, 'dash_locked');
}
$parts = explode(':', trim((string)pm_env('DASHBOARD_HASH')));
if (count($parts) !== 4 || $parts[0] !== 'pbkdf2' || !ctype_xdigit($parts[2]) || !ctype_xdigit($parts[3])) pm_dash_refuse();
$iter = max(10000, min(2000000, (int)$parts[1]));
$given = (string)pm_in('dash_key');
if ($given === '' || strlen($given) > 200) pm_dash_refuse();
$calc = hash_pbkdf2('sha256', $given, hex2bin($parts[2]), $iter, strlen($parts[3]), false);
if (!hash_equals(strtolower($parts[3]), $calc)) {
    if (!pm_rate_limit($conn, 'dash-fail:' . pm_client_ip(), 8, 900)) pm_dash_refuse();
    usleep(700000);
    pm_dash_refuse();
}

pm_orders_ensure_tables($conn);

$stats = [
    'students'      => (int)pm_scalar($conn, 'SELECT COUNT(*) FROM users'),
    'verified'      => (int)pm_scalar($conn, 'SELECT COUNT(*) FROM users WHERE is_active = 1'),
    'courses'       => (int)pm_scalar($conn, 'SELECT COUNT(*) FROM courses WHERE is_deleted = 0'),
    'trashed'       => (int)pm_scalar($conn, 'SELECT COUNT(*) FROM courses WHERE is_deleted = 1'),
    'pendingReports' => (int)pm_scalar($conn, "SELECT COUNT(*) FROM reports WHERE status = 'pending'"),
    'paidOrders'    => (int)pm_scalar($conn, "SELECT COUNT(*) FROM orders WHERE status = 'PAID'"),
    'revenue'       => pm_scalar($conn, "SELECT COALESCE(SUM(amount),0) FROM orders WHERE status = 'PAID'"),
    'revenueToday'  => pm_scalar($conn, "SELECT COALESCE(SUM(amount),0) FROM orders WHERE status = 'PAID' AND DATE(paid_at) = CURDATE()"),
    'revenueYesterday' => pm_scalar($conn, "SELECT COALESCE(SUM(amount),0) FROM orders WHERE status = 'PAID' AND DATE(paid_at) = (CURDATE() - INTERVAL 1 DAY)"),
    'ordersToday'   => (int)pm_scalar($conn, "SELECT COUNT(*) FROM orders WHERE status = 'PAID' AND DATE(paid_at) = CURDATE()"),
    'unfinished'    => (int)pm_scalar($conn, "SELECT COUNT(*) FROM orders WHERE status = 'CREATED' AND created_at >= (NOW() - INTERVAL 2 DAY)"),
    'revenue7'      => pm_scalar($conn, "SELECT COALESCE(SUM(amount),0) FROM orders WHERE status = 'PAID' AND paid_at >= (CURDATE() - INTERVAL 6 DAY)"),
];
// students who joined in the last 7 days (the column may not exist on very old tables)
if (pm_has_column($conn, 'users', 'created_at')) {
    $stats['newStudents7'] = (int)pm_scalar($conn, 'SELECT COUNT(*) FROM users WHERE created_at >= (NOW() - INTERVAL 7 DAY)');
} else {
    $stats['newStudents7'] = 0;
}

// sales per day, last 7 / 14 / 30 days (days with no sale are filled with 0)
$days = (int)pm_in_int('days', 14);
if (!in_array($days, [7, 14, 30], true)) $days = 14;
$byDay = [];
foreach (pm_rows($conn->query(
    "SELECT DATE(paid_at) AS d, COUNT(*) AS n, COALESCE(SUM(amount),0) AS total
       FROM orders WHERE status = 'PAID' AND paid_at >= (CURDATE() - INTERVAL $days DAY + INTERVAL 1 DAY)
      GROUP BY DATE(paid_at)"
)) as $r) {
    $byDay[$r['d']] = ['orders' => (int)$r['n'], 'amount' => (float)$r['total']];
}
$chart = [];
for ($i = $days - 1; $i >= 0; $i--) {
    $d = date('Y-m-d', strtotime("-$i day"));
    $chart[] = ['date' => $d, 'orders' => $byDay[$d]['orders'] ?? 0, 'amount' => $byDay[$d]['amount'] ?? 0];
}

// sales by subject (product) in the same period: what sells best
$bySubject = [];
$sq = $conn->query(
    "SELECT o.course_id, COALESCE(c.title, CONCAT('Product #', o.course_id)) AS title, c.image AS image, COUNT(*) AS n, COALESCE(SUM(o.amount),0) AS total
       FROM orders o LEFT JOIN courses c ON c.id = o.course_id
      WHERE o.status = 'PAID' AND o.paid_at >= (CURDATE() - INTERVAL $days DAY + INTERVAL 1 DAY)
      GROUP BY o.course_id, c.title, c.image ORDER BY total DESC, n DESC LIMIT 8"
);
if ($sq) {
    foreach (pm_rows($sq) as $r) {
        $bySubject[] = ['course_id' => (int)$r['course_id'], 'title' => $r['title'], 'image' => $r['image'], 'orders' => (int)$r['n'], 'amount' => (float)$r['total']];
    }
}

// latest purchases (everything that reached user_courses, paid by gateway or given by hand)
$hasAt = pm_has_column($conn, 'user_courses', 'purchased_at');
$hasId = pm_has_column($conn, 'user_courses', 'id');
$order = [];
if ($hasAt) { $order[] = 'uc.purchased_at IS NULL ASC'; $order[] = 'uc.purchased_at DESC'; }
if ($hasId) $order[] = 'uc.id DESC';
if (!$order) $order[] = 'uc.user_email DESC';
$purchases = pm_rows($conn->query(
    'SELECT uc.user_email, uc.course_id, ' . ($hasAt ? 'uc.purchased_at' : 'NULL') . ' AS purchased_at,
            u.name AS user_name, c.title AS course_title, c.price AS course_price, c.image AS course_image
       FROM user_courses uc
       LEFT JOIN users u ON CONVERT(u.email USING utf8mb4) COLLATE utf8mb4_general_ci = CONVERT(uc.user_email USING utf8mb4) COLLATE utf8mb4_general_ci
       LEFT JOIN courses c ON c.id = uc.course_id
      ORDER BY ' . implode(', ', $order) . ' LIMIT 15'
));

// who bought what: students with only courses, with course + micro, with only micro, with nothing
$ci = "CONVERT(%s USING utf8mb4) COLLATE utf8mb4_general_ci";
$micro = ['none' => 0, 'courseOnly' => 0, 'both' => 0, 'microOnly' => 0, 'subjects' => []];
try {
    pm_micro_ensure_table($conn);
    $on = "NOT EXISTS (SELECT 1 FROM user_micro_off o WHERE o.user_email = m.user_email AND o.course_id = m.course_id)";
    $cOwn = sprintf($ci, 'uc.user_email');
    $mOwn = sprintf($ci, 'm.user_email');
    $courseOwners = (int)pm_scalar($conn, 'SELECT COUNT(DISTINCT ' . $cOwn . ') FROM user_courses uc');
    $microOwners = (int)pm_scalar($conn, 'SELECT COUNT(DISTINCT ' . $mOwn . ") FROM user_micro m WHERE $on");
    $both = (int)pm_scalar($conn, 'SELECT COUNT(DISTINCT ' . $mOwn . ") FROM user_micro m WHERE $on AND EXISTS (SELECT 1 FROM user_courses uc WHERE $cOwn = $mOwn)");
    $micro['both'] = $both;
    $micro['courseOnly'] = max(0, $courseOwners - $both);
    $micro['microOnly'] = max(0, $microOwners - $both);
    $micro['none'] = max(0, (int)$stats['students'] - ($courseOwners + $microOwners - $both));
    // per subject (Important Questions products): owners and how many of them also have the micro format
    $sub = $conn->query(
        "SELECT c.id, c.title, c.image,
                (SELECT COUNT(*) FROM user_courses uc WHERE uc.course_id = c.id) AS owners,
                (SELECT COUNT(*) FROM user_micro m WHERE m.course_id = c.id AND $on) AS micro
           FROM courses c WHERE c.is_deleted = 0 AND c.category = 'important'
         HAVING owners > 0 OR micro > 0 ORDER BY owners DESC, micro DESC LIMIT 10"
    );
    foreach (pm_rows($sub) as $r) {
        $o = (int)$r['owners'];
        $mc = (int)$r['micro'];
        $micro['subjects'][] = ['course_id' => (int)$r['id'], 'title' => $r['title'], 'image' => $r['image'], 'owners' => max($o, $mc), 'micro' => $mc];
    }
} catch (Throwable $e) {
    // the micro tables are not there yet: the split just stays empty
}

pm_admin_ok(['stats' => $stats, 'chart' => $chart, 'days' => $days, 'bySubject' => $bySubject, 'micro' => $micro, 'purchases' => $purchases]);
