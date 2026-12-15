<?php
/**
 * Who has the micro format, per product, with an ON / OFF switch. Upload as: public_html/premind/admin/micro_access.php
 *
 *   GET  admin/micro_access.php?course_id=12&status=all|on|off&search=text&page=1
 *          -> { rows:[{email,name,course_id,title,purchased_at,is_on}], total, page, perPage,
 *               products:[{id,title,total,off}], totals:{total,on,off}, choices:[{id,title}] }
 *   POST admin/micro_access.php {action:'set', email, course_id, on:1|0}
 *          on = 1 switches the access on (and gives it to a student who never paid); on = 0 switches it off. The purchase is kept.
 */
require_once __DIR__ . '/_boot.php';
$admin = pm_admin_require();
pm_micro_ensure_table($conn);

$EMAIL_EQ = 'CONVERT(u.email USING utf8mb4) COLLATE utf8mb4_general_ci = m.user_email COLLATE utf8mb4_general_ci';
$IS_OFF = 'EXISTS (SELECT 1 FROM user_micro_off o WHERE o.user_email = m.user_email AND o.course_id = m.course_id)';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if ((string)pm_in('action') !== 'set') pm_admin_fail('Unknown action.');
    $email = strtolower(trim((string)pm_in('email')));
    $cid = pm_in_int('course_id');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) pm_admin_fail('Enter a valid email address.');
    if ($cid <= 0) pm_admin_fail('Choose a product.');

    if (pm_in_flag('on')) {
        if (!pm_grant_micro($conn, $email, $cid)) pm_admin_fail('Could not switch the access on.', 500);   // also clears the OFF mark
    } else {
        // the row must exist, so "off" never makes up a purchase
        $st = $conn->prepare('SELECT 1 FROM user_micro WHERE user_email = ? AND course_id = ? LIMIT 1');
        $st->bind_param('si', $email, $cid);
        $st->execute();
        $st->store_result();
        $has = $st->num_rows > 0;
        $st->close();
        if (!$has) pm_admin_fail('This student has no micro format for this product.');
        $st = $conn->prepare('REPLACE INTO user_micro_off (user_email, course_id, off_by) VALUES (?, ?, ?)');
        $st->bind_param('sis', $email, $cid, $admin);
        if (!$st->execute()) pm_admin_fail('Could not switch the access off.', 500);
        $st->close();
    }
    pm_admin_ok();
}

$courseId = pm_in_int('course_id');
$status = (string)pm_in('status', 'all');
$search = trim((string)pm_in('search'));
$page = max(1, pm_in_int('page', 1));
$per = 40;
$offset = ($page - 1) * $per;

$where = ['1=1'];
$types = '';
$vals = [];
if ($courseId > 0) { $where[] = 'm.course_id = ?'; $types .= 'i'; $vals[] = $courseId; }
if ($status === 'on')  $where[] = "NOT $IS_OFF";
if ($status === 'off') $where[] = $IS_OFF;
if ($search !== '') {
    $like = '%' . $search . '%';
    $where[] = "(m.user_email LIKE ? OR EXISTS (SELECT 1 FROM users u WHERE $EMAIL_EQ AND u.name LIKE ?))";
    $types .= 'ss';
    $vals[] = $like;
    $vals[] = $like;
}
$whereSql = implode(' AND ', $where);

$st = $conn->prepare("SELECT COUNT(*) FROM user_micro m WHERE $whereSql");
if (!$st) pm_admin_fail('Database error: ' . $conn->error, 500);
if ($types !== '') $st->bind_param($types, ...$vals);
$st->execute();
$st->bind_result($total);
$st->fetch();
$st->close();

$sql = "SELECT m.user_email AS email, m.course_id, m.purchased_at, c.title,
               (SELECT u.name FROM users u WHERE $EMAIL_EQ LIMIT 1) AS name,
               IF($IS_OFF, 0, 1) AS is_on
          FROM user_micro m LEFT JOIN courses c ON c.id = m.course_id
         WHERE $whereSql
         ORDER BY m.purchased_at DESC, m.id DESC LIMIT ? OFFSET ?";
$st = $conn->prepare($sql);
if (!$st) pm_admin_fail('Database error: ' . $conn->error, 500);
$bindTypes = $types . 'ii';
$bindVals = array_merge($vals, [$per, $offset]);
$st->bind_param($bindTypes, ...$bindVals);
$st->execute();
$rows = pm_rows($st->get_result());
$st->close();
foreach ($rows as &$r) {
    $r['course_id'] = (int)$r['course_id'];
    $r['is_on'] = (int)$r['is_on'] === 1;
    if ($r['title'] === null) $r['title'] = 'Product #' . $r['course_id'] . ' (deleted)';
}
unset($r);

// subject-wise numbers (the filter list) and the grand totals
$products = pm_rows($conn->query(
    "SELECT m.course_id AS id, COALESCE(c.title, CONCAT('Product #', m.course_id)) AS title, COUNT(*) AS total, SUM($IS_OFF) AS off_count
       FROM user_micro m LEFT JOIN courses c ON c.id = m.course_id
      GROUP BY m.course_id, c.title ORDER BY title ASC"
));
$totals = ['total' => 0, 'on' => 0, 'off' => 0];
foreach ($products as &$p) {
    $p['id'] = (int)$p['id'];
    $p['total'] = (int)$p['total'];
    $p['off'] = (int)$p['off_count'];
    unset($p['off_count']);
    $totals['total'] += $p['total'];
    $totals['off'] += $p['off'];
}
unset($p);
$totals['on'] = $totals['total'] - $totals['off'];

// products an admin may give the micro format for (Important Questions)
$choices = pm_rows($conn->query("SELECT id, title FROM courses WHERE is_deleted = 0 AND category = 'important' ORDER BY title ASC"));

pm_admin_ok(['rows' => $rows, 'total' => (int)$total, 'page' => $page, 'perPage' => $per, 'products' => $products, 'totals' => $totals, 'choices' => $choices]);
