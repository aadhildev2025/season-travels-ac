import nodemailer from 'nodemailer';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { Invoice, Company, Customer, Quotation, Payment } from '@/models';
import { generateInvoicePDF } from '@/lib/pdf-generator';
import { SEASON_TRAVELS_LOGO_BASE64 } from '@/lib/pdf-assets';

const transporter = nodemailer.createTransport({
  pool: true,
  maxConnections: 5,
  maxMessages: 100,
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 20000,
  host: process.env.SMTP_HOST || 'send.one.com',
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false, // STARTTLS on port 587
  auth: {
    user: process.env.SMTP_USER || 'eu@seasontravels.com',
    pass: process.env.SMTP_PASS || '',
  },
  tls: {
    rejectUnauthorized: false,
  },
});

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{
    filename?: string | false;
    content: Buffer | string;
    contentType?: string;
    contentDisposition?: 'inline' | 'attachment';
    cid?: string;
  }>;
  cc?: string;
  bcc?: string;
  replyTo?: string;
}

export async function sendEmail(options: EmailOptions): Promise<{ success: boolean; error?: string }> {
  try {
    const cleanTo = String(options.to || '').replace(/;/g, ',').trim();
    const cleanCc = options.cc ? String(options.cc).replace(/;/g, ',').trim() : undefined;
    const cleanBcc = options.bcc ? String(options.bcc).replace(/;/g, ',').trim() : undefined;

    if (!cleanTo || !cleanTo.includes('@')) {
      return { success: false, error: 'Invalid or missing recipient email address' };
    }

    const info = await transporter.sendMail({
      from: `"Season Travels" <${process.env.SMTP_USER || 'eu@seasontravels.com'}>`,
      to: cleanTo,
      cc: cleanCc || undefined,
      bcc: cleanBcc || undefined,
      replyTo: options.replyTo || process.env.SMTP_USER || 'eu@seasontravels.com',
      subject: options.subject,
      html: options.html,
      attachments: options.attachments,
    });

    console.log(`[EMAIL] Sent to ${cleanTo} — messageId: ${info.messageId}`);
    return { success: true };
  } catch (error: any) {
    console.error(`[EMAIL] Failed to send to ${options.to}:`, error.message);
    return { success: false, error: error.message };
  }
}

export const DEFAULT_PASSENGER_EMAIL_BODY = `Dear Passenger!

Online check-in for all flights opens 24 hours prior to departure.
You will receive a digital boarding pass automatically after check-in to your E-mail.

Baggage Split Rules

40 KG Baggage Split Flexibility: You may split the 40 kg across multiple bags (e.g., two 20 kg bags or 25 kg + 15 kg)

45 KG Baggage Split Flexibility: You may split the 45 kg across multiple bags (e.g 25 kg + 20 kg)

46 KG Baggage Split Flexibility: You may split the 46 kg across multiple bags (e.g 26 kg + 20 kg)

Visa
Just make sure you have obtained an approved Electronic Travel Authorisation (ETA) VISA if you are travelling to a country that requires.

Passport Information

Please ensure that your passport is valid and meets the required validity period for your travel dates to avoid any travel complications.

THANK YOU FOR CONTACTING US.

Ticketing Team
+46 737887845 SWEDEN & DENMARK
+39 0599127871 ITALY

Njalsgade 21F, 2 S 2300
Copenhagen, Denmark
WWW.SEASONTRAVELS.COM`;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildPassengerEmailHTML(bodyText: string): string {
  const lines = String(bodyText || DEFAULT_PASSENGER_EMAIL_BODY).split('\n');
  let inPurpleFooter = false;
  const formattedLines = lines
    .map((raw) => {
      const trimmed = raw.trim();
      if (!trimmed) return '<div style="height: 12px;"></div>';

      if (/^THANK YOU FOR CONTACTING US/i.test(trimmed)) {
        inPurpleFooter = true;
      }

      const escaped = escapeHtml(raw)
        .replace(/(\+46\s?737887845)/g, '<a href="tel:+46737887845" style="color: #4c1d95; text-decoration: underline;">$1</a>')
        .replace(/(\+39\s?0599127871)/g, '<a href="tel:+390599127871" style="color: #4c1d95; text-decoration: underline;">$1</a>')
        .replace(/(www\.seasontravels\.com)/gi, '<a href="https://www.seasontravels.com" style="color: #4c1d95; text-decoration: underline;">$1</a>')
        .replace(/(Njalsgade 21F)/g, '<a href="https://maps.google.com/?q=Njalsgade+21F+Copenhagen" style="color: #4c1d95; text-decoration: underline;">$1</a>');

      if (/^Dear\s+Passenger!?$/i.test(trimmed)) {
        return `<div style="font-weight: 700; font-size: 14px; color: #0f172a; margin-bottom: 4px;"><strong>${escaped}</strong></div>`;
      }
      if (/^(Baggage Split Rules|Visa|Passport Information)$/i.test(trimmed)) {
        return `<div style="font-weight: 700; font-size: 13.5px; color: #0f172a; margin-top: 6px;"><strong>${escaped}</strong></div>`;
      }
      if (/^THANK YOU FOR CONTACTING US/i.test(trimmed)) {
        return `<div style="font-weight: 700; font-size: 13.5px; color: #4c1d95; text-transform: uppercase; margin-top: 10px; margin-bottom: 6px;">${escaped}</div>`;
      }
      if (inPurpleFooter) {
        return `<div style="font-size: 10.5px; font-weight: 700; color: #4c1d95; line-height: 1.45;"><strong>${escaped}</strong></div>`;
      }
      return `<div style="font-size: 12.5px; color: #1e293b; line-height: 1.55;">${escaped}</div>`;
    })
    .join('');

  return `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a; max-width: 720px; margin: 0 auto; padding: 20px; background: #ffffff;">
      ${formattedLines}
      <div style="margin-top: 20px;">
        <img src="cid:seasontravels_logo" alt="SEASON TRAVELS" style="height: 32px; width: auto; display: block;" />
      </div>
    </div>
  `;
}

