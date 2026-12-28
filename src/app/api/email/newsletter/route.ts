import { NextRequest } from 'next/server';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { sendEmail } from '@/lib/email';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { companyId, recipientEmails = [], subject, message, htmlContent, pdfBase64, pdfFileName } = body;

    if (!recipientEmails.length || !subject || (!message && !htmlContent)) {
      return jsonError('recipientEmails, subject, and message are required', 400);
    }

    const attachments =
      pdfBase64 && pdfFileName
        ? [
            {
              filename: pdfFileName,
              content: Buffer.from(pdfBase64, 'base64'),
              contentType: 'application/pdf',
            },
          ]
        : [];

    const html =
      htmlContent ||
      `<div style="font-family: Arial, sans-serif; line-height: 1.6;">${String(message || '').replace(/\n/g, '<br/>')}</div>`;

    let sentCount = 0;
    const errors: string[] = [];

    for (const rawEmail of recipientEmails) {
      const email = String(rawEmail || '').trim();
      if (!email || !email.includes('@') || email === 'customer@season.local') continue;
      const result = await sendEmail({
        to: email,
        subject,
        html,
        attachments,
      });
      if (result.success) {
        sentCount++;
      } else {
        errors.push(`${email}: ${result.error || 'Failed'}`);
      }
    }

    if (sentCount === 0 && errors.length > 0) {
      return jsonError(errors[0], 500);
    }

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'SEND_NEWSLETTER',
      module: 'COMMUNICATION',
      newValues: { recipientCount: sentCount, subject, pdfFileName },
    });

    return jsonSuccess({
      message: `Mail sent to ${sentCount} customer(s).`,
      sentCount,
      errors,
    });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
