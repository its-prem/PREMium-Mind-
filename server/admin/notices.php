<?php
/**
 * Upload to Hostinger premind/admin/ as: notices.php   (admin only)
 * The notices shown on the website's notice board, next to JUT's.
 *   GET   admin/notices.php                              -> { items }
 *   POST  admin/notices.php  (multipart)  action=add     title, text, date (YYYY-MM-DD), link, file (PDF or photo, max 10 MB)
 *   POST  admin/notices.php               action=delete  id
 */
require_once __DIR__ . '/_boot.php';
require_once __DIR__ . '/../pm_settings.php';
pm_admin_require();

$saved = pm_setting_get($conn, 'own_notices');
$items = is_array($saved) && isset($saved['items']) && is_array($saved['items']) ? array_values($saved['items']) : [];
$dir = __DIR__ . '/../uploads/notices/';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = (string)pm_in('action');
    if ($action === 'add') {
        $title = trim((string)pm_in('title'));
        $text = trim((string)pm_in('text'));
        $link = trim((string)pm_in('link'));
        $date = (string)pm_in('date');
        if ($title === '' || strlen($title) > 600) pm_admin_fail('Write a title (up to 200 characters).');
        if (strlen($text) > 8000) pm_admin_fail('The message is too long.');
        if ($link !== '' && !preg_match('~^https://\S+$~i', $link)) pm_admin_fail('The link must start with https://');
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) $date = gmdate('Y-m-d', time() + 19800); // today in India
        if (count($items) >= 200) pm_admin_fail('There are 200 notices already. Delete some old ones first.');
        $id = 'own_' . bin2hex(random_bytes(8));
        $name = '';
        if (!empty($_FILES['file']) && $_FILES['file']['error'] !== UPLOAD_ERR_NO_FILE) {
            $f = $_FILES['file'];
            if ($f['error'] !== UPLOAD_ERR_OK) pm_admin_fail('Upload failed (code ' . (int)$f['error'] . ').');
            if ($f['size'] > 10 * 1048576) pm_admin_fail('The file is too big (max 10 MB).');
            $ext = '';
            if ((string)@file_get_contents($f['tmp_name'], false, null, 0, 5) === '%PDF-') {
                $ext = 'pdf';
            } else {
                $info = @getimagesize($f['tmp_name']);
                $types = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'];
                $ext = $info !== false ? ($types[$info[2]] ?? '') : '';
            }
            if ($ext === '') pm_admin_fail('Only a PDF, jpg, png or webp file is allowed.');
            if (!is_dir($dir) && !@mkdir($dir, 0755, true)) pm_admin_fail('Could not create the upload folder.', 500);
            $name = $id . '.' . $ext;
            if (!move_uploaded_file($f['tmp_name'], $dir . $name)) pm_admin_fail('Could not save the file.', 500);
        }
        array_unshift($items, ['id' => $id, 'title' => $title, 'text' => $text, 'link' => $link, 'date' => $date, 'file' => $name]);
    } elseif ($action === 'delete') {
        $id = (string)pm_in('id');
        foreach ($items as $i => $n) {
            if (($n['id'] ?? '') !== $id) continue;
            if (!empty($n['file'])) @unlink($dir . basename((string)$n['file']));
            array_splice($items, $i, 1);
            break;
        }
    } else {
        pm_admin_fail('Unknown action.');
    }
    if (!pm_setting_set($conn, 'own_notices', ['items' => $items])) pm_admin_fail('Could not save the notice.', 500);
}

pm_admin_ok(['items' => $items]);
