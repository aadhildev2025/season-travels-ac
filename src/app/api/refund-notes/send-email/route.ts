import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { RefundNote, Company, Customer } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { sendEmail } from '@/lib/email';
import { generateRefundNotePDF } from '@/lib/pdf-generator';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { refundNoteId, email: overrideEmail } = await req.json();
    if (!refundNoteId) return jsonError('refundNoteId is required', 400);

    await connectToDatabase();
    const rn = await RefundNote.findById(refundNoteId).lean();
    if (!rn) return jsonError('Refund note not found', 404);

    if (!hasCompanyAccess(auth, (rn as any).companyId)) {
      return jsonError('Forbidden', 403);
    }

    const [company, customer] = await Promise.all([
      Company.findById((rn as any).companyId).lean(),
      Customer.findOne({
        $or: [
          { customerId: (rn as any).customerId },
          ...(mongoose.Types.ObjectId.isValid((rn as any).customerId) ? [{ _id: (rn as any).customerId }] : []),
        ],
      }).lean(),
    ]);

    const recipient = (overrideEmail && overrideEmail.includes('@') ? overrideEmail : (customer as any)?.email || '').trim();
    if (!recipient) {
      return jsonError('Customer has no email address. Please enter an email address.', 400);
    }

    const doc = await generateRefundNotePDF(rn, company, customer, { download: false });
    const pdfBuffer = Buffer.from(doc.output('arraybuffer'));

    const cur = (rn as any).currency || (company as any)?.defaultCurrency || 'SEK';
    const sendRes = await sendEmail({
      to: recipient,
      subject: `Refund Note ${(rn as any).refundNumber} - ${(company as any)?.name || 'Season Travels'}`,
      html: `
        <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #b45309;">Refund Note ${(rn as any).refundNumber}</h2>
          <p>Dear ${(customer as any)?.displayName || (customer as any)?.fullName || 'Customer'},</p>
          <p>Please find attached your Refund Note <strong>${(rn as any).refundNumber}</strong> dated ${(rn as any).refundDate}.</p>
          <p><strong>Net Refund Amount:</strong> ${cur} ${Number((rn as any).netRefundAmount || 0).toLocaleString()}</p>
          <p><strong>Reason:</strong> ${(rn as any).refundReason || '-'}</p>
          <p style="margin-top: 20px;">Best regards,<br/><strong>${(company as any)?.name || 'Season Travels'}</strong></p>
        </div>
      `,
      attachments: [
        {
          filename: `${(rn as any).refundNumber || 'RefundNote'}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    if (!sendRes.success) {
      return jsonError(sendRes.error || 'Failed to send email', 500);
    }

    return jsonSuccess({ message: `Refund Note sent to ${recipient}`, recipient });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
