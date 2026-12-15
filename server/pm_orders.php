<?php
/**
 * Upload to Hostinger premind/ as: pm_orders.php
 *
 * Shared helpers for the payment files (create_order.php, verify_payment.php, webhook.php):
 *   - pm_orders_ensure_tables($conn)  creates the `orders` table if it is missing
 *   - pm_grant_course(...)            gives a user a course, once (safe to call twice)
 *   - pm_cashfree_fetch_order(...)    asks Cashfree for the real status of an order
 */

require_once __DIR__ . '/pm_load_env.php';
pm_load_dotenv(__DIR__ . '/.env');

/** Our own record of every payment attempt. Cashfree stays the source of truth for "PAID". */
if (!function_exists('pm_orders_ensure_tables')) {
    function pm_orders_ensure_tables(mysqli $conn): void {
        static $done = false;
        if ($done) return;
        $done = true;
        $conn->query("CREATE TABLE IF NOT EXISTS orders (
            id INT AUTO_INCREMENT PRIMARY KEY,
            order_id VARCHAR(64) NOT NULL UNIQUE,
            user_email VARCHAR(190) NOT NULL,
            course_id INT NOT NULL,
            amount DECIMAL(10,2) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'CREATED',
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            paid_at DATETIME NULL,
            INDEX idx_orders_email (user_email),
            INDEX idx_orders_course (course_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        // kind = 'course' (the product) or 'micro' (the extra micro-format of an Important Questions product)
        $col = @$conn->query("SHOW COLUMNS FROM orders LIKE 'kind'");
        if ($col && $col->num_rows === 0) {
            $conn->query("ALTER TABLE orders ADD COLUMN kind VARCHAR(10) NOT NULL DEFAULT 'course'");
        }
    }
}

/** Does user_courses already have this person + course? */
if (!function_exists('pm_user_owns')) {
    function pm_user_owns(mysqli $conn, string $email, int $courseId): bool {
        $stmt = $conn->prepare('SELECT 1 FROM user_courses WHERE user_email = ? AND course_id = ? LIMIT 1');
        if (!$stmt) return false;
        $stmt->bind_param('si', $email, $courseId);
        $stmt->execute();
        $stmt->store_result();
        $has = $stmt->num_rows > 0;
        $stmt->close();
        return $has;
    }
}

/** Gives the course to the user. Returns true when the user owns it afterwards. */
if (!function_exists('pm_grant_course')) {
    function pm_grant_course(mysqli $conn, string $email, int $courseId): bool {
        $email = strtolower(trim($email));
        if ($email === '' || $courseId <= 0) return false;
        if (pm_user_owns($conn, $email, $courseId)) return true;

        date_default_timezone_set('Asia/Kolkata');
        $hasPurchasedAt = false;
        $col = @$conn->query("SHOW COLUMNS FROM user_courses LIKE 'purchased_at'");
        if ($col && $col->num_rows > 0) $hasPurchasedAt = true;

        if ($hasPurchasedAt) {
            $now = date('Y-m-d H:i:s');
            $stmt = $conn->prepare('INSERT INTO user_courses (user_email, course_id, purchased_at) VALUES (?, ?, ?)');
            if (!$stmt) return false;
            $stmt->bind_param('sis', $email, $courseId, $now);
        } else {
            $stmt = $conn->prepare('INSERT INTO user_courses (user_email, course_id) VALUES (?, ?)');
            if (!$stmt) return false;
            $stmt->bind_param('si', $email, $courseId);
        }
        $ok = $stmt->execute();
        $stmt->close();
        return $ok || pm_user_owns($conn, $email, $courseId);
    }
}

/** Cashfree order details (array) or null if the call failed. */
if (!function_exists('pm_cashfree_fetch_order')) {
    function pm_cashfree_fetch_order(string $orderId): ?array {
        $appId     = pm_env('CASHFREE_APP_ID');
        $secretKey = pm_env('CASHFREE_SECRET_KEY');
        $env       = pm_env('CASHFREE_ENV', 'PROD');
        if ($appId === '' || $appId === 'CHANGE_ME' || $secretKey === '' || $secretKey === 'CHANGE_ME') return null;

        $url = ($env === 'PROD' ? 'https://api.cashfree.com/pg/orders/' : 'https://sandbox.cashfree.com/pg/orders/')
             . rawurlencode($orderId);
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 20);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Content-Type: application/json',
            'x-api-version: 2023-08-01',
            "x-client-id: $appId",
            "x-client-secret: $secretKey",
        ]);
        $resp = curl_exec($ch);
        curl_close($ch);
        if ($resp === false) return null;
        $data = json_decode($resp, true);
        return is_array($data) ? $data : null;
    }
}

