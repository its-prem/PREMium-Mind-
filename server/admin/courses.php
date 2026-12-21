<?php
/**
 * Products (the "courses" table).
 *   GET  admin/courses.php                      -> every product + how many students own it
 *   POST admin/courses.php  action=save         -> add (no id) or edit (id)  [multipart: image_file, pdf_file]
 *   POST admin/courses.php  action=flag         -> {id, field, value}   one switch / dropdown
 *   POST admin/courses.php  action=duplicate    -> {id}                 copy a product
 *   POST admin/courses.php  action=trash        -> {id}                 move to trash
 *   POST admin/courses.php  action=restore      -> {id}
 *   POST admin/courses.php  action=delete       -> {id}                 delete for ever (only when trashed)
 *   POST admin/courses.php  action=revoke_all   -> {id}                 take the product away from every student
 *
 * A new product field = add its name to $TEXT_FIELDS (or $FLAG_FIELDS) below, and a line in
 * src/admin/tabs/courses/fields.js. Nothing else.
 */
require_once __DIR__ . '/_boot.php';
require_once __DIR__ . '/../pm_video.php';
$adminEmail = pm_admin_require();

$TEXT_FIELDS = ['title', 'category', 'badge', 'desc1', 'desc2', 'price', 'old_price', 'link',
                'demo_link', 'website_link', 'btn_text', 'btn_type', 'tnc_text', 'download_msg', 'download_at',
                'micro_price', 'micro_download_at', 'micro_tnc_text', 'micro_download_msg'];
$FLAG_FIELDS = ['allow_download', 'show_tnc', 'show_report_btn', 'app_only', 'show_preview', 'grants_pyq',
                'micro_enabled', 'micro_allow_download', 'micro_show_tnc'];
$BTN_TYPES   = ['normal', 'coming_soon', 'disabled_look', 'preview_buy', 'disabled'];

/**
 * Columns that older databases do not have yet. They are added the first time a product is saved.
 *   download_at                     "download on time": when the download unlocks (India time)
 *   qa_text                         the questions & answers text of an Important Questions product
 *   video_lectures                  the lectures (title + YouTube id, JSON) of a Video course
 *   micro_*                         the paid extra "micro format" (A4 boxes) of that product
 */
function pm_ensure_course_columns(mysqli $conn): void {
    static $done = false;
    if ($done) return;
    $done = true;
    $cols = [
        'download_at'          => 'DATETIME NULL DEFAULT NULL',
        'qa_text'              => 'MEDIUMTEXT NULL',
        'video_lectures'       => 'MEDIUMTEXT NULL',
        'video_resources'      => 'MEDIUMTEXT NULL',
        'micro_enabled'        => 'TINYINT(1) NOT NULL DEFAULT 0',
        'micro_price'          => 'DECIMAL(10,2) NULL DEFAULT NULL',
        'micro_allow_download' => 'TINYINT(1) NOT NULL DEFAULT 1',
        'micro_download_at'    => 'DATETIME NULL DEFAULT NULL',
        'micro_tnc_text'       => 'TEXT NULL',
        'micro_download_msg'   => 'TEXT NULL',
        'micro_show_tnc'       => 'TINYINT(1) NOT NULL DEFAULT 0',
    ];
    foreach ($cols as $name => $def) {
        if (!pm_has_column($conn, 'courses', $name)) {
            $conn->query("ALTER TABLE courses ADD COLUMN `$name` $def");
        }
    }
}

/** "2026-12-05T18:00" (from the admin form, India time) -> "2026-12-05 18:00:00", or null when empty / invalid. */
function pm_clean_datetime(string $v): ?string {
    $v = trim($v);
    if ($v === '') return null;
    $v = str_replace('T', ' ', $v);
    if (strlen($v) === 16) $v .= ':00';
    $d = DateTime::createFromFormat('Y-m-d H:i:s', $v);
    return ($d && $d->format('Y-m-d H:i:s') === $v) ? $v : null;
}

function pm_course_id(): int {
    $id = pm_in_int('id');
    if ($id <= 0) pm_admin_fail('Bad product id.');
    return $id;
}

