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

    const attachments: Array<{
      filename?: string | false;
      content: Buffer | string;
      contentType?: string;
      contentDisposition?: 'inline' | 'attachment';
      cid?: string;
    }> = [];

    let html =
      htmlContent ||
      `<div style="font-family: Arial, sans-serif; line-height: 1.6;">${String(message || '').replace(/\n/g, '<br/>')}</div>`;

    let cidIdx = 0;
    html = html.replace(
      /<img\b([^>]*?)src=["'](data:(image\/[a-zA-Z0-9.+-]+);base64,([^"']+))["']([^>]*)>/gi,
      (_m: string, before: string, _full: string, mime: string, b64: string, after: string) => {
        cidIdx++;
        const cid = `nl_img_${cidIdx}`;
        const ext = mime.split('/')[1] || 'png';
        const attrs = `${before} ${after}`;
        const nameMatch = attrs.match(/data-filename=["']([^"']+)["']/i);
        const filename = nameMatch ? nameMatch[1] : `image_${cidIdx}.${ext}`;
        attachments.push({
          cid,
          filename,
          content: Buffer.from(b64, 'base64'),
          contentType: mime,
          contentDisposition: 'inline',
        });
        return `<img${before}src="cid:${cid}"${after}>`;
      }
    );

    if (pdfBase64 && pdfFileName) {
      attachments.push({
        filename: pdfFileName,
        content: Buffer.from(pdfBase64, 'base64'),
        contentType: 'application/pdf',
      });
    }

    const validEmails = recipientEmails
      .map((raw: any) => String(raw || '').trim())
      .filter((email: string) => Boolean(email && email.includes('@') && email !== 'customer@season.local'));

    let sentCount = 0;
    const errors: string[] = [];

    const results = await Promise.allSettled(
      validEmails.map((email: string) =>
        sendEmail({
          to: email,
          subject,
          html,
          attachments,
        }).then((result) => ({ email, result }))
      )
    );

    for (const r of results) {
      if (r.status === 'fulfilled') {
        if (r.value.result.success) {
          sentCount++;
        } else {
          errors.push(`${r.value.email}: ${r.value.result.error || 'Failed'}`);
        }
      } else {
        errors.push(r.reason?.message || 'Failed');
      }
    }

    if (sentCount === 0 && errors.length > 0) {
      return jsonError(errors[0], 500);
    }

    void recordAuditLog({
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
