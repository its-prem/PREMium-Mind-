<?php
/**
 * Upload to Hostinger premind/ as: jut_syllabus.php   (needs jut_lib.php, pm_cors.php, pm_settings.php, db_connect.php)
 *
 * Read-only, answered only to our own website and app (opening the address directly gives "Not allowed").
 * JUT's official diploma syllabus (NEP, w.e.f. 2023-24) lives in public Google Drive
 * folders linked from jutranchi.ac.in. This reads those folders once a day.
 *   GET jut_syllabus.php           -> { tree: { "1": [ {id,name,items:[...]} (folder) | {id,name} (file) ] } }
 *                                      folders and names exactly as JUT keeps them on Drive
 *   GET jut_syllabus.php?file=ID   -> that PDF, so it opens in our own reader (only ids from the list)
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET']); // refuses other websites

// A browser names the website on every request our pages make from another address; an address typed or opened
// directly has no name. (A program can fake the name: this keeps people out, it is not a lock for secrets.)
if (!pm_origin_ok((string)($_SERVER['HTTP_ORIGIN'] ?? '')) && ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') !== 'same-origin') {
    http_response_code(403);
    echo json_encode(['status' => 'error', 'message' => 'Not allowed']);
    exit;
}

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/jut_lib.php';

// the folders linked on https://jutranchi.ac.in/?page_id=6473 and ?page_id=6487:
// folder id => [semesters it is for, name of the folder to put its content in ('' = no extra folder)].
// 1st semester: only the revised one (2024-25, page 6487); the older 2023-24 folder is left out on purpose.
const JUT_FOLDERS = [
    '1q-rJA-HulCJ9ZUcMX_dqw__Q7AzJCP6D' => [[1], ''],
    '1LKKpWb9f2XiqGc5M2SWp1Reo7ghjSTqk' => [[2], ''],
    '1-pBVsu13w2JmwGtbYQVCwAUBNq3J26DH' => [[3, 4], ''],
    '1hsCUBjOi1qqIKg0vCBzFhyzikE_sLWMi' => [[3, 4], 'Audit Course'],
];

/** What one public folder holds, or null when it cannot be read. */
function pm_jut_folder(string $id): ?array {
    $html = pm_jut_get('https://drive.google.com/embeddedfolderview?id=' . rawurlencode($id), 2 * 1048576, 30);
    if ($html === '') return null;
    $out = [];
    foreach (array_slice(explode('class="flip-entry" id="entry-', $html), 1) as $part) {
        if (!preg_match('~^([A-Za-z0-9_-]{20,80})"~', $part, $i)) continue;
        if (!preg_match('~<div class="flip-entry-title">([^<]*)<~', $part, $t)) continue;
        $out[] = ['id' => $i[1], 'name' => trim(html_entity_decode($t[1], ENT_QUOTES | ENT_HTML5, 'UTF-8')), 'folder' => (bool)preg_match('~href="[^"]*/folders/~', $part)];
    }
    return $out;
}

/** The folder's content, sub folders included, or null when something could not be read. */
function pm_jut_tree(string $id, int $depth): ?array {
    $list = pm_jut_folder($id);
    if ($list === null) return null;
    $out = [];
    foreach ($list as $e) {
        if ($e['folder']) {
            if ($depth >= 3) continue;
            $items = pm_jut_tree($e['id'], $depth + 1);
            if ($items === null) return null;
            $out[] = ['id' => $e['id'], 'name' => $e['name'], 'items' => $items];
        } else {
            $out[] = ['id' => $e['id'], 'name' => (string)preg_replace('/\.pdf$/i', '', $e['name'])];
        }
    }
    return $out;
}

/** True when the file id is somewhere in the tree. */
function pm_jut_listed(array $items, string $id): bool {
    foreach ($items as $e) {
        if (isset($e['items'])) {
            if (pm_jut_listed($e['items'], $id)) return true;
        } elseif ($e['id'] === $id) {
            return true;
        }
    }
    return false;
}

$data = pm_setting_get($conn, 'jut_syllabus');
$version = md5('tree' . json_encode(JUT_FOLDERS)); // a changed folder list is read again at once
if (empty($data['tree']) || ($data['v'] ?? '') !== $version || time() - (int)($data['at'] ?? 0) > 86400) {
    $tree = [];
    $ok = true;
    foreach (JUT_FOLDERS as $folder => [$sems, $wrap]) {
        $items = pm_jut_tree($folder, 0);
        if ($items === null) {
            $ok = false;
            continue;
        }
        foreach ($sems as $s) {
            if ($wrap !== '') $tree[$s][] = ['id' => $folder, 'name' => $wrap, 'items' => $items];
            else $tree[$s] = array_merge($tree[$s] ?? [], $items);
        }
    }
    // keep the old list when Drive could not be read completely
    if ($tree && ($ok || empty($data['tree']))) {
        $data = ['at' => $ok ? time() : time() - 86400 + 300, 'tree' => $tree, 'v' => $ok ? $version : ''];
        pm_setting_set($conn, 'jut_syllabus', $data);
    }
}
$tree = isset($data['tree']) && is_array($data['tree']) ? $data['tree'] : [];

$want = (string)($_GET['file'] ?? '');
if ($want !== '') {
    $listed = false;
    foreach ($tree as $items) if (pm_jut_listed($items, $want)) $listed = true;
    $path = '';
    if ($listed) {
        $dir = __DIR__ . '/uploads/syllabus/';
        $path = $dir . 'jut_' . $want . '.pdf';
        if (!is_file($path) || time() - filemtime($path) > 7 * 86400) {
            $pdf = pm_jut_get('https://drive.usercontent.google.com/download?export=download&confirm=t&id=' . rawurlencode($want), JUT_MAX, 60);
            if (strncmp($pdf, '%PDF-', 5) === 0 && (is_dir($dir) || @mkdir($dir, 0755, true))) @file_put_contents($path, $pdf, LOCK_EX);
        }
    }
    if ($path === '' || !is_file($path)) {
        http_response_code(404);
        echo json_encode(['status' => 'error', 'message' => 'File not available']);
        exit;
    }
    header('Content-Type: application/pdf');
    header('Content-Length: ' . filesize($path));
    header('Content-Disposition: inline; filename="syllabus.pdf"');
    header('Cache-Control: private, max-age=86400');
    readfile($path);
    exit;
}

echo json_encode(['status' => 'success', 'tree' => (object)$tree], JSON_UNESCAPED_UNICODE);
