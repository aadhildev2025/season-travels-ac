<?php
ini_set('display_errors', '0');
error_reporting(E_ALL & ~E_NOTICE & ~E_WARNING & ~E_DEPRECATED);
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

if (isset($_POST['action']) && $_POST['action'] === 'delete') {
    $rawUrls = isset($_POST['urls']) ? json_decode($_POST['urls'], true) : [];
    $deleted = 0;
    $uploadsRoot = realpath(__DIR__ . '/uploads');
    if ($uploadsRoot && is_array($rawUrls)) {
        foreach ($rawUrls as $url) {
            if (!is_string($url)) continue;
            $pos = strpos($url, '/uploads/');
            if ($pos === false) continue;
            $rel = substr($url, $pos + strlen('/uploads/'));
            $rel = urldecode(str_replace('\\', '/', $rel));
            if (strpos($rel, '..') !== false) continue;
            $target = realpath($uploadsRoot . '/' . $rel);
            if ($target && strpos($target, $uploadsRoot) === 0 && is_file($target)) {
                if (@unlink($target)) {
                    $deleted++;
                }
            }
        }
    }
    echo json_encode(['success' => true, 'deleted' => $deleted]);
    exit;
}

if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
    $errCode = isset($_FILES['file']) ? $_FILES['file']['error'] : -1;
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'No file uploaded or upload error (code ' . $errCode . ')']);
    exit;
}

$file = $_FILES['file'];
$maxBytes = 15 * 1024 * 1024; // 15 MB
if ($file['size'] > $maxBytes) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'File size exceeds 15MB limit.']);
    exit;
}

$originalName = basename($file['name']);
$ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
$allowedExts = ['jpg', 'jpeg', 'png', 'pdf'];
if (!in_array($ext, $allowedExts, true)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Only JPG, PNG, and PDF files are allowed.']);
    exit;
}

$finfo = function_exists('finfo_open') ? finfo_open(FILEINFO_MIME_TYPE) : false;
$detectedMime = $finfo ? finfo_file($finfo, $file['tmp_name']) : ($file['type'] ?: 'application/octet-stream');
if ($finfo) {
    finfo_close($finfo);
}

$allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
if (!in_array($detectedMime, $allowedMimes, true)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Invalid file MIME type: ' . $detectedMime]);
    exit;
}

$folder = isset($_POST['folder']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', $_POST['folder']) : 'attachments';
if ($folder === '') {
    $folder = 'attachments';
}

$baseUploadsDir = __DIR__ . '/uploads';
$targetDir = $baseUploadsDir . '/' . $folder;
if (!is_dir($targetDir)) {
    if (!mkdir($targetDir, 0755, true)) {
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Failed to create uploads directory.']);
        exit;
    }
}

$htaccessPath = $baseUploadsDir . '/.htaccess';
if (!file_exists($htaccessPath)) {
    @file_put_contents(
        $htaccessPath,
        "Options -Indexes\n<IfModule mod_headers.c>\n  Header set Access-Control-Allow-Origin \"*\"\n</IfModule>\n<FilesMatch \"\\.(php|phtml|php3|php4|php5|phps)$\">\n  Require all denied\n</FilesMatch>\n"
    );
}

$safeBase = preg_replace('/[^a-zA-Z0-9._-]/', '_', pathinfo($originalName, PATHINFO_FILENAME));
$safeBase = trim($safeBase, '._-');
if ($safeBase === '') {
    $safeBase = 'file';
}
$uniquePrefix = date('Ymd_His') . '_' . bin2hex(random_bytes(4));
$savedFilename = $uniquePrefix . '_' . $safeBase . '.' . $ext;
$targetPath = $targetDir . '/' . $savedFilename;

if (!move_uploaded_file($file['tmp_name'], $targetPath)) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Failed to move uploaded file.']);
    exit;
}

$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host = $_SERVER['HTTP_HOST'] ?? 'seasontravels.com';
$scriptDir = rtrim(dirname($_SERVER['SCRIPT_NAME']), '/\\');
$publicUrl = $scheme . '://' . $host . $scriptDir . '/uploads/' . $folder . '/' . rawurlencode($savedFilename);

echo json_encode([
    'success' => true,
    'url' => $publicUrl,
    'name' => $originalName,
    'mimeType' => $detectedMime,
]);
