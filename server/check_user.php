<?php
/**
 * Upload to Hostinger premind/ as: check_user.php   (replaces the old one)
 *   POST check_user.php  email=...   -> { exists: true|false }
 *
 * Only our own website / app, a limited number of checks per address (so nobody can test a long list of emails),
 * and a prepared statement.
 */
require_once __DIR__ . '/pm_cors.php';
pm_cors_json(['POST']);

error_reporting(0);
ini_set('display_errors', 0);
include __DIR__ . '/db_connect.php';
require_once __DIR__ . '/pm_rate_limit.php';

$email = strtolower(trim((string)($_POST['email'] ?? '')));
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    echo json_encode(['exists' => false]);
    exit;
}

// generous: many students share one address on a college Wi-Fi
if (!pm_rate_limit($conn, 'exists-ip:' . pm_client_ip(), 100, 900)) {
    http_response_code(429);
    echo json_encode(['status' => 'error', 'message' => 'Too many attempts. Please wait 15 minutes and try again.']);
    exit;
}

$stmt = $conn->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
$stmt->bind_param('s', $email);
$stmt->execute();
$stmt->store_result();
echo json_encode(['exists' => $stmt->num_rows > 0]);
$stmt->close();
$conn->close();
