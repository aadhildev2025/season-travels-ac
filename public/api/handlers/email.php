<?php

function handleSendDocumentEmail(string $docType): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);

    $body = getJsonBody();
    $to = trim((string)($body['email'] ?? $body['toEmail'] ?? $body['to'] ?? ''));
    $cc = trim((string)($body['cc'] ?? ''));
    $bcc = trim((string)($body['bcc'] ?? ''));
    $subject = trim((string)($body['subject'] ?? 'Season Travels Document'));
    $bodyText = (string)($body['bodyText'] ?? $body['message'] ?? '');
    $bodyHtml = (string)($body['bodyHtml'] ?? '');
    $includePdf = $body['includeDocumentPdf'] ?? true;
    $pdfBase64 = (string)($body['pdfBase64'] ?? '');
    $pdfFilename = (string)($body['pdfFilename'] ?? 'document.pdf');
    $companyId = (string)($body['companyId'] ?? '');

    if ($docType === 'invoice' && !empty($body['invoiceId'])) {
        $inv = JsonStore::findById('invoices', (string)$body['invoiceId']);
        if ($inv) {
            $companyId = $companyId ?: (string)($inv['companyId'] ?? '');
            if (!$to) $to = trim((string)($inv['customerEmail'] ?? ''));
        }
    } elseif ($docType === 'quotation' && !empty($body['quotationId'])) {
        $qt = JsonStore::findById('quotations', (string)$body['quotationId']);
        if ($qt) {
            $companyId = $companyId ?: (string)($qt['companyId'] ?? '');
            if (!$to) $to = trim((string)($qt['customerEmail'] ?? ''));
        }
    } elseif ($docType === 'credit-note' && !empty($body['creditNoteId'])) {
        $cn = JsonStore::findById('creditnotes', (string)$body['creditNoteId']);
        if ($cn) {
            $companyId = $companyId ?: (string)($cn['companyId'] ?? '');
            if (!$to) $to = trim((string)($cn['customerEmail'] ?? ''));
        }
    } elseif ($docType === 'refund-note' && !empty($body['refundNoteId'])) {
        $rn = JsonStore::findById('refundnotes', (string)$body['refundNoteId']);
        if ($rn) {
            $companyId = $companyId ?: (string)($rn['companyId'] ?? '');
            if (!$to) $to = trim((string)($rn['customerEmail'] ?? ''));
        }
    }

    if (!$to || strpos($to, '@') === false) {
        jsonError('Valid recipient email address is required.', 400);
    }

    $company = $companyId ? JsonStore::findById('companies', $companyId) : null;
    $html = $bodyHtml
        ? $bodyHtml
        : '<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1e293b;line-height:1.6;">'
            . nl2br(htmlspecialchars($bodyText ?: 'Please find attached your document from Season Travels.'))
            . '</div>';

    $attachments = [];
    if ($includePdf && $pdfBase64) {
        $cleanB64 = preg_replace('/^data:[^;]+;base64,/', '', $pdfBase64);
        $attachments[] = [
            'filename' => $pdfFilename,
            'content' => $cleanB64,
            'contentType' => 'application/pdf',
            'isBase64' => true,
        ];
    }

    if (!empty($body['extraAttachments']) && is_array($body['extraAttachments'])) {
        foreach ($body['extraAttachments'] as $ex) {
            $exB64 = (string)($ex['contentBase64'] ?? $ex['dataUrl'] ?? $ex['content'] ?? '');
            $exName = (string)($ex['filename'] ?? $ex['name'] ?? 'attachment');
            if (!$exB64) continue;
            $cleanEx = preg_replace('/^data:[^;]+;base64,/', '', $exB64);
            $attachments[] = [
                'filename' => $exName,
                'content' => $cleanEx,
                'contentType' => (string)($ex['contentType'] ?? $ex['mimeType'] ?? 'application/octet-stream'),
                'isBase64' => true,
            ];
        }
    }

    if (strpos($html, 'cid:seasontravels_logo') !== false) {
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
    }

    $res = sendEmailWithAttachment([
        'to' => $to,
        'cc' => $cc,
        'bcc' => $bcc,
        'subject' => $subject,
        'html' => $html,
        'text' => $bodyText ?: strip_tags($html),
        'company' => $company ?? [],
        'attachments' => $attachments,
    ]);

    if (!$res['success']) {
        jsonError($res['error'] ?? 'Failed to send email', 500);
    }
    jsonSuccess(['sent' => true, 'recipient' => $to]);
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
    // Keep https:// URLs directly (no attachment chip in Gmail); only convert data:image/... base64 URIs to inline CID
    $cidIdx = 0;
    $html = preg_replace_callback('/src=["\']([^"\']+)["\']/i', function ($m) use (&$attachments, &$cidIdx) {
        $src = $m[1];
        if (preg_match('/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i', $src, $dm)) {
            $cidIdx++;
            $cid = 'nl_img_' . $cidIdx;
            $ext = explode('/', $dm[1])[1] ?? 'png';
            $attachments[] = [
                'cid' => $cid,
                'filename' => "image_{$cidIdx}.{$ext}",
                'content' => $dm[2],
                'contentType' => $dm[1],
                'isBase64' => true,
            ];
            return 'src="cid:' . $cid . '"';
        }
        return $m[0];
    }, $html);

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
