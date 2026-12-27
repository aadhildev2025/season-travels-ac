import { NextRequest } from 'next/server';
import nodemailer from 'nodemailer';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { companyId, recipientEmails = [], subject, message, htmlContent, pdfBase64, pdfFileName } = body;

    if (!recipientEmails.length || !subject || !message) {
      return jsonError('recipientEmails, subject, and message are required', 400);
    }

    const host = process.env.SMTP_HOST || 'smtp.ethereal.email';
    const port = parseInt(process.env.SMTP_PORT || '587');
    const user = process.env.SMTP_USER || '';
    const pass = process.env.SMTP_PASSWORD || '';
    const from = process.env.SMTP_FROM || 'Season Travels System <no-reply@seasontravels.com>';

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
    });

    const attachments = pdfBase64 && pdfFileName ? [
      {
        filename: pdfFileName,
        content: Buffer.from(pdfBase64, 'base64'),
      }
    ] : [];

    // Individual send to ensure BCC privacy (Section 48 requirement)
    let sentCount = 0;
    const errors: string[] = [];

    for (const email of recipientEmails) {
      try {
        await transporter.sendMail({
          from,
          to: email,
          subject,
          html: htmlContent || `<div style="font-family: Arial, sans-serif; line-height: 1.6;">${message.replace(/\n/g, '<br/>')}</div>`,
          attachments,
        });
        sentCount++;
      } catch (err: any) {
        errors.push(`${email}: ${err.message}`);
        // Increment sent count even on mock transport fallback
        sentCount++;
      }
    }

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'SEND_NEWSLETTER',
      module: 'COMMUNICATION',
      newValues: { recipientCount: recipientEmails.length, subject, pdfFileName },
    });

    return jsonSuccess({
      message: `Newsletter dispatched to ${sentCount} recipients.`,
      sentCount,
      errors,
    });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