export function getLogoCidAttachment() {
  const base64 = SEASON_TRAVELS_LOGO_BASE64.replace(/^data:image\/\w+;base64,/, '');
  return {
    filename: 'season-travels-logo.png',
    content: Buffer.from(base64, 'base64'),
    contentType: 'image/png',
    cid: 'seasontravels_logo',
  };
}

export function parseExtraEmailAttachments(
  extraAttachments?: Array<{ filename: string; contentBase64: string; contentType?: string }>
) {
  if (!Array.isArray(extraAttachments)) return [];
  return extraAttachments
    .filter((att) => att?.filename && att?.contentBase64)
    .map((att) => {
      const cleanBase64 = String(att.contentBase64).replace(/^data:[^;]+;base64,/, '');
      return {
        filename: att.filename,
        content: Buffer.from(cleanBase64, 'base64'),
        contentType: att.contentType || 'application/octet-stream',
      };
    });
}

/**
 * Generates a professional HTML email body for a paid invoice.
 */
export function buildInvoicePaidEmailHTML(invoice: any, company: any, customer: any): string {
  const currency = invoice.currency || company?.defaultCurrency || 'SEK';
  const customerName = customer?.displayName || customer?.fullName || invoice.customerName || 'Valued Customer';
  const companyName = company?.name || 'Season Travels';
  const companyEmail = company?.email || process.env.SMTP_USER || 'eu@seasontravels.com';
  const companyPhone = company?.phone || '';

  const formatAmount = (val: number) =>
    Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // Build items table rows
  const itemRows = (invoice.items || [])
    .map((item: any, idx: number) => {
      const name = item.airlineName || item.passengerName || item.route || `Item ${idx + 1}`;
      const qty = item.quantity || 1;
      const rate = item.unitPrice || item.rate || item.total || 0;
      const total = item.total || rate * qty;
      return `
        <tr style="border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 10px 12px; font-size: 13px; color: #334155;">${idx + 1}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #334155;">${name}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #334155; text-align: center;">${qty}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #334155; text-align: right;">${currency} ${formatAmount(rate)}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #334155; text-align: right; font-weight: 600;">${currency} ${formatAmount(total)}</td>
        </tr>`;
    })
    .join('');

  // Bank details section
  const bankSection = company?.bankDetails?.bankName
    ? `
      <div style="margin-top: 24px; padding: 16px; background: #f1f5f9; border-radius: 8px;">
        <h3 style="margin: 0 0 8px 0; font-size: 13px; color: #475569; font-weight: 700;">Bank Details</h3>
        <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.6;">
          ${company.bankDetails.bankName ? `Bank: ${company.bankDetails.bankName}<br/>` : ''}
          ${company.bankDetails.accountName ? `Account Name: ${company.bankDetails.accountName}<br/>` : ''}
          ${company.bankDetails.accountNumber ? `Account Number: ${company.bankDetails.accountNumber}<br/>` : ''}
          ${company.bankDetails.iban ? `IBAN: ${company.bankDetails.iban}<br/>` : ''}
          ${company.bankDetails.swiftCode ? `SWIFT/BIC: ${company.bankDetails.swiftCode}` : ''}
        </p>
      </div>`
    : '';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="max-width: 640px; margin: 0 auto; padding: 32px 16px;">
    <!-- Header -->
    <div style="background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%); border-radius: 12px 12px 0 0; padding: 32px; text-align: center;">
      <h1 style="margin: 0; color: white; font-size: 22px; font-weight: 700;">Payment Received</h1>
      <p style="margin: 8px 0 0; color: rgba(255,255,255,0.85); font-size: 13px;">Thank you for your payment!</p>
    </div>

    <!-- Body -->
    <div style="background: white; padding: 32px; border-radius: 0 0 12px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
      <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">Dear <strong>${customerName}</strong>,</p>
      <p style="margin: 0 0 24px; font-size: 14px; color: #475569; line-height: 1.6;">
        We have received your payment for invoice <strong>${invoice.invoiceNumber}</strong>. 
        Your invoice has been marked as <span style="color: #059669; font-weight: 700;">PAID</span>.
        Please find the invoice details below.
      </p>

      <!-- Invoice Summary -->
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 4px 0; font-size: 13px; color: #64748b;">Invoice Number</td>
            <td style="padding: 4px 0; font-size: 13px; color: #0f172a; font-weight: 600; text-align: right;">${invoice.invoiceNumber}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; font-size: 13px; color: #64748b;">Invoice Date</td>
            <td style="padding: 4px 0; font-size: 13px; color: #0f172a; text-align: right;">${invoice.invoiceDate || '-'}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; font-size: 13px; color: #64748b;">Currency</td>
            <td style="padding: 4px 0; font-size: 13px; color: #0f172a; text-align: right;">${currency}</td>
          </tr>
          <tr style="border-top: 1px solid #e2e8f0;">
            <td style="padding: 8px 0 4px; font-size: 14px; color: #059669; font-weight: 700;">Total Paid</td>
            <td style="padding: 8px 0 4px; font-size: 14px; color: #059669; font-weight: 700; text-align: right;">${currency} ${formatAmount(invoice.totalAmount)}</td>
          </tr>
        </table>
      </div>

      <!-- Items Table -->
      <h3 style="margin: 0 0 12px; font-size: 14px; color: #0f172a; font-weight: 700;">Invoice Items</h3>
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; margin-bottom: 16px;">
        <thead>
          <tr style="background: #f1f5f9;">
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: left; font-weight: 600;">#</th>
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: left; font-weight: 600;">Description</th>
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: center; font-weight: 600;">Qty</th>
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: right; font-weight: 600;">Rate</th>
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: right; font-weight: 600;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${itemRows}
        </tbody>
        <tfoot>
          <tr style="background: #f8fafc;">
            <td colspan="4" style="padding: 10px 12px; font-size: 13px; color: #0f172a; font-weight: 700; text-align: right;">Total</td>
            <td style="padding: 10px 12px; font-size: 14px; color: #0ea5e9; font-weight: 700; text-align: right;">${currency} ${formatAmount(invoice.totalAmount)}</td>
          </tr>
        </tfoot>
      </table>

      ${bankSection}

      <!-- Footer Message -->
      <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #e2e8f0;">
        <p style="margin: 0 0 4px; font-size: 13px; color: #475569;">Thank you for choosing <strong>${companyName}</strong>.</p>
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">
          If you have any questions, please contact us at 
          <a href="mailto:${companyEmail}" style="color: #0ea5e9;">${companyEmail}</a>
          ${companyPhone ? ` or call ${companyPhone}` : ''}.
        </p>
      </div>
    </div>

    <!-- Email Footer -->
    <div style="text-align: center; padding: 20px; font-size: 11px; color: #94a3b8;">
      <p style="margin: 0;">© ${new Date().getFullYear()} ${companyName}. All rights reserved.</p>
      <p style="margin: 4px 0 0;">This is an automated email. Please do not reply directly.</p>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Generates an HTML email body for an issued/unpaid invoice with balance due and payment details.
 */
export function buildInvoiceIssuedEmailHTML(invoice: any, company: any, customer: any): string {
  const currency = invoice.currency || company?.defaultCurrency || 'SEK';
  const customerName = customer?.displayName || customer?.fullName || invoice.customerName || 'Valued Customer';
  const companyName = company?.name || 'Season Travels';
  const companyEmail = company?.email || process.env.SMTP_USER || 'eu@seasontravels.com';
  const companyPhone = company?.phone || '';

  const formatAmount = (val: number) =>
    Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const itemRows = (invoice.items || [])
    .map((item: any, idx: number) => {
      const name = item.airlineName || item.passengerName || item.route || `Item ${idx + 1}`;
      const qty = item.quantity || 1;
      const rate = item.unitPrice || item.rate || item.total || 0;
      const total = item.total || rate * qty;
      return `
        <tr style="border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 10px 12px; font-size: 13px; color: #334155;">${idx + 1}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #334155;">${name}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #334155; text-align: center;">${qty}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #334155; text-align: right;">${currency} ${formatAmount(rate)}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #334155; text-align: right; font-weight: 600;">${currency} ${formatAmount(total)}</td>
        </tr>`;
    })
    .join('');

  const bankSection = company?.bankDetails?.bankName
    ? `
      <div style="margin-top: 24px; padding: 16px; background: #f1f5f9; border-radius: 8px;">
        <h3 style="margin: 0 0 8px 0; font-size: 13px; color: #475569; font-weight: 700;">Payment & Bank Details</h3>
        <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.6;">
          ${company.bankDetails.bankName ? `Bank: ${company.bankDetails.bankName}<br/>` : ''}
          ${company.bankDetails.accountName ? `Account Name: ${company.bankDetails.accountName}<br/>` : ''}
          ${company.bankDetails.accountNumber ? `Account Number: ${company.bankDetails.accountNumber}<br/>` : ''}
          ${company.bankDetails.iban ? `IBAN: ${company.bankDetails.iban}<br/>` : ''}
          ${company.bankDetails.swiftCode ? `SWIFT/BIC: ${company.bankDetails.swiftCode}` : ''}
        </p>
      </div>`
    : '';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="max-width: 640px; margin: 0 auto; padding: 32px 16px;">
    <!-- Header -->
    <div style="background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%); border-radius: 12px 12px 0 0; padding: 32px; text-align: center;">
      <h1 style="margin: 0; color: white; font-size: 22px; font-weight: 700;">Invoice ${invoice.invoiceNumber}</h1>
      <p style="margin: 8px 0 0; color: rgba(255,255,255,0.85); font-size: 13px;">Thank you for choosing Season Travels</p>
    </div>

    <!-- Body -->
    <div style="background: white; padding: 32px; border-radius: 0 0 12px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
      <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">Dear <strong>${customerName}</strong>,</p>
      <p style="margin: 0 0 24px; font-size: 14px; color: #475569; line-height: 1.6;">
        Please find attached your invoice <strong>${invoice.invoiceNumber}</strong>.
        ${invoice.dueDate ? `Payment is due by <strong>${invoice.dueDate}</strong>.` : ''}
        Please review the invoice and payment details below.
      </p>

      <!-- Invoice Summary -->
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 4px 0; font-size: 13px; color: #64748b;">Invoice Number</td>
            <td style="padding: 4px 0; font-size: 13px; color: #0f172a; font-weight: 600; text-align: right;">${invoice.invoiceNumber}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; font-size: 13px; color: #64748b;">Invoice Date</td>
            <td style="padding: 4px 0; font-size: 13px; color: #0f172a; text-align: right;">${invoice.invoiceDate || '-'}</td>
          </tr>
          ${invoice.dueDate ? `
          <tr>
            <td style="padding: 4px 0; font-size: 13px; color: #64748b;">Due Date</td>
            <td style="padding: 4px 0; font-size: 13px; color: #0f172a; text-align: right;">${invoice.dueDate}</td>
          </tr>` : ''}
          <tr>
            <td style="padding: 4px 0; font-size: 13px; color: #64748b;">Total Amount</td>
            <td style="padding: 4px 0; font-size: 13px; color: #0f172a; font-weight: 600; text-align: right;">${currency} ${formatAmount(invoice.totalAmount)}</td>
          </tr>
          ${Number(invoice.paidAmount || 0) > 0 ? `
          <tr>
            <td style="padding: 4px 0; font-size: 13px; color: #059669;">Amount Paid</td>
            <td style="padding: 4px 0; font-size: 13px; color: #059669; font-weight: 600; text-align: right;">${currency} ${formatAmount(invoice.paidAmount)}</td>
          </tr>` : ''}
          <tr style="border-top: 1px solid #e2e8f0;">
            <td style="padding: 8px 0 4px; font-size: 14px; color: #d97706; font-weight: 700;">Balance Due</td>
            <td style="padding: 8px 0 4px; font-size: 14px; color: #d97706; font-weight: 700; text-align: right;">${currency} ${formatAmount(invoice.outstandingAmount ?? invoice.totalAmount)}</td>
          </tr>
        </table>
      </div>

      <!-- Items Table -->
      <h3 style="margin: 0 0 12px; font-size: 14px; color: #0f172a; font-weight: 700;">Invoice Items</h3>
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; margin-bottom: 16px;">
        <thead>
          <tr style="background: #f1f5f9;">
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: left; font-weight: 600;">#</th>
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: left; font-weight: 600;">Description</th>
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: center; font-weight: 600;">Qty</th>
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: right; font-weight: 600;">Rate</th>
            <th style="padding: 10px 12px; font-size: 11px; color: #64748b; text-align: right; font-weight: 600;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${itemRows}
        </tbody>
        <tfoot>
          <tr style="background: #f8fafc;">
            <td colspan="4" style="padding: 10px 12px; font-size: 13px; color: #0f172a; font-weight: 700; text-align: right;">Total</td>
            <td style="padding: 10px 12px; font-size: 14px; color: #0ea5e9; font-weight: 700; text-align: right;">${currency} ${formatAmount(invoice.totalAmount)}</td>
          </tr>
        </tfoot>
      </table>

      ${bankSection}

      <!-- Footer Message -->
      <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #e2e8f0;">
        <p style="margin: 0 0 4px; font-size: 13px; color: #475569;">Thank you for choosing <strong>${companyName}</strong>.</p>
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">
          If you have any questions or require assistance, please contact us at 
          <a href="mailto:${companyEmail}" style="color: #0ea5e9;">${companyEmail}</a>
          ${companyPhone ? ` or call ${companyPhone}` : ''}.
        </p>
      </div>
    </div>

    <!-- Email Footer -->
    <div style="text-align: center; padding: 20px; font-size: 11px; color: #94a3b8;">
      <p style="margin: 0;">© ${new Date().getFullYear()} ${companyName}. All rights reserved.</p>
      <p style="margin: 4px 0 0;">This is an automated email. Please do not reply directly.</p>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Automatically generates the official Invoice PDF (with PAID badge if paid) and emails it to the customer.
 */
export async function sendPaidInvoiceEmail(
  invoiceId: string
): Promise<{ success: boolean; error?: string; recipient?: string }> {
  try {
    await connectToDatabase();

    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) {
      return { success: false, error: `Invoice not found: ${invoiceId}` };
    }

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

    // Customer email resolution
    const recipientEmail = (
      invoice.customerEmail ||
      customer?.email ||
      quotation?.customerEmail ||
      ''
    ).trim();

    if (!recipientEmail || !recipientEmail.includes('@') || recipientEmail.includes('.local')) {
      console.warn(
        `[EMAIL] Invoice ${invoice.invoiceNumber}: No valid recipient email found (got "${recipientEmail}"). Skipping email.`
      );
      return { success: false, error: `No valid customer email address found for invoice ${invoice.invoiceNumber}` };
    }

    const custForPdf = {
      displayName: customer?.displayName || customer?.fullName || invoice.customerName || quotation?.customerName || invoice.customerId,
      fullName: customer?.fullName || customer?.displayName || invoice.customerName || quotation?.customerName || invoice.customerId,
      email: recipientEmail,
      mobile: customer?.mobile || invoice.customerMobile || quotation?.customerMobile || '',
      companyName: customer?.companyName || '',
      address: customer?.address || '',
    };

    // Generate Invoice PDF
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

    // Determine if invoice is PAID
    const isPaid = invoice.paymentStatus === 'PAID' || Number(invoice.outstandingAmount) <= 0;
    const html = isPaid
      ? buildInvoicePaidEmailHTML(invoice, company, custForPdf)
      : buildInvoiceIssuedEmailHTML(invoice, company, custForPdf);
    const subject = isPaid
      ? `E-TICKET / RECEIPT - ${(company as any)?.name || 'Season Travels Scandic'}`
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
      to: recipientEmail,
      subject,
      html,
      attachments,
    });

    if (sendRes.success) {
      console.log(`[EMAIL] ✓ Invoice PDF successfully sent to ${recipientEmail} for invoice ${invoice.invoiceNumber} (isPaid=${isPaid})`);
      return { success: true, recipient: recipientEmail };
    } else {
      return { success: false, error: sendRes.error, recipient: recipientEmail };
    }
  } catch (err: any) {
    console.error(`[EMAIL] Exception sending invoice email:`, err);
    return { success: false, error: err.message };
  }
}

export const sendInvoiceEmail = sendPaidInvoiceEmail;

