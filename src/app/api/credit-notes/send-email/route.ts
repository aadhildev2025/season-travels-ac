import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { CreditNote, Company, Customer } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { sendEmail } from '@/lib/email';
import { generateCreditNotePDF } from '@/lib/pdf-generator';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { creditNoteId, email: overrideEmail } = await req.json();
    if (!creditNoteId) return jsonError('creditNoteId is required', 400);

    await connectToDatabase();
    const cn = await CreditNote.findById(creditNoteId).lean();
    if (!cn) return jsonError('Credit note not found', 404);

    if (!hasCompanyAccess(auth, (cn as any).companyId)) {
      return jsonError('Forbidden', 403);
    }

    const [company, customer] = await Promise.all([
      Company.findById((cn as any).companyId).lean(),
      Customer.findOne({
        $or: [
          { customerId: (cn as any).customerId },
          ...(mongoose.Types.ObjectId.isValid((cn as any).customerId) ? [{ _id: (cn as any).customerId }] : []),
        ],
      }).lean(),
    ]);

    const recipient = (overrideEmail && overrideEmail.includes('@') ? overrideEmail : (customer as any)?.email || '').trim();
    if (!recipient) {
      return jsonError('Customer has no email address. Please enter an email address.', 400);
    }

    const doc = await generateCreditNotePDF(cn, company, customer, { download: false });
    const pdfBuffer = Buffer.from(doc.output('arraybuffer'));

    const cur = (cn as any).currency || (company as any)?.defaultCurrency || 'SEK';
    const sendRes = await sendEmail({
      to: recipient,
      subject: `Credit Note ${(cn as any).creditNoteNumber} - ${(company as any)?.name || 'Season Travels'}`,
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #4f46e5;">Credit Note ${(cn as any).creditNoteNumber}</h2>
          <p>Dear ${(customer as any)?.displayName || (customer as any)?.fullName || 'Customer'},</p>
          <p>Please find attached your Credit Note <strong>${(cn as any).creditNoteNumber}</strong> dated ${(cn as any).issueDate}.</p>
          <p><strong>Credit Amount:</strong> ${cur} ${Number((cn as any).amount || 0).toLocaleString()}</p>
          <p><strong>Reason:</strong> ${(cn as any).reason || '-'}</p>
          <p style="margin-top: 20px;">Best regards,<br/><strong>${(company as any)?.name || 'Season Travels'}</strong></p>
        </div>
      `,
      attachments: [
        {
          filename: `${(cn as any).creditNoteNumber || 'CreditNote'}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    if (!sendRes.success) {
      return jsonError(sendRes.error || 'Failed to send email', 500);
    }

    return jsonSuccess({ message: `Credit Note sent to ${recipient}`, recipient });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
