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
        // the same shapes the admin page accepts: watch?v=, youtu.be/, embed/, shorts/, live/ (extra parts like ?si= or &list= are fine)
        if (preg_match('#(?:youtube(?:-nocookie)?\.com/watch\?(?:[^\s\#]*&)?v=|youtu\.be/|youtube(?:-nocookie)?\.com/(?:embed|shorts|live|v)/)([\w-]{11})(?![\w-])#i', $t, $m)) return $m[1];
        if (preg_match('/[?&]v=([\w-]{11})(?![\w-])/', $t, $m)) return $m[1];
        return '';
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
            $chapter = preg_replace('/\s+/u', ' ', trim((string)($row['chapter'] ?? ''))) ?? '';
            if ((function_exists('mb_strlen') ? mb_strlen($chapter) : strlen($chapter)) > 80) return [[], "Lecture $n: the chapter name is too long (max 80 letters)."];
            $out[] = ['title' => $title, 'id' => $id, 'chapter' => $chapter];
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
            $out[] = ['title' => (string)($row['title'] ?? ''), 'id' => $id, 'chapter' => (string)($row['chapter'] ?? '')];
        }
        return $out;
    }
}

/** The Google Drive file id of a pasted Drive link ('' when the text is not a Drive link). */
if (!function_exists('pm_drive_file_id')) {
    function pm_drive_file_id(string $link): string {
        $link = trim($link);
        if (preg_match('#^https://(?:drive|docs)\.google\.com/(?:[^\s\#?]*/)?(?:file|document|presentation)/(?:u/\d+/)?d/([\w-]{20,})#i', $link, $m)) return $m[1];
        if (preg_match('#^https://(?:drive|docs)\.google\.com/[^\s\#]*[?&]id=([\w-]{20,})#i', $link, $m)) return $m[1];
        return '';
    }
}

/**
 * Downloads a public Google Drive PDF into uploads/pdfs/ (like an uploaded file). Returns [ 'uploads/pdfs/<name>.pdf', '' ] or [ '', message ].
 * $baseDir is the premind/ folder (where uploads/ lives).
 */
if (!function_exists('pm_drive_download_pdf')) {
    function pm_drive_download_pdf(string $fileId, int $maxBytes, string $baseDir): array {
        if ($fileId === '') return ['', 'This is not a Google Drive file link.'];
        if (!function_exists('curl_init')) return ['', 'This server cannot download from Drive (cURL is off).'];
        $dir = rtrim($baseDir, '/\\') . '/uploads/pdfs/';
        if (!is_dir($dir) && !@mkdir($dir, 0755, true)) return ['', 'Could not create the upload folder.'];
        $name = time() . '_' . bin2hex(random_bytes(3)) . '.pdf';
        $tmp = $dir . $name . '.part';
        $fp = @fopen($tmp, 'wb');
        if (!$fp) return ['', 'Could not save the file.'];
        $tooBig = false;
        $written = 0;
        $ch = curl_init('https://drive.usercontent.google.com/download?id=' . rawurlencode($fileId) . '&export=download&confirm=t');
        curl_setopt_array($ch, [
            CURLOPT_FOLLOWLOCATION  => true,
            CURLOPT_MAXREDIRS       => 4,
            CURLOPT_CONNECTTIMEOUT  => 8,
            CURLOPT_TIMEOUT         => 110,
            CURLOPT_PROTOCOLS       => CURLPROTO_HTTPS,
            CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_USERAGENT       => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
            CURLOPT_WRITEFUNCTION   => function ($c, $data) use ($fp, $maxBytes, &$written, &$tooBig) {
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
        if ($tooBig) { @unlink($tmp); return ['', 'The Drive file is too big (max ' . round($maxBytes / 1048576) . ' MB).']; }
        if ($ok === false || $http !== 200 || $head !== '%PDF-') {
            @unlink($tmp);
            return ['', 'Could not get a PDF from this Drive link. Check that the file is a PDF and shared as "Anyone with the link".'];
        }
        if (!@rename($tmp, $dir . $name)) { @unlink($tmp); return ['', 'Could not save the file.']; }
        return ['uploads/pdfs/' . $name, ''];
    }
}

/**
 * Lecture notes and books of a Video course: courses.video_resources = JSON
 *   [ {"title":"...","type":"notes|book","file":"uploads/pdfs/x.pdf","url":"https://..."} ]
 * A resource is either a PDF kept on our server (file: made from a Google Drive link, opens in our own reader) or an
 * outside web link (url). The admin sends rows { title, type, url (a typed link, optional), file (already saved, optional) }.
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
            $type = ($row['type'] ?? '') === 'book' ? 'book' : 'notes';

            // a PDF can be kept as: file (a copy on our server, older rows), drive (a Google Drive file id: the server reads it when
            // a buyer opens it, like the JUT syllabus), or url (an outside web link)
            $file = trim((string)($row['file'] ?? ''));
            if (!preg_match('#^uploads/pdfs/[\w.-]+\.pdf$#', $file) || !is_file(__DIR__ . '/' . $file)) $file = '';
            $drive = trim((string)($row['drive'] ?? ''));
            if (!preg_match('/^[\w-]{20,100}$/', $drive)) $drive = '';
            $url = trim((string)($row['url'] ?? ''));
            $link = '';
            if ($url !== '') {
                $driveId = pm_drive_file_id($url);
                if ($driveId !== '') {
                    $drive = $driveId;
                    $file = '';
                } elseif (preg_match('#^https?://[^\s<>"\']+$#i', $url) && strlen($url) <= 1000) {
                    $link = $url;
                    $file = '';
                    $drive = '';
                } else {
                    return [[], "Note $n: the link must start with https://"];
                }
            }
            if ($file === '' && $drive === '' && $link === '') return [[], "Note $n: add a Google Drive link (or a web link)."];
            $chapter = preg_replace('/\s+/u', ' ', trim((string)($row['chapter'] ?? ''))) ?? '';
            if ((function_exists('mb_strlen') ? mb_strlen($chapter) : strlen($chapter)) > 80) return [[], "Note $n: the chapter name is too long (max 80 letters)."];
            $out[] = ['title' => $title, 'type' => $type, 'file' => $file, 'drive' => $drive, 'url' => $link, 'chapter' => $chapter];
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
            $file = (string)($row['file'] ?? '');
            $drive = (string)($row['drive'] ?? '');
            $url = (string)($row['url'] ?? '');
            if (!preg_match('#^uploads/pdfs/[\w.-]+\.pdf$#', $file)) $file = '';
            if (!preg_match('/^[\w-]{20,100}$/', $drive)) $drive = '';
            if (!preg_match('#^https?://#i', $url)) $url = '';
            // a row saved while Drive links were kept as plain links: it is a Drive file all the same
            if ($drive === '' && $url !== '' && pm_drive_file_id($url) !== '') { $drive = pm_drive_file_id($url); $url = ''; }
            if ($file === '' && $drive === '' && $url === '') continue;
            $out[] = ['title' => (string)($row['title'] ?? ''), 'type' => ($row['type'] ?? '') === 'book' ? 'book' : 'notes', 'file' => $file, 'drive' => $drive, 'url' => $url, 'chapter' => (string)($row['chapter'] ?? '')];
        }
        return $out;
    }
}
