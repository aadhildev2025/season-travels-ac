<?php

define('DATA_DIR', __DIR__ . '/../data');
define('JWT_SECRET', getenv('JWT_SECRET') ?: 'season_travels_jwt_secret_key_2026');

if (!is_dir(DATA_DIR)) {
    @mkdir(DATA_DIR, 0755, true);
}

class JsonStore {
    private static array $cache = [];

    private static function filePath(string $collection): string {
        $safe = preg_replace('/[^a-zA-Z0-9_-]/', '', $collection);
        return DATA_DIR . '/' . $safe . '.json';
    }

    public static function all(string $collection): array {
        if (isset(self::$cache[$collection])) {
            return self::$cache[$collection];
        }
        $path = self::filePath($collection);
        if (!file_exists($path)) {
            self::$cache[$collection] = [];
            return [];
        }
        $fp = @fopen($path, 'rb');
        if (!$fp) return [];
        @flock($fp, LOCK_SH);
        $raw = stream_get_contents($fp);
        @flock($fp, LOCK_UN);
        fclose($fp);
        $decoded = json_decode($raw ?: '[]', true);
        $rows = is_array($decoded) ? $decoded : [];
        self::$cache[$collection] = $rows;
        return $rows;
    }

    public static function saveAll(string $collection, array $rows): bool {
        $path = self::filePath($collection);
        if (!is_dir(DATA_DIR)) {
            @mkdir(DATA_DIR, 0755, true);
        }
        $fp = @fopen($path, 'c+b');
        if (!$fp) return false;
        @flock($fp, LOCK_EX);
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode(array_values($rows), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        fflush($fp);
        @flock($fp, LOCK_UN);
        fclose($fp);
        self::$cache[$collection] = array_values($rows);
        return true;
    }

    public static function newId(): string {
        return bin2hex(random_bytes(12));
    }

    public static function nowIso(): string {
        return gmdate('Y-m-d\TH:i:s.000\Z');
    }

    public static function find(string $collection, callable $predicate = null): array {
        $rows = self::all($collection);
        if ($predicate === null) return $rows;
        return array_values(array_filter($rows, $predicate));
    }

    public static function findOne(string $collection, callable $predicate): ?array {
        foreach (self::all($collection) as $row) {
            if ($predicate($row)) return $row;
        }
        return null;
    }

    public static function findById(string $collection, string $id): ?array {
        foreach (self::all($collection) as $row) {
            if ((string)($row['_id'] ?? '') === (string)$id) return $row;
        }
        return null;
    }

    public static function insert(string $collection, array $doc): array {
        $rows = self::all($collection);
        if (empty($doc['_id'])) {
            $doc['_id'] = self::newId();
        }
        if (empty($doc['createdAt'])) {
            $doc['createdAt'] = self::nowIso();
        }
        $doc['updatedAt'] = self::nowIso();
        $rows[] = $doc;
        self::saveAll($collection, $rows);
        return $doc;
    }

    public static function insertMany(string $collection, array $docs): array {
        $rows = self::all($collection);
        $inserted = [];
        foreach ($docs as $doc) {
            if (empty($doc['_id'])) $doc['_id'] = self::newId();
            if (empty($doc['createdAt'])) $doc['createdAt'] = self::nowIso();
            $doc['updatedAt'] = self::nowIso();
            $rows[] = $doc;
            $inserted[] = $doc;
        }
        self::saveAll($collection, $rows);
        return $inserted;
    }

    public static function updateById(string $collection, string $id, array $patch): ?array {
        $rows = self::all($collection);
        $updated = null;
        foreach ($rows as $idx => $row) {
            if ((string)($row['_id'] ?? '') === (string)$id) {
                $merged = array_merge($row, $patch);
                $merged['_id'] = $row['_id'];
                $merged['updatedAt'] = self::nowIso();
                $rows[$idx] = $merged;
                $updated = $merged;
                break;
            }
        }
        if ($updated !== null) {
            self::saveAll($collection, $rows);
        }
        return $updated;
    }

    public static function updateMany(string $collection, callable $predicate, array $patch): int {
        $rows = self::all($collection);
        $count = 0;
        foreach ($rows as $idx => $row) {
            if ($predicate($row)) {
                $merged = array_merge($row, $patch);
                $merged['_id'] = $row['_id'];
                $merged['updatedAt'] = self::nowIso();
                $rows[$idx] = $merged;
                $count++;
            }
        }
        if ($count > 0) {
            self::saveAll($collection, $rows);
        }
        return $count;
    }

    public static function deleteById(string $collection, string $id): ?array {
        $rows = self::all($collection);
        $deleted = null;
        $next = [];
        foreach ($rows as $row) {
            if ($deleted === null && (string)($row['_id'] ?? '') === (string)$id) {
                $deleted = $row;
                continue;
            }
            $next[] = $row;
        }
        if ($deleted !== null) {
            self::saveAll($collection, $next);
        }
        return $deleted;
    }

    public static function deleteMany(string $collection, callable $predicate): int {
        $rows = self::all($collection);
        $next = [];
        $deleted = 0;
        foreach ($rows as $row) {
            if ($predicate($row)) {
                $deleted++;
                continue;
            }
            $next[] = $row;
        }
        if ($deleted > 0) {
            self::saveAll($collection, $next);
        }
        return $deleted;
    }
}

function b64url_encode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function b64url_decode(string $data): string {
    $pad = strlen($data) % 4;
    if ($pad > 0) $data .= str_repeat('=', 4 - $pad);
    return base64_decode(strtr($data, '-_', '+/')) ?: '';
}

function jwt_encode(array $payload, int $ttlSeconds = 604800): string {
    $now = time();
    $payload['iat'] = $now;
    $payload['exp'] = $now + $ttlSeconds;
    $header = b64url_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $body = b64url_encode(json_encode($payload));
    $sig = b64url_encode(hash_hmac('sha256', $header . '.' . $body, JWT_SECRET, true));
    return $header . '.' . $body . '.' . $sig;
}

function jwt_decode(string $token): ?array {
    $parts = explode('.', $token);
    if (count($parts) !== 3) return null;
    [$header, $body, $sig] = $parts;
    $expected = b64url_encode(hash_hmac('sha256', $header . '.' . $body, JWT_SECRET, true));
    if (!hash_equals($expected, $sig)) return null;
    $payload = json_decode(b64url_decode($body), true);
    if (!is_array($payload)) return null;
    if (isset($payload['exp']) && time() >= (int)$payload['exp']) return null;
    return $payload;
}

function getAuthTokenFromRequest(): ?string {
    $auth = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';
    if (!$auth && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $auth = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if (preg_match('/^Bearer\s+(.+)$/i', trim($auth), $m)) {
        return trim($m[1]);
    }
    if (!empty($_COOKIE['token'])) {
        return $_COOKIE['token'];
    }
    return null;
}

function verifyApiAuth(): ?array {
    $token = getAuthTokenFromRequest();
    if (!$token) return null;
    return jwt_decode($token);
}

function hasCompanyAccess(array $user, string $companyId): bool {
    if (($user['role'] ?? '') === 'SUPER_ADMIN') return true;
    $assigned = $user['assignedCompanies'] ?? [];
    if (!is_array($assigned) || empty($assigned)) return false;
    if (in_array('*', $assigned, true)) return true;
    return in_array($companyId, $assigned, true);
}

function jsonSuccess($data, int $status = 200): void {
    http_response_code($status);
    echo json_encode(['success' => true, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function jsonRaw(array $payload, int $status = 200): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function jsonError(string $message, int $status = 400): void {
    http_response_code($status);
    echo json_encode(['success' => false, 'error' => $message], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getJsonBody(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function recordAuditLog(array $entry): void {
    try {
        JsonStore::insert('auditlogs', [
            'userId' => (string)($entry['userId'] ?? ''),
            'userName' => (string)($entry['userName'] ?? ''),
            'companyId' => (string)($entry['companyId'] ?? ''),
            'action' => (string)($entry['action'] ?? ''),
            'module' => (string)($entry['module'] ?? ''),
            'recordId' => (string)($entry['recordId'] ?? ''),
            'oldValues' => $entry['oldValues'] ?? null,
            'newValues' => $entry['newValues'] ?? null,
            'timestamp' => JsonStore::nowIso(),
        ]);
    } catch (\Throwable $e) {
        // Non-critical
    }
}

function getCompanyInvoicePrefix(?array $company): string {
    $code = strtoupper(trim((string)($company['code'] ?? '')));
    $country = strtolower(trim((string)($company['country'] ?? '')));
    if ($code === 'SE' || strpos($country, 'sweden') !== false) return 'SVE';
    if ($code === 'DK' || strpos($country, 'denmark') !== false) return 'DK';
    if ($code === 'IT' || strpos($country, 'italy') !== false) return 'IT';
    if ($code === 'LK' || strpos($country, 'sri lanka') !== false) return 'LK';
    $p = $company['prefixes']['invoice'] ?? '';
    return $p ? strtoupper($p) : 'INV';
}

function extractTrailingNumber(?string $str): int {
    if (!$str) return -1;
    if (preg_match('/(\d+)$/', $str, $m)) {
        return (int)$m[1];
    }
    return -1;
}

function matchesRegexI(?string $value, string $needle): bool {
    if (!$needle) return true;
    return stripos((string)$value, $needle) !== false;
}
