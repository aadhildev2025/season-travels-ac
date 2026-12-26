import { NextRequest } from 'next/server';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { sendEmail, getLogoCidAttachment } from '@/lib/email';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { companyId, toEmail, subject, htmlContent, attachmentName, attachmentBase64, includeFooterLogo } = body;

    if (!toEmail || !subject || !htmlContent) {
      return jsonError('toEmail, subject, and htmlContent are required.', 400);
    }

    const attachments: any[] = [];
    if (attachmentName && attachmentBase64) {
      attachments.push({
        filename: attachmentName,
        content: Buffer.from(
          String(attachmentBase64).replace(/^data:[^;]+;base64,/, ''),
          'base64'
        ),
        contentType: 'application/pdf',
      });
    }
    if (includeFooterLogo || String(htmlContent).includes('cid:seasontravels_logo')) {
      attachments.push(getLogoCidAttachment());
    }

    const sendRes = await sendEmail({
      to: String(toEmail).trim(),
      subject: String(subject).trim(),
      html: String(htmlContent),
      attachments: attachments.length > 0 ? attachments : undefined,
    });

    if (!sendRes.success) {
      return jsonError(sendRes.error || 'Failed to send email', 500);
    }

    try {
      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId,
        action: 'SEND_EMAIL',
        module: 'COMMUNICATION',
        newValues: { toEmail, subject, attachmentName },
      });
    } catch {
      // ignore audit failure
    }

    return jsonSuccess({ message: 'Email sent successfully!' });
  } catch (error: any) {
    return jsonError(error.message || 'Failed to send email', 500);
  }
}
