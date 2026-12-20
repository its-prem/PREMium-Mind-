<?php
/**
 * Upload to Hostinger premind/ as: register_api.php   (replaces the old one)
 *   POST register_api.php  name, email, phone, password   -> an OTP is mailed; verify_otp.php activates the account
 *
 * Fixes over the old file:
 *   - the OTP is NEVER sent back to the browser (the old file showed it when the mail failed, so anybody could
 *     verify an account for somebody else's email);
 *   - a limit per email and per address (no mail flooding);
 *   - prepared statements, a cryptographically random OTP, no database error text, only our own websites.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['POST']);

error_reporting(0);
ini_set('display_errors', 0);
include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_rate_limit.php';

function pm_reg_answer(string $status, string $message, int $http = 200): void {
    http_response_code($http);
    echo json_encode(['status' => $status, 'message' => $message]);
    exit;
}

// no line breaks or markup in the name: it goes into the mail and into the admin panel
$name     = trim((string)preg_replace('/[\x00-\x1F\x7F<>]+/', ' ', (string)($_POST['name'] ?? '')));
$name     = function_exists('mb_substr') ? mb_substr($name, 0, 80) : substr($name, 0, 80);
$email    = strtolower(trim((string)($_POST['email'] ?? '')));
$phone    = substr((string)preg_replace('/[^0-9+]/', '', (string)($_POST['phone'] ?? '')), 0, 15);
$password = (string)($_POST['password'] ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') pm_reg_answer('error', 'A valid email and a password are required.');
if (strlen($password) < 6) pm_reg_answer('error', 'Password must be at least 6 characters.');

if (!pm_rate_limit($conn, 'register-email:' . $email, 4, 3600) || !pm_rate_limit($conn, 'register-ip:' . pm_client_ip(), 30, 3600)) {
    pm_reg_answer('error', 'Too many attempts. Please try again after an hour.', 429);
}

try {
    $stmt = $conn->prepare('SELECT is_active FROM users WHERE email = ? LIMIT 1');
    $stmt->bind_param('s', $email);
    $stmt->execute();
    $user = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if ($user && (int)$user['is_active'] === 1) pm_reg_answer('error', 'Email already registered and verified! Please Login.');

    $hash = password_hash($password, PASSWORD_BCRYPT);
    $otp  = (string)random_int(100000, 999999);

    if ($user) {
        $stmt = $conn->prepare('UPDATE users SET name = ?, phone = ?, password = ?, otp = ? WHERE email = ?');
        $stmt->bind_param('sssss', $name, $phone, $hash, $otp, $email);
    } else {
        $stmt = $conn->prepare('INSERT INTO users (name, email, phone, password, otp, is_active) VALUES (?, ?, ?, ?, ?, 0)');
        $stmt->bind_param('sssss', $name, $email, $phone, $hash, $otp);
    }
    if (!$stmt->execute()) throw new RuntimeException($stmt->error);
    $stmt->close();
} catch (Throwable $e) {
    error_log('register_api: ' . $e->getMessage());
    pm_reg_answer('error', 'Could not create the account. Please try again.');
}

$subject = 'PREMium Mind - Verify Your Account';
$message = "Hello $name,\n\nYour OTP for registration is: $otp\n\nPlease enter this to activate your account.\n\nWelcome to PREMium Mind!";

if (!mail($email, $subject, $message, 'From: noreply@diplomawallah.in')) {
    error_log('register_api: the OTP mail could not be sent');
    pm_reg_answer('error', 'We could not send the OTP email. Please try again after some time.');
}
pm_reg_answer('success', 'OTP sent to your email successfully.');
