<?php
/**
 * D2D PYQ access by email (admin only). Upload to Hostinger as: public_html/premind/admin/d2d_pyq.php
 *
 *   GET  admin/d2d_pyq.php                              -> { rows:[ {email, granted_by, granted_at, has_account} ] }
 *   POST admin/d2d_pyq.php {action:'add', email}        give every year to this email
 *   POST admin/d2d_pyq.php {action:'remove', email}     take it back
 *
 * Same login as the rest of the admin panel (no second sign-in). Same table the D2D PYQ page checks (../d2d_pyq_check.php).
 */
require_once __DIR__ . '/_boot.php';
$admin = pm_admin_require();

$conn->query("CREATE TABLE IF NOT EXISTS d2d_pyq_access (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(190) NOT NULL UNIQUE,
    granted_by VARCHAR(190) NOT NULL DEFAULT '',
    granted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = (string)pm_in('action', '');
    $email = strtolower(trim((string)pm_in('email', '')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) pm_admin_fail('Enter a valid email address.');

    if ($action === 'add') {
        $stmt = $conn->prepare('INSERT INTO d2d_pyq_access (email, granted_by) VALUES (?, ?) ON DUPLICATE KEY UPDATE granted_by = VALUES(granted_by)');
        $stmt->bind_param('ss', $email, $admin);
    } elseif ($action === 'remove') {
        $stmt = $conn->prepare('DELETE FROM d2d_pyq_access WHERE email = ?');
        $stmt->bind_param('s', $email);
    } else {
        pm_admin_fail('Unknown action.');
    }
    if (!$stmt->execute()) pm_admin_fail('Could not save. Please try again.', 500);
    $stmt->close();
}

$rows = pm_rows($conn->query('SELECT email, granted_by, granted_at FROM d2d_pyq_access ORDER BY granted_at DESC, id DESC LIMIT 2000'));

// Mark emails that have no account on the website yet (usually a spelling mistake). null = could not check.
$known = null;
try {
    $res = $conn->query('SELECT email FROM users');
    if ($res) {
        $known = [];
        while ($r = $res->fetch_assoc()) $known[strtolower(trim((string)$r['email']))] = true;
    }
} catch (Throwable $e) {
    $known = null;
}
foreach ($rows as &$row) {
    $row['has_account'] = $known === null ? null : isset($known[strtolower($row['email'])]);
}
unset($row);

pm_admin_ok(['rows' => $rows]);
