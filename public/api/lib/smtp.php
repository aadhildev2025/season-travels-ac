<?php

function sendEmailWithAttachment(array $opts): array {
    $to = trim((string)($opts['to'] ?? ''));
    $cc = trim((string)($opts['cc'] ?? ''));
    $bcc = trim((string)($opts['bcc'] ?? ''));
    $subject = (string)($opts['subject'] ?? 'Season Travels');
    $html = (string)($opts['html'] ?? '');
    $text = (string)($opts['text'] ?? strip_tags($html));
    $fromName = (string)($opts['fromName'] ?? 'Season Travels');
    $fromEmail = (string)($opts['fromEmail'] ?? 'eu@seasontravels.com');
    $attachments = is_array($opts['attachments'] ?? null) ? $opts['attachments'] : [];
    $company = is_array($opts['company'] ?? null) ? $opts['company'] : [];

    if (!$to) {
        return ['success' => false, 'error' => 'Recipient email is required'];
    }

    $smtp = $company['emailSettings'] ?? [];
    $smtpHost = trim((string)($smtp['smtpHost'] ?? ''));
    $smtpPort = (int)($smtp['smtpPort'] ?? 587);
    $smtpUser = trim((string)($smtp['smtpUser'] ?? ''));
    $smtpPass = (string)($smtp['smtpPass'] ?? '');
    if (!empty($smtp['fromEmail'])) $fromEmail = (string)$smtp['fromEmail'];
    if (!empty($smtp['fromName'])) $fromName = (string)$smtp['fromName'];

    // Build MIME message
    $mixedBoundary = '==Mix_' . bin2hex(random_bytes(8));
    $relBoundary = '==Rel_' . bin2hex(random_bytes(8));
    $altBoundary = '==Alt_' . bin2hex(random_bytes(8));

    $cidAttachments = array_values(array_filter($attachments, fn($a) => !empty($a['cid']) && !empty($a['content'])));
    $fileAttachments = array_values(array_filter($attachments, fn($a) => empty($a['cid']) && !empty($a['content'])));

    $headers = [
        'MIME-Version: 1.0',
        'From: =?UTF-8?B?' . base64_encode($fromName) . '?= <' . $fromEmail . '>',
        'Reply-To: ' . $fromEmail,
    ];
    if ($cc) $headers[] = 'Cc: ' . $cc;
    if ($bcc) $headers[] = 'Bcc: ' . $bcc;

    $altPart = function () use ($text, $html, $altBoundary): string {
        $out = "--{$altBoundary}\r\n";
        $out .= "Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n";
        $out .= chunk_split(base64_encode($text)) . "\r\n";
        $out .= "--{$altBoundary}\r\n";
        $out .= "Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n";
        $out .= chunk_split(base64_encode($html)) . "\r\n";
        $out .= "--{$altBoundary}--\r\n";
        return $out;
    };

    if (empty($cidAttachments) && empty($fileAttachments)) {
        $headers[] = 'Content-Type: multipart/alternative; boundary="' . $altBoundary . '"';
        $body = $altPart();
    } elseif (!empty($cidAttachments) && empty($fileAttachments)) {
        $headers[] = 'Content-Type: multipart/related; boundary="' . $relBoundary . '"';
        $body = "--{$relBoundary}\r\n";
        $body .= "Content-Type: multipart/alternative; boundary=\"{$altBoundary}\"\r\n\r\n";
        $body .= $altPart();
        foreach ($cidAttachments as $att) {
            $rawBytes = !empty($att['isBase64']) ? base64_decode($att['content']) : $att['content'];
            $mime = $att['contentType'] ?? 'image/png';
            $body .= "--{$relBoundary}\r\n";
            $body .= "Content-Type: {$mime}\r\n";
            $body .= "Content-Transfer-Encoding: base64\r\n";
            $body .= "Content-ID: <{$att['cid']}>\r\n";
            $body .= "X-Attachment-Id: {$att['cid']}\r\n";
            $body .= "Content-Disposition: inline\r\n\r\n";
            $body .= chunk_split(base64_encode($rawBytes)) . "\r\n";
        }
        $body .= "--{$relBoundary}--\r\n";
    } else {
        $headers[] = 'Content-Type: multipart/mixed; boundary="' . $mixedBoundary . '"';
        $body = "--{$mixedBoundary}\r\n";
        if (!empty($cidAttachments)) {
            $body .= "Content-Type: multipart/related; boundary=\"{$relBoundary}\"\r\n\r\n";
            $body .= "--{$relBoundary}\r\n";
            $body .= "Content-Type: multipart/alternative; boundary=\"{$altBoundary}\"\r\n\r\n";
            $body .= $altPart();
            foreach ($cidAttachments as $att) {
                $rawBytes = !empty($att['isBase64']) ? base64_decode($att['content']) : $att['content'];
                $mime = $att['contentType'] ?? 'image/png';
                $fname = $att['filename'] ?? 'inline.png';
                $body .= "--{$relBoundary}\r\n";
                $body .= "Content-Type: {$mime}; name=\"{$fname}\"\r\n";
                $body .= "Content-Transfer-Encoding: base64\r\n";
                $body .= "Content-ID: <{$att['cid']}>\r\n";
                $body .= "Content-Disposition: inline; filename=\"{$fname}\"\r\n\r\n";
                $body .= chunk_split(base64_encode($rawBytes)) . "\r\n";
            }
            $body .= "--{$relBoundary}--\r\n";
        } else {
            $body .= "Content-Type: multipart/alternative; boundary=\"{$altBoundary}\"\r\n\r\n";
            $body .= $altPart();
        }
        foreach ($fileAttachments as $att) {
            $rawBytes = !empty($att['isBase64']) ? base64_decode($att['content']) : $att['content'];
            $mime = $att['contentType'] ?? 'application/pdf';
            $fname = $att['filename'] ?? 'document.pdf';
            $body .= "--{$mixedBoundary}\r\n";
            $body .= "Content-Type: {$mime}; name=\"{$fname}\"\r\n";
            $body .= "Content-Transfer-Encoding: base64\r\n";
            $body .= "Content-Disposition: attachment; filename=\"{$fname}\"\r\n\r\n";
            $body .= chunk_split(base64_encode($rawBytes)) . "\r\n";
        }
        $body .= "--{$mixedBoundary}--\r\n";
    }

    // If SMTP credentials exist, use direct SMTP socket
    if ($smtpHost && $smtpUser && $smtpPass) {
        $res = smtpSendSocket($smtpHost, $smtpPort, $smtpUser, $smtpPass, $fromEmail, $to, $subject, $headers, $body);
        if ($res['success']) return $res;
    }

    // Fallback to One.com native PHP mail() with envelope sender (-f)
    $encodedSubj = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    $ok = @mail($to, $encodedSubj, $body, implode("\r\n", $headers), "-f{$fromEmail}");
    if ($ok) {
        return ['success' => true];
    }
    return ['success' => false, 'error' => 'Failed to send email via PHP mail/SMTP.'];
}

