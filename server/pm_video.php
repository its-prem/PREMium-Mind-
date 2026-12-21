<?php
/**
 * Upload to Hostinger premind/ as: pm_video.php   (a helper file: only other PHP files use it)
 *
 * Video courses: the lectures of a course are kept in courses.video_lectures as JSON  [ {"title":"...","id":"<11 letters>"}, ... ].
 *   pm_youtube_id($text)             -> the 11-letter video id of a pasted YouTube link (or '' when it is not one)
 *   pm_video_lectures_clean($json)   -> [ list, error ]  the admin's list checked and made tidy
 *   pm_video_lectures_list($stored)  -> the stored JSON as a clean array (never fails)
 */
if (!function_exists('pm_youtube_id')) {
    function pm_youtube_id(string $text): string {
        $t = trim($text);
        if (preg_match('/^[\w-]{11}$/', $t)) return $t;
        $u = @parse_url(preg_match('#^https?://#i', $t) ? $t : 'https://' . $t);
        if (!$u || empty($u['host'])) return '';
        $host = preg_replace('/^(www\.|m\.)/i', '', strtolower((string)$u['host']));
        $id = '';
        if ($host === 'youtu.be') {
            $parts = explode('/', trim((string)($u['path'] ?? ''), '/'));
            $id = $parts[0] ?? '';
        } elseif ($host === 'youtube.com' || $host === 'youtube-nocookie.com') {
            parse_str((string)($u['query'] ?? ''), $q);
            $id = isset($q['v']) && is_string($q['v']) ? $q['v'] : '';
            if ($id === '' && preg_match('#^/(?:embed|shorts|live|v)/([\w-]{11})#', (string)($u['path'] ?? ''), $m)) $id = $m[1];
        }
        return preg_match('/^[\w-]{11}$/', $id) ? $id : '';
    }
}

if (!function_exists('pm_video_lectures_clean')) {
    /** The admin sends [ {title, url}, ... ] (url may also be a bare id). Returns [ array of {title,id}, error message or '' ]. */
    function pm_video_lectures_clean(string $json): array {
        $json = trim($json);
        if ($json === '') return [[], ''];
        $in = json_decode($json, true);
        if (!is_array($in)) return [[], 'The lecture list is not valid.'];
        if (count($in) > 500) return [[], 'Too many lectures (max 500).'];
        $out = [];
        foreach (array_values($in) as $i => $row) {
            $n = $i + 1;
            if (!is_array($row)) return [[], "Lecture $n is not valid."];
            $title = trim((string)($row['title'] ?? ''));
            $title = preg_replace('/\s+/u', ' ', $title) ?? $title;
            if ($title === '') return [[], "Lecture $n: write the title."];
            if ((function_exists('mb_strlen') ? mb_strlen($title) : strlen($title)) > 150) return [[], "Lecture $n: the title is too long (max 150 letters)."];
            $id = pm_youtube_id((string)($row['url'] ?? $row['id'] ?? ''));
            if ($id === '') return [[], "Lecture $n: the link is not a valid YouTube link."];
            $out[] = ['title' => $title, 'id' => $id];
        }
        return [$out, ''];
    }
}

if (!function_exists('pm_video_lectures_list')) {
    function pm_video_lectures_list($stored): array {
        $in = json_decode((string)$stored, true);
        if (!is_array($in)) return [];
        $out = [];
        foreach ($in as $row) {
            if (!is_array($row)) continue;
            $id = (string)($row['id'] ?? '');
            if (!preg_match('/^[\w-]{11}$/', $id)) continue;
            $out[] = ['title' => (string)($row['title'] ?? ''), 'id' => $id];
        }
        return $out;
    }
}

/**
 * Lecture notes and books of a Video course: courses.video_resources = JSON [ {"title":"...","url":"https://...","type":"notes|book"} ].
 * Only normal web links (http / https) are allowed.
 */
if (!function_exists('pm_video_resources_clean')) {
    function pm_video_resources_clean(string $json): array {
        $json = trim($json);
        if ($json === '') return [[], ''];
        $in = json_decode($json, true);
        if (!is_array($in)) return [[], 'The notes list is not valid.'];
        if (count($in) > 200) return [[], 'Too many notes / books (max 200).'];
        $out = [];
        foreach (array_values($in) as $i => $row) {
            $n = $i + 1;
            if (!is_array($row)) return [[], "Note $n is not valid."];
            $title = trim((string)($row['title'] ?? ''));
            $title = preg_replace('/\s+/u', ' ', $title) ?? $title;
            if ($title === '') return [[], "Note $n: write the title."];
            if ((function_exists('mb_strlen') ? mb_strlen($title) : strlen($title)) > 150) return [[], "Note $n: the title is too long (max 150 letters)."];
            $url = trim((string)($row['url'] ?? ''));
            if (!preg_match('#^https?://[^\s<>"\']+$#i', $url) || strlen($url) > 1000) return [[], "Note $n: the link must start with https://"];
            $type = ($row['type'] ?? '') === 'book' ? 'book' : 'notes';
            $out[] = ['title' => $title, 'url' => $url, 'type' => $type];
        }
        return [$out, ''];
    }
}

if (!function_exists('pm_video_resources_list')) {
    function pm_video_resources_list($stored): array {
        $in = json_decode((string)$stored, true);
        if (!is_array($in)) return [];
        $out = [];
        foreach ($in as $row) {
            if (!is_array($row)) continue;
            $url = (string)($row['url'] ?? '');
            if (!preg_match('#^https?://#i', $url)) continue;
            $out[] = ['title' => (string)($row['title'] ?? ''), 'url' => $url, 'type' => ($row['type'] ?? '') === 'book' ? 'book' : 'notes'];
        }
        return $out;
    }
}