/** Saves an uploaded file after checking type + size. Returns the stored relative path or ''. */
function pm_save_upload(string $field, string $subdir, array $okExt, int $maxBytes): string {
    if (empty($_FILES[$field]) || $_FILES[$field]['error'] === UPLOAD_ERR_NO_FILE) return '';
    $f = $_FILES[$field];
    if ($f['error'] !== UPLOAD_ERR_OK) pm_admin_fail('Upload failed (code ' . (int)$f['error'] . ').');
    if ($f['size'] > $maxBytes) pm_admin_fail('File is too big (max ' . round($maxBytes / 1048576) . ' MB).');
    $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, $okExt, true)) pm_admin_fail('Only ' . implode(', ', $okExt) . ' files are allowed here.');
    // the content must really be an image / a PDF (a renamed script is refused)
    if ($subdir === 'thumbnails' && @getimagesize($f['tmp_name']) === false) pm_admin_fail('That file is not a real image.');
    if ($subdir === 'pdfs' && (string)@file_get_contents($f['tmp_name'], false, null, 0, 5) !== '%PDF-') pm_admin_fail('That file is not a real PDF.');
    $dir = __DIR__ . '/../uploads/' . $subdir . '/';
    if (!is_dir($dir) && !@mkdir($dir, 0755, true)) pm_admin_fail('Could not create the upload folder.', 500);
    $name = time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;   // a fresh safe name, the original is not trusted
    if (!move_uploaded_file($f['tmp_name'], $dir . $name)) pm_admin_fail('Could not save the file.', 500);
    return 'uploads/' . $subdir . '/' . $name;
}

/**
 * A PDF given as a Google Drive link ("anyone with the link can view"): our server downloads it once and keeps it in
 * uploads/pdfs/ like an uploaded file, so the protected reader, page counting and download rules work the same.
 * The student never sees the Drive link. Returns the stored relative path; stops with a clear message when it fails.
 */
function pm_save_drive_pdf(string $link, int $maxBytes): string {
    $link = trim($link);
    $fileId = '';
    if (preg_match('#^[\w-]{20,}$#', $link)) $fileId = $link;
    elseif (preg_match('#^https://(?:drive|docs)\.google\.com/(?:file/d/|open\?id=|uc\?(?:[^\#]*&)?id=)([\w-]{20,})#i', $link, $m)) $fileId = $m[1];
    elseif (preg_match('#^https://drive\.google\.com/[^\#]*[?&]id=([\w-]{20,})#i', $link, $m)) $fileId = $m[1];
    if ($fileId === '') pm_admin_fail('This is not a Google Drive file link. Use: Share > Anyone with the link > Copy link.');
    if (!function_exists('curl_init')) pm_admin_fail('This server cannot download from Drive (cURL is off).', 500);

    $dir = __DIR__ . '/../uploads/pdfs/';
    if (!is_dir($dir) && !@mkdir($dir, 0755, true)) pm_admin_fail('Could not create the upload folder.', 500);
    $name = time() . '_' . bin2hex(random_bytes(3)) . '.pdf';
    $tmp = $dir . $name . '.part';
    $fp = @fopen($tmp, 'wb');
    if (!$fp) pm_admin_fail('Could not save the file.', 500);

    $tooBig = false;
    $written = 0;
    $ch = curl_init('https://drive.usercontent.google.com/download?id=' . rawurlencode($fileId) . '&export=download&confirm=t');
    curl_setopt_array($ch, [
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 4,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT        => 110,
        CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
        CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        CURLOPT_WRITEFUNCTION  => function ($c, $data) use ($fp, $maxBytes, &$written, &$tooBig) {
            $written += strlen($data);
            if ($written > $maxBytes) { $tooBig = true; return 0; }
            return fwrite($fp, $data);
        },
    ]);
    $ok = curl_exec($ch);
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    fclose($fp);

    $head = (string)@file_get_contents($tmp, false, null, 0, 5);
    if ($tooBig) { @unlink($tmp); pm_admin_fail('The Drive file is too big (max ' . round($maxBytes / 1048576) . ' MB).'); }
    if ($ok === false || $http !== 200 || $head !== '%PDF-') {
        @unlink($tmp);
        pm_admin_fail('Could not get a PDF from this Drive link. Check that the file is a PDF and shared as "Anyone with the link".');
    }
    if (!@rename($tmp, $dir . $name)) { @unlink($tmp); pm_admin_fail('Could not save the file.', 500); }
    return 'uploads/pdfs/' . $name;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $rows = pm_rows($conn->query(
        'SELECT c.*, (SELECT COUNT(*) FROM user_courses uc WHERE uc.course_id = c.id) AS enrolled_count
           FROM courses c ORDER BY c.is_deleted ASC, c.sort_order ASC, c.id DESC'
    ));
    foreach ($rows as &$r) {
        // the questions text can be long: the list only says whether there is one (the form loads it when you edit)
        $r['has_qa'] = (isset($r['qa_text']) && trim((string)$r['qa_text']) !== '') ? 1 : 0;
        unset($r['qa_text']);
        // the lectures of a Video course: the list shows how many; the form gets the list itself
        $vl = pm_video_lectures_list($r['video_lectures'] ?? '');
        $r['video_count'] = count($vl);
        $r['video_lectures'] = $vl;
        $r['video_resources'] = pm_video_resources_list($r['video_resources'] ?? '');
    }
    unset($r);
    pm_admin_ok(['courses' => $rows]);
}

