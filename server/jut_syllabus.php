<?php
/**
 * Upload to Hostinger premind/ as: jut_syllabus.php   (needs jut_lib.php, pm_cors.php, pm_settings.php, db_connect.php)
 *
 * PUBLIC, read-only. JUT's official diploma syllabus (NEP, w.e.f. 2023-24) lives in public Google Drive
 * folders linked from jutranchi.ac.in. This reads those folders once a day.
 *   GET jut_syllabus.php           -> { sems: { "1": { branches: { cse: {id,name} }, files: [{id,name,group}] } } }
 *   GET jut_syllabus.php?file=ID   -> that PDF, so it opens in our own reader (only ids from the list)
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['GET'], true);

include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/jut_lib.php';

// the folders linked on https://jutranchi.ac.in/?page_id=6473 and ?page_id=6487 => the semesters they are for.
// 1st semester: only the revised one (2024-25, page 6487); the older 2023-24 folder is left out on purpose.
const JUT_FOLDERS = [
    '1q-rJA-HulCJ9ZUcMX_dqw__Q7AzJCP6D' => [1],     // revised 1st semester (2024-25), branch wise
    '1LKKpWb9f2XiqGc5M2SWp1Reo7ghjSTqk' => [2],
    '1-pBVsu13w2JmwGtbYQVCwAUBNq3J26DH' => [3, 4],
    '1hsCUBjOi1qqIKg0vCBzFhyzikE_sLWMi' => [3, 4],  // audit courses, with a folder per semester
];
const JUT_BRANCH_WORDS = [
    'cse' => '/\bCSE\b/i', 'civil' => '/\bcivil\b/i', 'mechanical' => '/\bmech/i', 'metallurgy' => '/metallurg/i',
    'electrical' => '/\bEE\b/i', 'ece' => '/\bECE\b/i', 'automobile' => '/automobile/i', 'mining' => '/\bmining\b/i',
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

/** Adds the files of a folder (and of its sub folders) to the semesters. False when something could not be read. */
function pm_jut_walk(string $id, array $sems, string $group, int $depth, array &$out): bool {
    $list = pm_jut_folder($id);
    if ($list === null) return false;
    foreach ($list as $e) {
        if ($e['folder']) {
            $only = preg_match('/^([1-6])(st|nd|rd|th) sem/i', $e['name'], $m) ? [(int)$m[1]] : $sems; // "3rd sem"
            if ($depth < 2 && !pm_jut_walk($e['id'], $only, $e['name'], $depth + 1, $out)) return false;
            continue;
        }
        if (stripos($group, 'content') !== false && stripos($e['name'], 'audit') !== false) continue; // also in the audit folder
        $name = trim((string)preg_replace('/\.pdf$/i', '', str_replace('_', ' ', $e['name'])));
        $file = ['id' => $e['id'], 'name' => $name];
        $branches = [];
        // a branch's own syllabus goes on the branch button; everything else is listed below
        if (stripos($group, 'content') !== false && stripos($name, 'syllabus') !== false) {
            foreach (JUT_BRANCH_WORDS as $b => $re) if (preg_match($re, $name)) $branches[] = $b;
        }
        foreach ($sems as $s) {
            if ($branches) {
                foreach ($branches as $b) if (!isset($out[$s]['branches'][$b])) $out[$s]['branches'][$b] = $file;
            } else {
                $out[$s]['files'][] = $file + ['group' => trim((string)preg_replace('/\s*[1-6](st|nd|rd|th) Sem$/i', '', $group))];
            }
        }
    }
    return true;
}

$data = pm_setting_get($conn, 'jut_syllabus');
$version = md5(json_encode(JUT_FOLDERS)); // a changed folder list is read again at once
if (empty($data['sems']) || ($data['v'] ?? '') !== $version || time() - (int)($data['at'] ?? 0) > 86400) {
    $sems = [];
    $ok = true;
    foreach (JUT_FOLDERS as $folder => $for) $ok = pm_jut_walk($folder, $for, 'Syllabus', 0, $sems) && $ok;
    // keep the old list when Drive could not be read completely
    if ($sems && ($ok || empty($data['sems']) || ($data['v'] ?? '') !== $version)) {
        $data = ['at' => $ok ? time() : time() - 86400 + 300, 'sems' => $sems, 'v' => $ok ? $version : ''];
        pm_setting_set($conn, 'jut_syllabus', $data);
    }
}
$sems = isset($data['sems']) && is_array($data['sems']) ? $data['sems'] : [];

$want = (string)($_GET['file'] ?? '');
if ($want !== '') {
    $listed = false;
    foreach ($sems as $s) {
        foreach (array_merge(array_values($s['branches'] ?? []), $s['files'] ?? []) as $f) if ($f['id'] === $want) $listed = true;
    }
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
    header('Cache-Control: public, max-age=86400');
    readfile($path);
    exit;
}

echo json_encode(['status' => 'success', 'sems' => (object)$sems], JSON_UNESCAPED_UNICODE);
