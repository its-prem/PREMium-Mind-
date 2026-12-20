<?php
/**
 * Upload to Hostinger premind/admin/ as: errors.php   (admin only)
 *   GET   admin/errors.php                          -> { errors: [...] }
 *   POST  action=fix | delete   id                  -> { errors }
 *   POST  action=clear_fixed                        -> { errors }
 */
require_once __DIR__ . '/_boot.php';
require_once __DIR__ . '/../pm_errors.php';
pm_admin_require();
pm_errors_ensure($conn);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = (string)pm_in('action');
    $id = pm_in_int('id');
    if ($action === 'clear_fixed') {
        $conn->query('DELETE FROM pm_errors WHERE fixed = 1');
    } elseif ($action === 'fix' || $action === 'delete') {
        $sql = $action === 'fix' ? 'UPDATE pm_errors SET fixed = 1 WHERE id = ?' : 'DELETE FROM pm_errors WHERE id = ?';
        $stmt = $conn->prepare($sql);
        if (!$stmt) pm_admin_fail('Could not save.', 500);
        $stmt->bind_param('i', $id);
        $stmt->execute();
        $stmt->close();
    } else {
        pm_admin_fail('Unknown action.');
    }
}

$rows = pm_rows($conn->query('SELECT id, kind, message, detail, page, device, hits, first_seen, last_seen, fixed FROM pm_errors ORDER BY fixed ASC, last_seen DESC LIMIT 200'));
pm_admin_ok(['errors' => $rows]);