function smtpRead($sock): string {
    $data = '';
    while ($line = fgets($sock, 515)) {
        $data .= $line;
        if (substr($line, 3, 1) === ' ') break;
    }
    return $data;
}

function smtpCmd($sock, string $cmd, array $expectCodes = [250, 220, 235, 334, 354]): bool {
    fwrite($sock, $cmd . "\r\n");
    $resp = smtpRead($sock);
    $code = (int)substr($resp, 0, 3);
    return in_array($code, $expectCodes, true);
}

function smtpSendSocket(
    string $host,
    int $port,
    string $user,
    string $pass,
    string $from,
    string $to,
    string $subject,
    array $headers,
    string $body
): array {
    $remote = ($port === 465 ? 'ssl://' : '') . $host . ':' . $port;
    $sock = @stream_socket_client($remote, $errno, $errstr, 12);
    if (!$sock) {
        return ['success' => false, 'error' => "SMTP connect failed: $errstr ($errno)"];
    }
    stream_set_timeout($sock, 12);
    $greet = smtpRead($sock);
    if (substr($greet, 0, 3) !== '220') {
        fclose($sock);
        return ['success' => false, 'error' => 'SMTP greeting failed'];
    }
    $ehloHost = $_SERVER['HTTP_HOST'] ?? 'seasontravels.com';
    smtpCmd($sock, "EHLO {$ehloHost}", [250]);
    if ($port !== 465) {
        if (smtpCmd($sock, 'STARTTLS', [220])) {
            @stream_socket_enable_crypto($sock, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
            smtpCmd($sock, "EHLO {$ehloHost}", [250]);
        }
    }
    if (!smtpCmd($sock, 'AUTH LOGIN', [334])) {
        fclose($sock);
        return ['success' => false, 'error' => 'SMTP AUTH LOGIN failed'];
    }
    if (!smtpCmd($sock, base64_encode($user), [334]) || !smtpCmd($sock, base64_encode($pass), [235])) {
        fclose($sock);
        return ['success' => false, 'error' => 'SMTP authentication failed'];
    }
    smtpCmd($sock, "MAIL FROM:<{$from}>", [250]);
    foreach (explode(',', $to) as $rcpt) {
        $rcpt = trim($rcpt);
        if ($rcpt) smtpCmd($sock, "RCPT TO:<{$rcpt}>", [250, 251]);
    }
    if (!smtpCmd($sock, 'DATA', [354])) {
        fclose($sock);
        return ['success' => false, 'error' => 'SMTP DATA failed'];
    }
    $encodedSubj = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    $msg = "To: {$to}\r\nSubject: {$encodedSubj}\r\n" . implode("\r\n", $headers) . "\r\n\r\n" . $body . "\r\n.";
    if (!smtpCmd($sock, $msg, [250])) {
        fclose($sock);
        return ['success' => false, 'error' => 'SMTP send body failed'];
    }
    fwrite($sock, "QUIT\r\n");
    fclose($sock);
    return ['success' => true];
}

function getLogoBase64FromPublic(): ?string {
    $candidates = [
        __DIR__ . '/../../logo-dark.png',
        __DIR__ . '/../../logo.png',
    ];
    foreach ($candidates as $path) {
        if (file_exists($path)) {
            $bytes = @file_get_contents($path);
            if ($bytes !== false) return base64_encode($bytes);
        }
    }
    return null;
}
