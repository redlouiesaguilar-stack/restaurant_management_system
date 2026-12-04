<?php
require_once _DIR_ . '/env.php';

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
    $b64Header = base64UrlEncode($header);
    $b64Payload = base64UrlEncode(json_encode($payload));
    $sig = base64UrlEncode(hash_hmac('sha256', "$b64Header.$b64Payload", $secret, true));
    return "$b64Header.$b64Payload.$sig";
}

function verifyJWT($token) {
    $secret = env('JWT_SECRET', 'rms_default_secret_key');
    $parts = explode('.', $token);
    if (count($parts) !== 3) return null;
    list($b64Header, $b64Payload, $b64Sig) = $parts;
    $expected = base64UrlEncode(hash_hmac('sha256', "$b64Header.$b64Payload", $secret, true));
    if (!hash_equals($expected, $b64Sig)) return null;
    $payload = json_decode(base64UrlDecode($b64Payload), true);
    if (!$payload || (isset($payload['exp']) && $payload['exp'] < time())) return null;
    return $payload;
}