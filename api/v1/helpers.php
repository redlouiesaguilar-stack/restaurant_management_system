<?php
require_once DIR . '/../../config/database.php';
require_once DIR . '/../../config/jwt.php';

function jsonResponse($data, $status = 200) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data);
    exit;
}

function errorResponse($code, $message, $status = 400) {
    jsonResponse([
        'error' => [
            'code' => $code,
            'message' => $message
        ]
    ], $status);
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

function sendSmsNotification($pdo, $reservationId, $mobileNo, $message) {
    $stmt = $pdo->prepare("INSERT INTO sms_logs (reservation_id, mobile_no, message, provider_status, attempts) VALUES (?, ?, ?, 'pending', 0)");
    $stmt->execute([$reservationId, $mobileNo, $message]);
    $smsId = $pdo->lastInsertId();

    $apiKey = env('SMS_API_KEY', '');
    if (empty($apiKey) || $apiKey === 'your_semaphore_api_key') {
        $upd = $pdo->prepare("UPDATE sms_logs SET provider_status = 'sent', provider_msg_id = ?, attempts = 1 WHERE sms_id = ?");
        $upd->execute(['SIM-' . uniqid(), $smsId]);
        return 'sent';
    }

    $ch = curl_init('https://api.semaphore.co/api/v4/messages');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_POSTFIELDS => http_build_query([
            'apikey' => $apiKey,
            'number' => $mobileNo,
            'message' => $message,
            'sendername' => env('SMS_SENDER_NAME', 'SEMAPHORE')
        ])
    ]);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($response !== false && $httpCode >= 200 && $httpCode < 300) {
        $decoded = json_decode($response, true);
        $msgId = $decoded[0]['message_id'] ?? ('SMS-' . time());
        $upd = $pdo->prepare("UPDATE sms_logs SET provider_status = 'sent', provider_msg_id = ?, attempts = 1 WHERE sms_id = ?");
        $upd->execute([$msgId, $smsId]);
        return 'sent';
    } else {
        $upd = $pdo->prepare("UPDATE sms_logs SET provider_status = 'pending', attempts = 1 WHERE sms_id = ?");
        $upd->execute([$smsId]);
        return 'pending';
    }
}

function createPayMongoSession($amountPhp, $orderNo, $method) {
    $secretKey = env('PAYMONGO_SECRET_KEY', '');
    if (empty($secretKey) || $secretKey === 'sk_test_your_paymongo_secret_key') {
        return [
            'status' => 'paid',
            'reference' => 'pm_test_' . strtoupper(bin2hex(random_bytes(6))),
            'checkout_url' => null
        ];
    }

    $centavos = (int)round($amountPhp * 100);
    $pmType = ($method === 'ewallet') ? ['gcash', 'paymaya'] : ['card'];
    $payload = [
        'data' => [
            'attributes' => [
                'send_email_receipt' => false,
                'show_description' => true,
                'show_line_items' => true,
                'description' => "Order $orderNo",
                'line_items' => [[
                    'currency' => 'PHP',
                    'amount' => $centavos,
                    'name' => "Restaurant Order $orderNo",
                    'quantity' => 1
                ]],
                'payment_method_types' => $pmType
            ]
        ]
    ];

    $ch = curl_init('https://api.paymongo.com/v1/checkout_sessions');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'Authorization: Basic ' . base64_encode($secretKey . ':')
        ],
        CURLOPT_POSTFIELDS => json_encode($payload)
    ]);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($res === false || $code < 200 || $code >= 300) {
        return null;
    }
    $json = json_decode($res, true);
    return [
        'status' => 'pending',
        'reference' => $json['data']['id'] ?? ('pm_ref_' . time()),
        'checkout_url' => $json['data']['attributes']['checkout_url'] ?? null
    ];
}