$action = (string)pm_in('action');

/* ---------- add / edit ---------- */
if ($action === 'save') {
    $id = pm_in_int('id');
    $vals = [];
    foreach ($TEXT_FIELDS as $f) $vals[$f] = trim((string)pm_in($f, ''));
    foreach ($FLAG_FIELDS as $f) {
        if ($f === 'grants_pyq' && !pm_has_column($conn, 'courses', 'grants_pyq')) continue;
        $vals[$f] = pm_in_flag($f);
    }
    pm_ensure_course_columns($conn);
    $vals['download_at'] = pm_clean_datetime((string)$vals['download_at']);   // empty -> NULL
    // micro format (only meaningful for Important Questions products)
    $mp = trim((string)$vals['micro_price']);
    $vals['micro_price'] = ($mp === '' || !is_numeric($mp)) ? null : round((float)$mp, 2);
    $vals['micro_download_at'] = pm_clean_datetime((string)$vals['micro_download_at']);
    // the questions text: changed only when the form really sent it (it is loaded separately, so never wipe it by accident)
    if (isset($_POST['qa_text'])) {
        $qa = str_replace("\r\n", "\n", (string)$_POST['qa_text']);
        if (strlen($qa) > 600000) pm_admin_fail('The text is too long (max about 600,000 characters).');
        $vals['qa_text'] = trim($qa) === '' ? null : $qa;
    }
    // the lectures of a Video course: changed only when the form really sent them
    if (isset($_POST['video_lectures'])) {
        [$lectures, $vErr] = pm_video_lectures_clean((string)$_POST['video_lectures']);
        if ($vErr !== '') pm_admin_fail($vErr);
        $vals['video_lectures'] = $lectures ? json_encode($lectures, JSON_UNESCAPED_UNICODE) : null;
    }
    if (isset($_POST['video_resources'])) {
        [$resources, $rErr] = pm_video_resources_clean((string)$_POST['video_resources']);
        if ($rErr !== '') pm_admin_fail($rErr);
        $vals['video_resources'] = $resources ? json_encode($resources, JSON_UNESCAPED_UNICODE) : null;
    }
    if ($vals['title'] === '') pm_admin_fail('Title is required.');
    if (!in_array($vals['btn_type'], $BTN_TYPES, true)) $vals['btn_type'] = 'normal';
    if ($vals['btn_text'] === '') $vals['btn_text'] = 'Buy Now';
    if ($vals['category'] === '') $vals['category'] = 'notes';

    $image = pm_save_upload('image_file', 'thumbnails', ['jpg', 'jpeg', 'png', 'webp', 'gif'], 5 * 1048576);
    if ($image !== '') {
        $image = 'https://premind.diplomawallah.in/' . $image;
    } else {
        $image = trim((string)pm_in('existing_image', ''));
        if ($image === '') $image = 'small-logo.png';
    }
    $pdf = pm_save_upload('pdf_file', 'pdfs', ['pdf'], 60 * 1048576);
    if ($pdf === '' && trim((string)pm_in('drive_pdf_link', '')) !== '') {
        $pdf = pm_save_drive_pdf((string)pm_in('drive_pdf_link', ''), 60 * 1048576);   // the Drive link given instead of a file
    }
    if ($pdf === '') $pdf = trim((string)pm_in('existing_pdf', ''));

    $vals['image'] = $image;
    $vals['pdf_file'] = $pdf;

    $cols = array_keys($vals);
    if ($id > 0) {
        $set = implode(', ', array_map(fn($c) => "`$c` = ?", $cols));
        $stmt = $conn->prepare("UPDATE courses SET $set WHERE id = ?");
        $types = str_repeat('s', count($cols)) . 'i';
        $params = array_merge(array_values($vals), [$id]);
    } else {
        $conn->query('UPDATE courses SET sort_order = sort_order + 1');   // a new product goes to rank 1
        $cols[] = 'sort_order';
        $vals['sort_order'] = 1;
        $names = implode(', ', array_map(fn($c) => "`$c`", $cols));
        $marks = implode(', ', array_fill(0, count($cols), '?'));
        $stmt = $conn->prepare("INSERT INTO courses ($names) VALUES ($marks)");
        $types = str_repeat('s', count($cols));
        $params = array_values($vals);
    }
    if (!$stmt) pm_admin_fail('Database error: ' . $conn->error, 500);
    $stmt->bind_param($types, ...$params);
    if (!$stmt->execute()) pm_admin_fail('Save failed: ' . $stmt->error, 500);
    pm_admin_ok(['id' => $id > 0 ? $id : $stmt->insert_id]);
}

