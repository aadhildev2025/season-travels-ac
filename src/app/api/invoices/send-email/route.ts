import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { Invoice, Company, Customer, Quotation, Payment } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { sendEmail, buildInvoicePaidEmailHTML, buildInvoiceIssuedEmailHTML, sendPaidInvoiceEmail } from '@/lib/email';
import { generateInvoicePDF } from '@/lib/pdf-generator';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { invoiceId, email: overrideEmail } = body;

    if (!invoiceId) {
      return jsonError('invoiceId parameter is required', 400);
    }

    await connectToDatabase();

    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) {
      return jsonError('Invoice not found', 404);
    }

    if (!hasCompanyAccess(auth, invoice.companyId)) {
      return jsonError('Forbidden: No access to this company', 403);
    }

    // If an override email is provided, send to that email
    if (overrideEmail && overrideEmail.includes('@')) {
      const [company, customer, quotation, payments] = await Promise.all([
        Company.findById(invoice.companyId).lean(),
        Customer.findOne({
          $or: [
            { customerId: invoice.customerId },
            ...(mongoose.Types.ObjectId.isValid(invoice.customerId) ? [{ _id: invoice.customerId }] : []),
          ],
        }).lean(),
        invoice.quotationId ? Quotation.findById(invoice.quotationId).lean() : null,
        Payment.find({ invoiceId: invoice._id.toString() }).lean(),
      ]);

      const custForPdf = {
        displayName: customer?.displayName || customer?.fullName || invoice.customerName || quotation?.customerName || invoice.customerId,
        fullName: customer?.fullName || customer?.displayName || invoice.customerName || quotation?.customerName || invoice.customerId,
        email: overrideEmail,
        mobile: customer?.mobile || invoice.customerMobile || quotation?.customerMobile || '',
        companyName: customer?.companyName || '',
        address: customer?.address || '',
      };

      let pdfBuffer: Buffer | null = null;
      try {
        const doc = await generateInvoicePDF(invoice, company, custForPdf, quotation, payments);
        if (doc) {
          const arrayBuffer = doc.output('arraybuffer');
          pdfBuffer = Buffer.from(arrayBuffer);
        }
      } catch (pdfErr: any) {
        console.error(`[EMAIL] Failed to generate PDF for invoice ${invoice.invoiceNumber}:`, pdfErr?.message);
      }

      const isPaid = invoice.paymentStatus === 'PAID' || Number(invoice.outstandingAmount) <= 0;
      const html = isPaid
        ? buildInvoicePaidEmailHTML(invoice, company, custForPdf)
        : buildInvoiceIssuedEmailHTML(invoice, company, custForPdf);
      const subject = isPaid
        ? `Paid Invoice & Receipt: ${invoice.invoiceNumber} - Season Travels`
        : `Invoice ${invoice.invoiceNumber} - Season Travels`;

      const attachments = pdfBuffer
        ? [
            {
              filename: `${invoice.invoiceNumber || 'Invoice'}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ]
        : [];

      const sendRes = await sendEmail({
        to: overrideEmail,
        subject,
        html,
        attachments,
      });

      if (!sendRes.success) {
        return jsonError(sendRes.error || 'Failed to send email', 500);
      }

      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: invoice.companyId,
        action: 'EMAIL_INVOICE_PDF',
        module: 'INVOICING',
        recordId: invoice._id.toString(),
        newValues: { invoiceNumber: invoice.invoiceNumber, sentTo: overrideEmail },
      });

      return jsonSuccess({ message: `Invoice PDF sent to ${overrideEmail}`, recipient: overrideEmail });
    }

    // Default: use sendPaidInvoiceEmail
    const result = await sendPaidInvoiceEmail(invoiceId);
    if (!result.success) {
      return jsonError(result.error || 'Failed to send email', 400);
    }

    await recordAuditLog({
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
