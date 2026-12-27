<?php

ini_set('display_errors', '0');
error_reporting(E_ALL & ~E_NOTICE & ~E_WARNING & ~E_DEPRECATED);
if (!headers_sent() && extension_loaded('zlib') && !ini_get('zlib.output_compression')) {
    @ob_start('ob_gzhandler');
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

require_once __DIR__ . '/lib/store.php';
require_once __DIR__ . '/lib/smtp.php';
require_once __DIR__ . '/handlers/auth.php';
require_once __DIR__ . '/handlers/parties.php';
require_once __DIR__ . '/handlers/sales.php';
require_once __DIR__ . '/handlers/reports.php';
require_once __DIR__ . '/handlers/email.php';

$route = trim((string)($_GET['route'] ?? ''), '/');
if ($route === '') {
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
    if (preg_match('#/api/(.*)$#', $uriPath, $m)) {
        $route = trim($m[1], '/');
    }
}

try {
    if ($route === 'auth/login') handleAuthLogin();
    elseif ($route === 'auth/me') handleAuthMe();
    elseif ($route === 'companies' || $route === 'admin/companies') handleCompanies();
    elseif ($route === 'users' || $route === 'admin/users') handleUsers();
    elseif ($route === 'financial-years') handleFinancialYears();
    elseif ($route === 'audit-logs') handleAuditLogs();
    elseif ($route === 'admin/clear-test-data') handleClearTestData();
    elseif ($route === 'admin/clear-attachments') handleClearAttachments();

    elseif ($route === 'customers') handleCustomers();
    elseif (preg_match('#^customers/([^/]+)/statement$#', $route, $m)) handleCustomerStatement($m[1]);
    elseif ($route === 'vendors') handleVendors();
    elseif (preg_match('#^vendors/([^/]+)/statement$#', $route, $m)) handleVendorStatement($m[1]);
    elseif ($route === 'items') handleItems();

    elseif ($route === 'quotations') handleQuotations();
    elseif (preg_match('#^quotations/([^/]+)/convert$#', $route, $m)) handleConvertQuotation($m[1]);
    elseif ($route === 'quotations/send-email') handleSendDocumentEmail('quotation');

    elseif ($route === 'invoices') handleInvoices();
    elseif ($route === 'invoices/send-email') handleSendDocumentEmail('invoice');

    elseif ($route === 'bills') handleBills();
    elseif ($route === 'payments') handlePayments();
    elseif ($route === 'credit-notes') handleCreditNotes();
    elseif ($route === 'credit-notes/send-email') handleSendDocumentEmail('credit-note');
    elseif ($route === 'refund-notes') handleRefundNotes();
    elseif ($route === 'refund-notes/send-email') handleSendDocumentEmail('refund-note');

    elseif ($route === 'email/newsletter') handleNewsletterEmail();
    elseif ($route === 'email/send') handleSendDocumentEmail('general');

    elseif ($route === 'airlines') handleGenericCrud('airlines', false);
    elseif ($route === 'expenses') handleGenericCrud('expenses', true);
    elseif ($route === 'tickets') handleGenericCrud('tickets', true);
    elseif ($route === 'chart-of-accounts') handleGenericCrud('chartofaccounts', true);
    elseif ($route === 'exchange-rates') handleGenericCrud('exchangerates', false);

    elseif ($route === 'reports') handleReports();
    else jsonError("Route not found: /api/{$route}", 404);
} catch (\Throwable $e) {
    jsonError($e->getMessage(), 500);
}