/* ---------- the questions text of one product ---------- */
if ($action === 'qa_get') {
    $id = pm_course_id();
    pm_ensure_course_columns($conn);
    $stmt = $conn->prepare('SELECT title, category, qa_text, micro_enabled, micro_price, micro_allow_download, micro_download_at FROM courses WHERE id = ? LIMIT 1');
    $stmt->bind_param('i', $id);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    if (!$row) pm_admin_fail('Product not found.', 404);
    pm_admin_ok(['title' => $row['title'], 'category' => $row['category'], 'text' => (string)($row['qa_text'] ?? ''), 'micro' => [
        'enabled' => !empty($row['micro_enabled']), 'price' => $row['micro_price'],
        'allowDownload' => (int)$row['micro_allow_download'] === 1, 'downloadAt' => $row['micro_download_at'],
    ]]);
}

/* ---------- Video lectures page: save only the lectures + notes/books of one Video course ---------- */
if ($action === 'save_video') {
    $id = pm_course_id();
    pm_ensure_course_columns($conn);
    [$lectures, $vErr] = pm_video_lectures_clean((string)pm_in('video_lectures', ''));
    if ($vErr !== '') pm_admin_fail($vErr);
    [$resources, $rErr] = pm_video_resources_clean((string)pm_in('video_resources', ''));
    if ($rErr !== '') pm_admin_fail($rErr);
    $vl = $lectures ? json_encode($lectures, JSON_UNESCAPED_UNICODE) : null;
    $vr = $resources ? json_encode($resources, JSON_UNESCAPED_UNICODE) : null;
    $stmt = $conn->prepare('UPDATE courses SET video_lectures = ?, video_resources = ? WHERE id = ?');
    $stmt->bind_param('ssi', $vl, $vr, $id);
    if (!$stmt->execute()) pm_admin_fail('Save failed: ' . $stmt->error, 500);
    pm_admin_ok(['count' => count($lectures)]);
}

if ($action === 'qa_save') {
    $id = pm_course_id();
    pm_ensure_course_columns($conn);
    $qa = str_replace("\r\n", "\n", (string)pm_in('text', ''));
    if (strlen($qa) > 600000) pm_admin_fail('The text is too long (max about 600,000 characters).');
    $val = trim($qa) === '' ? null : $qa;
    $stmt = $conn->prepare('UPDATE courses SET qa_text = ? WHERE id = ?');
    $stmt->bind_param('si', $val, $id);
    if (!$stmt->execute()) pm_admin_fail('Save failed: ' . $stmt->error, 500);
    pm_admin_ok();
}

/* ---------- one switch / dropdown ---------- */
if ($action === 'flag') {
    $id = pm_course_id();
    $field = (string)pm_in('field');
    if ($field === 'btn_type') {
        $v = (string)pm_in('value');
        if (!in_array($v, $BTN_TYPES, true)) pm_admin_fail('Bad button type.');
        $stmt = $conn->prepare('UPDATE courses SET btn_type = ? WHERE id = ?');
        $stmt->bind_param('si', $v, $id);
    } elseif (in_array($field, $FLAG_FIELDS, true)) {
        $v = ((string)pm_in('value') === '1' || pm_in('value') === true) ? 1 : 0;
        $stmt = $conn->prepare("UPDATE courses SET `$field` = ? WHERE id = ?");
        $stmt->bind_param('ii', $v, $id);
    } else {
        pm_admin_fail('Unknown field.');
    }
    if (!$stmt->execute()) pm_admin_fail('Update failed: ' . $stmt->error, 500);
    // The "Download" switch of the product list also decides the download of its MICRO format: download ON -> micro download ON right away
    // (and no waiting time any more), download OFF -> micro download OFF. (The micro download can still be set on its own in Edit.)
    if ($field === 'allow_download') {
        pm_ensure_course_columns($conn);
        $m = $conn->prepare($v === 1
            ? 'UPDATE courses SET micro_allow_download = 1, micro_download_at = NULL WHERE id = ?'
            : 'UPDATE courses SET micro_allow_download = 0 WHERE id = ?');
        if ($m) {
            $m->bind_param('i', $id);
            $m->execute();
        }
    }
    pm_admin_ok();
}

