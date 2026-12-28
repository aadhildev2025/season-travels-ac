<?php

function handleSendDocumentEmail(string $docType): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);

    $body = getJsonBody();
    $to = trim((string)($body['toEmail'] ?? $body['to'] ?? ''));
    $subject = trim((string)($body['subject'] ?? 'Season Travels Document'));
    $bodyText = (string)($body['bodyText'] ?? $body['message'] ?? '');
    $pdfBase64 = (string)($body['pdfBase64'] ?? '');
    $pdfFilename = (string)($body['pdfFilename'] ?? 'document.pdf');
    $companyId = (string)($body['companyId'] ?? '');

    if ($docType === 'invoice' && !empty($body['invoiceId'])) {
        $inv = JsonStore::findById('invoices', (string)$body['invoiceId']);
        if ($inv) $companyId = $companyId ?: (string)($inv['companyId'] ?? '');
    } elseif ($docType === 'quotation' && !empty($body['quotationId'])) {
        $qt = JsonStore::findById('quotations', (string)$body['quotationId']);
        if ($qt) $companyId = $companyId ?: (string)($qt['companyId'] ?? '');
    }

    $company = $companyId ? JsonStore::findById('companies', $companyId) : null;
    $html = '<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1e293b;line-height:1.6;">'
        . nl2br(htmlspecialchars($bodyText))
        . '<br/><br/><img src="cid:seasontravels_logo" alt="Season Travels" style="height:28px;width:auto;" /></div>';

    $attachments = [];
    if ($pdfBase64) {
        $cleanB64 = preg_replace('/^data:[^;]+;base64,/', '', $pdfBase64);
        $attachments[] = [
            'filename' => $pdfFilename,
            'content' => $cleanB64,
            'contentType' => 'application/pdf',
            'isBase64' => true,
        ];
    }
    $logoB64 = getLogoBase64FromPublic();
    if ($logoB64) {
        $attachments[] = [
            'cid' => 'seasontravels_logo',
            'filename' => 'logo.png',
            'content' => $logoB64,
            'contentType' => 'image/png',
            'isBase64' => true,
        ];
    }

    $res = sendEmailWithAttachment([
        'to' => $to,
        'subject' => $subject,
        'html' => $html,
        'text' => $bodyText,
        'company' => $company ?? [],
        'attachments' => $attachments,
    ]);

    if (!$res['success']) {
        jsonError($res['error'] ?? 'Failed to send email', 500);
    }
    jsonSuccess(['sent' => true]);
}

function handleNewsletterEmail(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);

    $body = getJsonBody();
    $companyId = (string)($body['companyId'] ?? '');
    $recipients = is_array($body['recipientEmails'] ?? null) ? $body['recipientEmails'] : [];
    $subject = trim((string)($body['subject'] ?? 'Season Travels'));
    $message = (string)($body['message'] ?? '');
    $htmlContent = (string)($body['htmlContent'] ?? '');
    $pdfBase64 = (string)($body['pdfBase64'] ?? '');
    $pdfFileName = (string)($body['pdfFileName'] ?? 'document.pdf');

    if (empty($recipients) || !$subject || (!$message && !$htmlContent)) {
        jsonError('recipientEmails, subject, and message are required', 400);
    }

    $company = $companyId ? JsonStore::findById('companies', $companyId) : null;
    $html = $htmlContent ?: '<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.6;">' . nl2br(htmlspecialchars($message)) . '</div>';

    $attachments = [];
    if ($pdfBase64) {
        $cleanB64 = preg_replace('/^data:[^;]+;base64,/', '', $pdfBase64);
        $attachments[] = [
            'filename' => $pdfFileName,
            'content' => $cleanB64,
            'contentType' => 'application/pdf',
            'isBase64' => true,
        ];
    }

    $sentCount = 0;
    $errors = [];
    foreach ($recipients as $rcpt) {
        $email = trim((string)$rcpt);
        if (!$email || $email === 'customer@season.local') continue;
        $res = sendEmailWithAttachment([
            'to' => $email,
            'subject' => $subject,
            'html' => $html,
            'text' => strip_tags($message ?: $html),
            'company' => $company ?? [],
            'attachments' => $attachments,
        ]);
        if ($res['success']) {
            $sentCount++;
        } else {
            $errors[] = $email . ': ' . ($res['error'] ?? 'Failed');
        }
    }

    recordAuditLog([
        'userId' => $auth['userId'],
        'userName' => $auth['email'] ?? '',
        'companyId' => $companyId,
        'action' => 'SEND_NEWSLETTER',
        'module' => 'COMMUNICATION',
        'newValues' => ['recipientCount' => count($recipients), 'subject' => $subject],
    ]);

    if ($sentCount === 0 && !empty($errors)) {
        jsonError($errors[0], 500);
    }

    jsonSuccess([
        'message' => "Mail sent to {$sentCount} customer(s).",
        'sentCount' => $sentCount,
        'errors' => $errors,
    ]);
}
