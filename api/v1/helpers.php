<?php
require_once _DIR_ . '/../../config/database.php';
require_once _DIR_ . '/../../config/jwt.php';

function jsonResponse($data, $status = 200) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data);
    exit;
}

function errorResponse($code, $message, $status = 400) {
    jsonResponse(['error' => ['code' => $code, 'message' => $message]], $status);
}

function getJsonBody() {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function requireAuth($allowedRoles = []) {
    $headers = function_exists('getallheaders') ? getallheaders() : [];
    $authHeader = '';
    foreach ($headers as $k => $v) {
        if (strtolower($k) === 'authorization') {
            $authHeader = $v;
            break;
        }
    }
    if (!$authHeader && isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $authHeader = $_SERVER['HTTP_AUTHORIZATION'];
    }
    if (!preg_match('/Bearer\s+(\S+)/', $authHeader, $matches)) {
        errorResponse('UNAUTHORIZED', 'Authentication token required', 401);
    }
    $payload = verifyJWT($matches[1]);
    if (!$payload) {
        errorResponse('INVALID_TOKEN', 'Session expired or invalid token', 401);
    }
    if (!empty($allowedRoles) && !in_array($payload['role'], $allowedRoles, true)) {
        errorResponse('FORBIDDEN', 'You do not have permission for this action', 403);
    }
    return $payload;
}