/* ---------------- micro format (A4 boxes) of an Important Questions product ---------------- */

/** Who bought the micro format of which product. */
if (!function_exists('pm_micro_ensure_table')) {
    function pm_micro_ensure_table(mysqli $conn): void {
        static $done = false;
        if ($done) return;
        $done = true;
        $conn->query("CREATE TABLE IF NOT EXISTS user_micro (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_email VARCHAR(190) NOT NULL,
            course_id INT NOT NULL,
            purchased_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_user_course (user_email, course_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        // Micro access the admin switched OFF (Admin -> Micro access). The purchase row stays, so it can be switched ON again.
        $conn->query("CREATE TABLE IF NOT EXISTS user_micro_off (
            user_email VARCHAR(190) NOT NULL,
            course_id INT NOT NULL,
            off_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            off_by VARCHAR(190) NOT NULL DEFAULT '',
            PRIMARY KEY (user_email, course_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    }
}

if (!function_exists('pm_user_owns_micro')) {
    function pm_user_owns_micro(mysqli $conn, string $email, int $courseId): bool {
        pm_micro_ensure_table($conn);
        $stmt = $conn->prepare('SELECT 1 FROM user_micro m WHERE m.user_email = ? AND m.course_id = ?
                                AND NOT EXISTS (SELECT 1 FROM user_micro_off o WHERE o.user_email = m.user_email AND o.course_id = m.course_id) LIMIT 1');
        if (!$stmt) return false;
        $stmt->bind_param('si', $email, $courseId);
        $stmt->execute();
        $stmt->store_result();
        $has = $stmt->num_rows > 0;
        $stmt->close();
        return $has;
    }
}

if (!function_exists('pm_grant_micro')) {
    function pm_grant_micro(mysqli $conn, string $email, int $courseId): bool {
        $email = strtolower(trim($email));
        if ($email === '' || $courseId <= 0) return false;
        pm_micro_ensure_table($conn);
        $stmt = $conn->prepare('INSERT IGNORE INTO user_micro (user_email, course_id) VALUES (?, ?)');
        if (!$stmt) return false;
        $stmt->bind_param('si', $email, $courseId);
        $ok = $stmt->execute();
        $stmt->close();
        // a new payment (or an admin "ON") switches the access on again
        $off = $conn->prepare('DELETE FROM user_micro_off WHERE user_email = ? AND course_id = ?');
        if ($off) {
            $off->bind_param('si', $email, $courseId);
            $off->execute();
            $off->close();
        }
        return $ok || pm_user_owns_micro($conn, $email, $courseId);
    }
}

/** Gives what an order paid for: the product, or its micro format. $order needs user_email, course_id and (optional) kind. */
if (!function_exists('pm_grant_for_order')) {
    function pm_grant_for_order(mysqli $conn, array $order): bool {
        $email = (string)($order['user_email'] ?? '');
        $cid = (int)($order['course_id'] ?? 0);
        return (($order['kind'] ?? 'course') === 'micro')
            ? pm_grant_micro($conn, $email, $cid)
            : pm_grant_course($conn, $email, $cid);
    }
}

/** Does the buyer already own what this order is for? */
if (!function_exists('pm_order_owned')) {
    function pm_order_owned(mysqli $conn, array $order): bool {
        $email = strtolower(trim((string)($order['user_email'] ?? '')));
        $cid = (int)($order['course_id'] ?? 0);
        return (($order['kind'] ?? 'course') === 'micro')
            ? pm_user_owns_micro($conn, $email, $cid)
            : pm_user_owns($conn, $email, $cid);
    }
}
