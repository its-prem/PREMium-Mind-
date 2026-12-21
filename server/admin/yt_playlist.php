<?php
/**
 * Upload to Hostinger premind/admin/ as: yt_playlist.php
 *
 * Admin only. Reads the list of videos (id + title) of a public YouTube playlist so the admin can add a whole Video course
 * with one link.   POST { url: "<playlist link or list id>" }   ->   { status, playlist_title, count, videos: [ {id,title} ] }
 *
 * The playlist page of YouTube is read from our server (no API key). Only youtube.com is ever contacted, and only with an id
 * that was checked here (letters, digits, - and _). Up to 500 videos (5 pages). Private / unlisted-only playlists cannot be read.
 */
require_once __DIR__ . '/_boot.php';
pm_admin_require();
if (!pm_rate_limit($conn, 'ytpl:' . pm_client_ip(), 20, 600)) pm_admin_fail('Too many tries. Please wait a few minutes.', 429, 'rate_limited');

/** The playlist id of a pasted link (or a bare id). */
function pm_yt_list_id(string $text): string {
    $t = trim($text);
    if (preg_match('/^[\w-]{10,80}$/', $t)) return $t;
    $u = @parse_url(preg_match('#^https?://#i', $t) ? $t : 'https://' . $t);
    if (!$u || empty($u['host'])) return '';
    $host = preg_replace('/^(www\.|m\.|music\.)/i', '', strtolower((string)$u['host']));
    if ($host !== 'youtube.com' && $host !== 'youtu.be') return '';
    parse_str((string)($u['query'] ?? ''), $q);
    $id = isset($q['list']) && is_string($q['list']) ? $q['list'] : '';
    return preg_match('/^[\w-]{10,80}$/', $id) ? $id : '';
}

/** GET (no body) or POST (JSON body) to youtube.com; returns the body text or ''. */
function pm_yt_http(string $url, ?string $postJson = null): string {
    if (!function_exists('curl_init')) return '';
    $ch = curl_init($url);
    $headers = ['Accept-Language: en-US,en;q=0.9', 'Cookie: CONSENT=YES+1; SOCS=CAI'];
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_TIMEOUT        => 15,
        CURLOPT_ENCODING       => '',
        CURLOPT_USERAGENT      => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,
    ];
    if ($postJson !== null) {
        $opts[CURLOPT_POST] = true;
        $opts[CURLOPT_POSTFIELDS] = $postJson;
        $headers[] = 'Content-Type: application/json';
    }
    $opts[CURLOPT_HTTPHEADER] = $headers;
    curl_setopt_array($ch, $opts);
    $out = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return ($out !== false && $code === 200) ? (string)$out : '';
}

/** Walks the YouTube JSON: collects videos and the "next page" token (YouTube shows a playlist in two different shapes). */
function pm_yt_walk($node, array &$videos, string &$token): void {
    if (!is_array($node)) return;
    // older shape
    if (isset($node['playlistVideoRenderer']) && is_array($node['playlistVideoRenderer'])) {
        $r = $node['playlistVideoRenderer'];
        $id = (string)($r['videoId'] ?? '');
        $title = (string)($r['title']['runs'][0]['text'] ?? ($r['title']['simpleText'] ?? ''));
        if (preg_match('/^[\w-]{11}$/', $id)) $videos[] = ['id' => $id, 'title' => trim($title)];
        return;
    }
    // current shape
    if (isset($node['lockupViewModel']) && is_array($node['lockupViewModel'])) {
        $r = $node['lockupViewModel'];
        $id = (string)($r['contentId'] ?? '');
        if (($r['contentType'] ?? '') === 'LOCKUP_CONTENT_TYPE_VIDEO' && preg_match('/^[\w-]{11}$/', $id)) {
            $videos[] = ['id' => $id, 'title' => trim((string)($r['metadata']['lockupMetadataViewModel']['title']['content'] ?? ''))];
        }
        return;
    }
    // the token for the next page (in both shapes)
    foreach (['continuationItemRenderer' => 'continuationEndpoint', 'continuationItemViewModel' => 'continuationCommand'] as $holder => $inner) {
        if (!isset($node[$holder][$inner])) continue;
        $c = $node[$holder][$inner];
        $t = $c['continuationCommand']['token'] ?? ($c['innertubeCommand']['continuationCommand']['token'] ?? '');
        if (is_string($t) && $t !== '') $token = $t;
    }
    foreach ($node as $child) if (is_array($child)) pm_yt_walk($child, $videos, $token);
}

$listId = pm_yt_list_id((string)pm_in('url', ''));
if ($listId === '') pm_admin_fail('This is not a YouTube playlist link. It must contain list=...', 400, 'bad_link');

$html = pm_yt_http('https://www.youtube.com/playlist?hl=en&list=' . rawurlencode($listId));
if ($html === '') pm_admin_fail('Could not reach YouTube. Try again in a minute.', 502, 'unreachable');
if (!preg_match('/var ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s', $html, $m)) {
    pm_admin_fail('Could not read this playlist. Is it public?', 422, 'unreadable');
}
$data = json_decode($m[1], true);
if (!is_array($data)) pm_admin_fail('Could not read this playlist. Is it public?', 422, 'unreadable');

$title = (string)($data['metadata']['playlistMetadataRenderer']['title'] ?? '');
$videos = [];
$token = '';
pm_yt_walk($data['contents'] ?? $data, $videos, $token);

// more pages (YouTube shows 100 at a time)
$key = preg_match('/"INNERTUBE_API_KEY":"([\w-]+)"/', $html, $k) ? $k[1] : '';
$ver = preg_match('/"INNERTUBE_CONTEXT_CLIENT_VERSION":"([\d.]+)"/', $html, $v) ? $v[1] : '2.20240101.00.00';
for ($page = 0; $page < 4 && $token !== '' && $key !== '' && count($videos) < 500; $page++) {
    $body = json_encode(['context' => ['client' => ['clientName' => 'WEB', 'clientVersion' => $ver, 'hl' => 'en']], 'continuation' => $token]);
    $raw = pm_yt_http('https://www.youtube.com/youtubei/v1/browse?key=' . rawurlencode($key), $body);
    $token = '';
    $more = json_decode($raw, true);
    if (!is_array($more)) break;
    pm_yt_walk($more, $videos, $token);
}

// the same video twice in a playlist is listed once
$seen = [];
$out = [];
foreach ($videos as $vd) {
    if (isset($seen[$vd['id']])) continue;
    $seen[$vd['id']] = true;
    if ($vd['title'] === '' || $vd['title'] === 'Private video' || $vd['title'] === 'Deleted video') continue;
    $out[] = $vd;
}
if (!$out) pm_admin_fail('No public videos found in this playlist.', 404, 'empty');
$out = array_slice($out, 0, 500);

pm_admin_ok(['playlist_title' => $title, 'count' => count($out), 'videos' => $out]);
