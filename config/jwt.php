<?php
require_once DIR . '/env.php';

function base64UrlEncode($data) {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64UrlDecode($data) {
    return base64_decode(strtr($data, '-_', '+/'));
}

function generateJWT($payload) {
    $secret = env('JWT_SECRET', 'rms_default_secret_key');
    $header = json_encode(['typ' => 'JWT', 'alg' => 'HS256']);
    $payload['iat'] = time();
    $payload['exp'] = time() + (int)env('JWT_EXPIRY', 1800);
    $base64Header = base64UrlEncode($header);
    $base64Payload = base64UrlEncode(json_encode($payload));
    $signature = hash_hmac('sha256', "$base64Header.$base64Payload", $secret, true);
    $base64Signature = base64UrlEncode($signature);
    return "$base64Header.$base64Payload.$base64Signature";
}

function verifyJWT($token) {
    $secret = env('JWT_SECRET', 'rms_default_secret_key');
    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        return null;
    }
    list($base64Header, $base64Payload, $base64Signature) = $parts;
    $expectedSig = base64UrlEncode(hash_hmac('sha256', "$base64Header.$base64Payload", $secret, true));
    if (!hash_equals($expectedSig, $base64Signature)) {
        return null;
    }
    $payload = json_decode(base64UrlDecode($base64Payload), true);
    if (!$payload || (isset($payload['exp']) && $payload['exp'] < time())) {
        return null;
    }
    return $payload;
}