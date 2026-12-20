<?php
/**
 * Upload to Hostinger premind/ as: resume_templates.php
 *
 * PUBLIC, read-only: one resume design that the admin added (Admin -> Resume designs).
 *   GET resume_templates.php?id=html-sunrise  -> { status, template: { id, name, html } }
 * The website draws it in a closed frame where no script can run.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET'], true);

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_settings.php';

$id = (string)($_GET['id'] ?? '');
$all = pm_setting_get($conn, 'resume_templates') ?? [];
foreach ($all as $t) {
    if (($t['id'] ?? '') === $id) {
        echo json_encode(['status' => 'success', 'template' => ['id' => $t['id'], 'name' => $t['name'], 'html' => $t['html']]]);
        exit;
    }
}
http_response_code(404);
echo json_encode(['status' => 'error', 'message' => 'This design is not there.']);
