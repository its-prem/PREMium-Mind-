<?php
/**
 * Upload to Hostinger premind/admin/ as: resume_templates.php   (admin only)
 * Resume designs written in HTML + CSS.
 *   GET   admin/resume_templates.php                      -> { templates: [ { id, name, html } ] }
 *   POST  action=save    name, html, id (empty = new)     -> { templates, id }
 *   POST  action=delete  id                               -> { templates }
 */
require_once __DIR__ . '/_boot.php';
require_once __DIR__ . '/../pm_settings.php';
pm_admin_require();

$list = array_values(pm_setting_get($conn, 'resume_templates') ?? []);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = (string)pm_in('action');
    $id = (string)pm_in('id');
    $index = -1;
    foreach ($list as $i => $t) {
        if (($t['id'] ?? '') === $id) $index = $i;
    }

    if ($action === 'delete') {
        if ($index < 0) pm_admin_fail('This design is not there.', 404);
        array_splice($list, $index, 1);
    } elseif ($action === 'save') {
        $name = trim((string)pm_in('name'));
        $html = (string)pm_in('html');
        if ($name === '' || strlen($name) > 120) pm_admin_fail('Write a short name.');
        if (trim($html) === '') pm_admin_fail('The HTML box is empty.');
        if (strlen($html) > 100000) pm_admin_fail('The design is too big (max 100 KB).');
        // the website draws designs in a frame without scripts; refuse them here too, so the mistake is seen at once
        if (preg_match('~<\s*(script|iframe|object|embed)\b~i', $html)) pm_admin_fail('Only HTML and CSS are allowed (no script or frame tags).');

        if ($id === '') {
            if (count($list) >= 30) pm_admin_fail('30 designs are the limit. Delete an old one first.');
            $slug = trim(preg_replace('~[^a-z0-9]+~', '-', strtolower($name)), '-');
            if ($slug === '') $slug = 'design';
            $base = 'html-' . substr($slug, 0, 40);
            $id = $base;
            $used = array_column($list, 'id');
            for ($n = 2; in_array($id, $used, true); $n++) $id = $base . '-' . $n;
            $list[] = ['id' => $id, 'name' => $name, 'html' => $html];
        } else {
            if ($index < 0) pm_admin_fail('This design is not there.', 404);
            $list[$index] = ['id' => $id, 'name' => $name, 'html' => $html];
        }
    } else {
        pm_admin_fail('Unknown action.');
    }

    if (!pm_setting_set($conn, 'resume_templates', $list)) pm_admin_fail('Could not save.', 500);
    pm_admin_ok(['templates' => $list, 'id' => $id]);
}

pm_admin_ok(['templates' => $list]);
