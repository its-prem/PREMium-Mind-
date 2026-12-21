<?php
/**
 * Upload to Hostinger premind/ as: pm_trace.php   (a helper, not opened by itself)
 *
 * A short code of a student for the corner of the Micro sheet. Only the admin can read it back (admin/trace.php).
 * The code is 12 letters/digits, e.g. K7M2-9QXA-TR4B: the student number + a signature made with the server's secret,
 * so nobody can invent a code for another student, and it shows nothing about the student without the admin panel.
 */
if (!function_exists('pm_trace_code')) {
    function pm_trace_alpha(): string { return '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; }   // no I, L, O, U: easy to read in a photo

    function pm_trace_key(): string {
        require_once __DIR__ . '/pm_load_secrets.php';
        return hash('sha256', pm_pdf_hmac_secret() . '|trace', true);
    }

    /** the code of a student number */
    function pm_trace_code(int $userId): string {
        $raw = pack('N', $userId) . substr(hash_hmac('sha256', pack('N', $userId), pm_trace_key(), true), 0, 3);   // 7 bytes = 56 bits
        $bits = '';
        for ($i = 0; $i < 7; $i++) $bits .= str_pad(decbin(ord($raw[$i])), 8, '0', STR_PAD_LEFT);
        $bits = str_pad($bits, 60, '0');
        $out = '';
        for ($i = 0; $i < 60; $i += 5) $out .= pm_trace_alpha()[bindec(substr($bits, $i, 5))];
        return substr($out, 0, 4) . '-' . substr($out, 4, 4) . '-' . substr($out, 8, 4);
    }

    /** the student number of a code (look-alike letters fixed), or 0 when the code is not ours */
    function pm_trace_decode(string $code): int {
        $c = strtoupper(preg_replace('/[^0-9A-Za-z]/', '', $code) ?? '');
        $c = strtr($c, ['O' => '0', 'I' => '1', 'L' => '1', 'U' => 'V']);
        if (strlen($c) !== 12) return 0;
        $bits = '';
        for ($i = 0; $i < 12; $i++) {
            $p = strpos(pm_trace_alpha(), $c[$i]);
            if ($p === false) return 0;
            $bits .= str_pad(decbin($p), 5, '0', STR_PAD_LEFT);
        }
        $id = bindec(substr($bits, 0, 32));
        return $id > 0 && hash_equals(pm_trace_code((int)$id), substr($c, 0, 4) . '-' . substr($c, 4, 4) . '-' . substr($c, 8, 4)) ? (int)$id : 0;
    }

    /** the code of the logged-in student, '' when the student cannot be found */
    function pm_trace_for_email(mysqli $conn, string $email): string {
        $st = $conn->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
        if (!$st) return '';
        $st->bind_param('s', $email);
        $st->execute();
        $id = 0;
        $st->bind_result($id);
        $found = $st->fetch();
        $st->close();
        return $found && (int)$id > 0 ? pm_trace_code((int)$id) : '';
    }
}
