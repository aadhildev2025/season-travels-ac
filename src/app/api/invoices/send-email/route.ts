import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { Invoice, Company, Customer, Quotation, Payment } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import {
  sendEmail,
  buildInvoicePaidEmailHTML,
  buildInvoiceIssuedEmailHTML,
  buildPassengerEmailHTML,
  getLogoCidAttachment,
  parseExtraEmailAttachments,
  sendPaidInvoiceEmail,
} from '@/lib/email';
import { generateInvoicePDF } from '@/lib/pdf-generator';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const {
      invoiceId,
      email: overrideEmail,
      cc,
      bcc,
      subject: customSubject,
      bodyText,
      bodyHtml,
      pdfBase64,
      pdfFilename,
      extraAttachments,
      includeDocumentPdf = true,
    } = body;

    if (!invoiceId) {
      return jsonError('invoiceId parameter is required', 400);
    }

    await connectToDatabase();

    const hasClientPdf = !includeDocumentPdf || Boolean(pdfBase64 && typeof pdfBase64 === 'string');

    const invoice: any = hasClientPdf
      ? await Invoice.findById(invoiceId)
          .select('invoiceNumber companyId customerId customerName customerEmail customerMobile bookingReference totalAmount paidAmount currency paymentStatus quotationId')
          .lean()
      : await Invoice.findById(invoiceId).lean();
    if (!invoice) {
      return jsonError('Invoice not found', 404);
    }

    if (!hasCompanyAccess(auth, invoice.companyId)) {
      return jsonError('Forbidden: No access to this company', 403);
    }

    const [company, customer, quotation, payments] = await Promise.all([
      hasClientPdf
        ? Company.findById(invoice.companyId).select('name email country').lean()
        : Company.findById(invoice.companyId).lean(),
      Customer.findOne({
        $or: [
          { customerId: invoice.customerId },
          ...(mongoose.Types.ObjectId.isValid(invoice.customerId) ? [{ _id: invoice.customerId }] : []),
        ],
      })
        .select('customerId displayName fullName email mobile companyName address')
        .lean(),
      !hasClientPdf && invoice.quotationId ? Quotation.findById(invoice.quotationId).lean() : null,
      !hasClientPdf ? Payment.find({ invoiceId: invoice._id.toString() }).lean() : Promise.resolve([]),
    ]);

    const recipientEmail =
      (overrideEmail && overrideEmail.includes('@') ? overrideEmail.trim() : '') ||
      (customer?.email || invoice.customerEmail || '').trim();

    if (overrideEmail !== undefined || bodyText !== undefined || bodyHtml !== undefined || cc !== undefined || bcc !== undefined) {
      if (!recipientEmail || !recipientEmail.includes('@')) {
        return jsonError('Valid recipient email address is required', 400);
      }

      const custForPdf = {
        displayName: customer?.displayName || customer?.fullName || invoice.customerName || quotation?.customerName || invoice.customerId,
        fullName: customer?.fullName || customer?.displayName || invoice.customerName || quotation?.customerName || invoice.customerId,
        email: recipientEmail,
        mobile: customer?.mobile || invoice.customerMobile || quotation?.customerMobile || '',
        companyName: customer?.companyName || '',
        address: customer?.address || '',
      };

      const attachments: any[] = [];
      if (includeDocumentPdf) {
        if (pdfBase64 && typeof pdfBase64 === 'string') {
          const b64Idx = pdfBase64.indexOf('base64,');
          const cleanB64 = b64Idx >= 0 ? pdfBase64.slice(b64Idx + 7) : pdfBase64.replace(/^data:.*?;base64,/, '');
          attachments.push({
            filename: pdfFilename || `${invoice.invoiceNumber || 'Invoice'}.pdf`,
            content: Buffer.from(cleanB64, 'base64'),
            contentType: 'application/pdf',
          });
        } else {
          try {
            const doc = await generateInvoicePDF(invoice, company, custForPdf, quotation, payments);
            if (doc) {
              const arrayBuffer = doc.output('arraybuffer');
              attachments.push({
                filename: `${invoice.invoiceNumber || 'Invoice'}.pdf`,
                content: Buffer.from(arrayBuffer),
                contentType: 'application/pdf',
              });
            }
          } catch (pdfErr: any) {
            console.error(`[EMAIL] Failed to generate PDF for invoice ${invoice.invoiceNumber}:`, pdfErr?.message);
          }
        }
      }

      attachments.push(...parseExtraEmailAttachments(extraAttachments));

      const isPaid = invoice.paymentStatus === 'PAID' || Number(invoice.outstandingAmount) <= 0;
      const html = bodyHtml
        ? `<div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a; max-width: 720px; margin: 0 auto; padding: 20px; background: #ffffff;">
            <div>${bodyHtml}</div>
            <div style="margin-top: 20px;">
              <img src="cid:seasontravels_logo" alt="SEASON TRAVELS" style="height: 32px; width: auto; display: block;" />
            </div>
          </div>`
        : bodyText
        ? buildPassengerEmailHTML(bodyText)
        : isPaid
        ? buildInvoicePaidEmailHTML(invoice, company, custForPdf)
        : buildInvoiceIssuedEmailHTML(invoice, company, custForPdf);

      if (bodyText || bodyHtml) {
        attachments.push(getLogoCidAttachment());
      }

      const subject =
        (customSubject && String(customSubject).trim()) ||
        (isPaid
          ? `Paid Invoice & Receipt: ${invoice.invoiceNumber} - Season Travels`
          : `Invoice ${invoice.invoiceNumber} - Season Travels`);

      const sendRes = await sendEmail({
        to: recipientEmail,
        cc: cc ? String(cc).trim() : undefined,
        bcc: bcc ? String(bcc).trim() : undefined,
        subject,
        html,
        attachments,
      });

      if (!sendRes.success) {
        return jsonError(sendRes.error || 'Failed to send email', 500);
      }

      void recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: invoice.companyId,
        action: 'EMAIL_INVOICE_PDF',
        module: 'INVOICING',
        recordId: invoice._id.toString(),
        newValues: { invoiceNumber: invoice.invoiceNumber, sentTo: recipientEmail, cc },
      });

      return jsonSuccess({ message: `Invoice PDF sent to ${recipientEmail}`, recipient: recipientEmail });
    }

    // Default: use sendPaidInvoiceEmail
    const result = await sendPaidInvoiceEmail(invoiceId);
    if (!result.success) {
      return jsonError(result.error || 'Failed to send email', 400);
    }

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: invoice.companyId,
      action: 'EMAIL_INVOICE_PDF',
      module: 'INVOICING',
      recordId: invoice._id.toString(),
      newValues: { invoiceNumber: invoice.invoiceNumber, sentTo: result.recipient },
    });

    return jsonSuccess({ message: `Invoice PDF sent to ${result.recipient}`, recipient: result.recipient });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