/* ---------- copy ---------- */
if ($action === 'duplicate') {
    $id = pm_course_id();
    $res = $conn->query('SELECT * FROM courses WHERE id = ' . $id);
    $row = $res ? $res->fetch_assoc() : null;
    if (!$row) pm_admin_fail('Product not found.', 404);
    unset($row['id']);
    $row['title'] = $row['title'] . ' (copy)';
    $row['is_deleted'] = 0;
    $conn->query('UPDATE courses SET sort_order = sort_order + 1');
    $row['sort_order'] = 1;
    $cols = array_keys($row);
    $names = implode(', ', array_map(fn($c) => "`$c`", $cols));
    $marks = implode(', ', array_fill(0, count($cols), '?'));
    $stmt = $conn->prepare("INSERT INTO courses ($names) VALUES ($marks)");
    $stmt->bind_param(str_repeat('s', count($cols)), ...array_values($row));
    if (!$stmt->execute()) pm_admin_fail('Copy failed: ' . $stmt->error, 500);
    pm_admin_ok(['id' => $stmt->insert_id]);
}

/* ---------- trash / restore / delete ---------- */
if ($action === 'trash' || $action === 'restore') {
    $id = pm_course_id();
    $flag = $action === 'trash' ? 1 : 0;
    $stmt = $conn->prepare('UPDATE courses SET is_deleted = ? WHERE id = ?');
    $stmt->bind_param('ii', $flag, $id);
    if (!$stmt->execute()) pm_admin_fail('Failed: ' . $stmt->error, 500);
    pm_admin_ok();
}

if ($action === 'delete') {
    $id = pm_course_id();
    $stmt = $conn->prepare('DELETE FROM courses WHERE id = ? AND is_deleted = 1');   // only from the trash
    $stmt->bind_param('i', $id);
    if (!$stmt->execute()) pm_admin_fail('Failed: ' . $stmt->error, 500);
    if ($stmt->affected_rows < 1) pm_admin_fail('Move it to trash first.');
    pm_admin_ok();
}

/* ---------- take the product away from every student (a copy is kept in user_courses_revoked) ---------- */
if ($action === 'revoke_all') {
    $id = pm_course_id();
    $conn->query("CREATE TABLE IF NOT EXISTS user_courses_revoked (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_email VARCHAR(190) NOT NULL,
        course_id INT NOT NULL,
        purchased_at DATETIME NULL,
        revoked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        revoked_by VARCHAR(190) NOT NULL DEFAULT '',
        INDEX idx_course (course_id),
        INDEX idx_email (user_email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $removed = (int)pm_scalar($conn, "SELECT COUNT(*) FROM user_courses WHERE course_id = $id");
    $hasAt = pm_has_column($conn, 'user_courses', 'purchased_at');
    $stmt = $conn->prepare($hasAt
        ? 'INSERT INTO user_courses_revoked (user_email, course_id, purchased_at, revoked_by) SELECT user_email, course_id, purchased_at, ? FROM user_courses WHERE course_id = ?'
        : 'INSERT INTO user_courses_revoked (user_email, course_id, revoked_by) SELECT user_email, course_id, ? FROM user_courses WHERE course_id = ?');
    $stmt->bind_param('si', $adminEmail, $id);
    $stmt->execute();
    $stmt->close();

    $stmt = $conn->prepare('DELETE FROM user_courses WHERE course_id = ?');
    $stmt->bind_param('i', $id);
    if (!$stmt->execute()) pm_admin_fail('Failed: ' . $stmt->error, 500);
    pm_admin_ok(['removed' => $removed]);
}

pm_admin_fail('Unknown action.');
