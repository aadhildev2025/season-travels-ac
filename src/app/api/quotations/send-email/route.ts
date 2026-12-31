import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { Quotation, Company, Customer } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import {
  sendEmail,
  buildPassengerEmailHTML,
  getLogoCidAttachment,
  parseExtraEmailAttachments,
} from '@/lib/email';
import { generateQuotationPDF } from '@/lib/pdf-generator';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const {
      quotationId,
      email: overrideEmail,
      cc,
      bcc,
      subject: customSubject,
      bodyText,
      pdfBase64,
      pdfFilename,
      extraAttachments,
      includeDocumentPdf = true,
    } = body;

    if (!quotationId) {
      return jsonError('quotationId parameter is required', 400);
    }

    await connectToDatabase();

    const hasClientPdf = !includeDocumentPdf || Boolean(pdfBase64 && typeof pdfBase64 === 'string');

    const quotation: any = hasClientPdf
      ? await Quotation.findById(quotationId)
          .select('quotationNumber companyId customerId customerName customerEmail customerMobile bookingReference totalAmount currency status')
          .lean()
      : await Quotation.findById(quotationId).lean();
    if (!quotation) {
      return jsonError('Quotation not found', 404);
    }

    if (!hasCompanyAccess(auth, quotation.companyId)) {
      return jsonError('Forbidden: No access to this company', 403);
    }

    const [company, customer] = await Promise.all([
      hasClientPdf
        ? Company.findById(quotation.companyId).select('name email country').lean()
        : Company.findById(quotation.companyId).lean(),
      Customer.findOne({
        $or: [
          { customerId: quotation.customerId },
          ...(mongoose.Types.ObjectId.isValid(quotation.customerId) ? [{ _id: quotation.customerId }] : []),
        ],
      })
        .select('customerId displayName fullName email mobile companyName address')
        .lean(),
    ]);

    const recipientEmail =
      overrideEmail && overrideEmail.includes('@')
        ? overrideEmail.trim()
        : (quotation.customerEmail || customer?.email || '').trim();

    if (!recipientEmail || !recipientEmail.includes('@')) {
      return jsonError('Valid customer email address is required', 400);
    }

    const custForPdf = {
      displayName: customer?.displayName || customer?.fullName || quotation.customerName || quotation.customerId,
      fullName: customer?.fullName || customer?.displayName || quotation.customerName || quotation.customerId,
      email: recipientEmail,
      mobile: customer?.mobile || quotation.customerMobile || '',
      companyName: customer?.companyName || '',
      address: customer?.address || '',
    };

    const attachments: any[] = [];
    if (includeDocumentPdf) {
      if (pdfBase64 && typeof pdfBase64 === 'string') {
        const b64Idx = pdfBase64.indexOf('base64,');
        const cleanB64 = b64Idx >= 0 ? pdfBase64.slice(b64Idx + 7) : pdfBase64.replace(/^data:.*?;base64,/, '');
        attachments.push({
          filename: pdfFilename || `${quotation.quotationNumber || 'Quote'}.pdf`,
          content: Buffer.from(cleanB64, 'base64'),
          contentType: 'application/pdf',
        });
      } else {
        try {
          const doc = await generateQuotationPDF(quotation, company, custForPdf);
          if (doc) {
            const arrayBuffer = doc.output('arraybuffer');
            attachments.push({
              filename: `${quotation.quotationNumber || 'Quotation'}.pdf`,
              content: Buffer.from(arrayBuffer),
              contentType: 'application/pdf',
            });
          }
        } catch (pdfErr: any) {
          console.error(`[EMAIL] Failed to generate PDF for quotation ${quotation.quotationNumber}:`, pdfErr?.message);
        }
      }
    }

    attachments.push(...parseExtraEmailAttachments(extraAttachments));

    const companyName = company?.name || 'Season Travels';
    const currency = quotation.currency || company?.defaultCurrency || 'SEK';
    const totalFormatted = Number(quotation.totalAmount || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    const html = bodyText
      ? buildPassengerEmailHTML(bodyText)
      : `
      <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #0284c7; margin: 0 0 12px;">Flight Quote ${quotation.quotationNumber}</h2>
        <p style="font-size: 14px; line-height: 1.6;">Dear ${custForPdf.displayName},</p>
        <p style="font-size: 14px; line-height: 1.6;">
          Please find attached your quote <strong>${quotation.quotationNumber}</strong> from <strong>${companyName}</strong>.
        </p>
        <div style="background: #f8fafc; padding: 14px; border-radius: 8px; margin: 16px 0; font-size: 13px;">
          <div><strong>Quote #:</strong> ${quotation.quotationNumber}</div>
          <div><strong>Date:</strong> ${quotation.quotationDate || '-'}</div>
          ${quotation.validUntil ? `<div><strong>Valid Until:</strong> ${quotation.validUntil}</div>` : ''}
          <div><strong>Total Amount:</strong> ${currency} ${totalFormatted}</div>
        </div>
        <p style="font-size: 13px; color: #64748b;">Thank you for choosing ${companyName}.</p>
        <div style="margin-top: 20px;">
          <img src="cid:seasontravels_logo" alt="SEASON TRAVELS" style="height: 32px; width: auto; display: block;" />
        </div>
      </div>
    `;

    attachments.push(getLogoCidAttachment());

    const sendRes = await sendEmail({
      to: recipientEmail,
      cc: cc ? String(cc).trim() : undefined,
      bcc: bcc ? String(bcc).trim() : undefined,
      subject: (customSubject && String(customSubject).trim()) || `Quotation ${quotation.quotationNumber} - ${companyName}`,
      html,
      attachments,
    });

    if (!sendRes.success) {
      return jsonError(sendRes.error || 'Failed to send quotation email', 500);
    }

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: quotation.companyId,
      action: 'EMAIL_QUOTATION',
      module: 'QUOTATIONS',
      recordId: quotation._id.toString(),
      newValues: { recipientEmail },
    });

    return jsonSuccess({ message: `Quotation sent to ${recipientEmail}` });
  } catch (error: any) {
    return jsonError(error.message || 'Failed to send quotation email', 500);
  }
}
