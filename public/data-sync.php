<?php
ini_set('display_errors', '0');
error_reporting(E_ALL & ~E_NOTICE & ~E_WARNING & ~E_DEPRECATED);
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$action = $_GET['action'] ?? $_POST['action'] ?? 'load';
$rawCompanyId = $_GET['companyId'] ?? $_POST['companyId'] ?? 'ALL';
$companyId = preg_replace('/[^a-zA-Z0-9_-]/', '', $rawCompanyId);
if ($companyId === '') {
    $companyId = 'ALL';
}

$dataDir = __DIR__ . '/data-store';
if (!is_dir($dataDir)) {
    if (!mkdir($dataDir, 0755, true)) {
        header('Content-Type: application/json; charset=utf-8');
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Failed to create data-store directory.']);
        exit;
    }
}

$htaccessPath = $dataDir . '/.htaccess';
if (!file_exists($htaccessPath)) {
    @file_put_contents($htaccessPath, "Options -Indexes\n<FilesMatch \"\\.json$\">\n  Require all denied\n</FilesMatch>\n");
}

$filePath = $dataDir . '/branch_' . $companyId . '.json';

if ($action === 'save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    header('Content-Type: application/json; charset=utf-8');
    $rawBody = file_get_contents('php://input');
    $decoded = json_decode($rawBody, true);
    if (!is_array($decoded) || !isset($decoded['endpoints'])) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Invalid JSON payload.']);
        exit;
    }
    $payload = [
        'companyId' => $companyId,
        'updatedAt' => gmdate('c'),
        'endpoints' => $decoded['endpoints'],
    ];
    if (@file_put_contents($filePath, json_encode($payload)) === false) {
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Failed to write snapshot file.']);
        exit;
    }
    echo json_encode(['success' => true, 'updatedAt' => $payload['updatedAt']]);
    exit;
}

if ($action === 'download') {
    if (!file_exists($filePath)) {
        header('Content-Type: application/json; charset=utf-8');
        http_response_code(404);
        echo json_encode(['success' => false, 'error' => 'No saved data found for this branch yet.']);
        exit;
    }
    $filename = 'season-travels-backup-' . $companyId . '-' . date('Y-m-d') . '.json';
    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Content-Length: ' . filesize($filePath));
    readfile($filePath);
    exit;
}

// Default: load
header('Content-Type: application/json; charset=utf-8');
if (!file_exists($filePath)) {
    echo json_encode(['success' => true, 'data' => null]);
    exit;
}
$content = @file_get_contents($filePath);
$parsed = $content ? json_decode($content, true) : null;
echo json_encode(['success' => true, 'data' => $parsed]);
