import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Quotation, Invoice, Company, AccountingTransaction } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { getCompanyInvoicePrefix } from '@/lib/countries';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const quotationId = params.id;
    await connectToDatabase();

    const quotation = await Quotation.findById(quotationId);
    if (!quotation) return jsonError('Quotation not found', 404);

    if (!hasCompanyAccess(auth, quotation.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    if (quotation.status === 'CONVERTED' || quotation.status === 'INVOICED') {
      return jsonError('Quotation has already been converted to an invoice.', 400);
    }

    let rawInvoiceNumber = '';
    let targetCompanyId = '';
    try {
      const body = await req.json();
      rawInvoiceNumber = (body?.invoiceNumber || '').toString().trim();
      targetCompanyId = (body?.targetCompanyId || '').toString().trim();
    } catch {
      // no JSON body
    }

    const effectiveCompanyId = targetCompanyId || quotation.companyId;
    const [company, existingInvoices] = await Promise.all([
      Company.findById(effectiveCompanyId).select('defaultCurrency code country name prefixes startingNumbers termsAndConditions').lean(),
      rawInvoiceNumber ? Promise.resolve([]) : Invoice.find({ companyId: effectiveCompanyId }, { invoiceNumber: 1 }).lean(),
    ]);
    if (!company) return jsonError('Company not found', 404);

    // Generate or format per-company Invoice Number with country prefix (SVE, DK, IT, LK)
    const prefix = getCompanyInvoicePrefix(company);
    let invoiceNumber = rawInvoiceNumber;

    if (!invoiceNumber) {
      let maxNum = ((company as any).startingNumbers?.invoice || 1000) - 1;
      existingInvoices.forEach((inv) => {
        if (inv.invoiceNumber) {
          const match = inv.invoiceNumber.match(/(\d+)$/);
          if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > maxNum) {
              maxNum = num;
            }
          }
        }
      });
      let nextNum = maxNum + 1;
      const formattedNum = nextNum < 1000 ? String(nextNum).padStart(4, '0') : String(nextNum);
      invoiceNumber = `${prefix}${formattedNum}`;
      while (await Invoice.exists({ companyId: effectiveCompanyId, invoiceNumber })) {
        nextNum++;
        invoiceNumber = `${prefix}${nextNum < 1000 ? String(nextNum).padStart(4, '0') : nextNum}`;
      }
    } else {
      let clean = invoiceNumber.trim();
      clean = clean.replace(new RegExp(`^(${prefix}|SV|SVE|DK|IT|LK|SE-INV|DK-INV|IT-INV|LK-INV|INV)[-_ ]*`, 'i'), '').trim();
      invoiceNumber = `${prefix}${clean}`;
    }

    // Check for duplicate invoiceNumber
    const existing = await Invoice.findOne({ companyId: effectiveCompanyId, invoiceNumber });
    if (existing) {
      return jsonError(`Invoice number "${invoiceNumber}" already exists. Please choose a different number.`, 400);
    }

    const invoiceDate = new Date().toISOString().split('T')[0];
    const dueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const invoiceItems = quotation.items.map((item) => {
      const rawImg = String((item as any).imageUrl || (item as any).logoUrl || '');
      const safeImg = rawImg.startsWith('data:') && rawImg.length > 8192 ? '' : rawImg;
      return {
      airlineName: item.airlineName,
      flightNumber: item.flightNumber,
      airlineCode: item.airlineCode,
      imageUrl: safeImg,
      passengerName: item.passengerName || 'Passenger',
      route: item.route || item.description || 'Flight Booking',
      description: item.description,
      baggage: item.baggage,
      inclusions: item.inclusions,
      quantity: item.quantity || 1,
      rate: item.rate,
      unitPrice: (item.rate || item.baseFare || item.total || 0) + (item.taxes || 0) + (item.serviceFee || 0),
      discount: item.discount || 0,
      tax: item.taxes || 0,
      total: item.total || 0,
      vendorCost: item.vendorCost || 0,
      profit: item.profit || 0,
      };
    });

    const isQuotePaid = quotation.quotePaymentStatus === 'PAID';
    const invoice = await Invoice.create({
      invoiceNumber,
      companyId: effectiveCompanyId,
      financialYearId: quotation.financialYearId,
      customerId: quotation.customerId,
      customerName: quotation.customerName,
      customerEmail: quotation.customerEmail,
      customerMobile: quotation.customerMobile,
      quotationId: quotation._id.toString(),
      subject: quotation.subject,
      salesperson: quotation.salesperson,
      bookingReference: (() => {
        const rawRef = String(
          quotation.bookingReference || quotation.pnr || quotation.referenceNumber || quotation.items?.[0]?.pnr || ''
        ).trim();
        return !rawRef || rawRef === '-' ? 'HOLD' : rawRef;
      })(),
      invoiceDate,
      dueDate,
      currency: quotation.currency,
      exchangeRate: quotation.exchangeRate,
      baseCurrency: quotation.baseCurrency,
      items: invoiceItems,
      subtotal: quotation.subtotal,
      taxAmount: quotation.taxAmount,
      discountAmount: quotation.discountAmount,
      totalAmount: quotation.totalAmount,
      paidAmount: isQuotePaid ? quotation.totalAmount : 0,
      outstandingAmount: isQuotePaid ? 0 : quotation.totalAmount,
      baseTotalAmount: quotation.baseTotalAmount,
      basePaidAmount: isQuotePaid ? quotation.baseTotalAmount : 0,
      baseOutstandingAmount: isQuotePaid ? 0 : quotation.baseTotalAmount,
      vendorCostTotal: quotation.vendorCostTotal,
      profitTotal: quotation.profitTotal,
      quotePaymentStatus: quotation.quotePaymentStatus || 'DUE',
      paymentStatus: isQuotePaid ? 'PAID' : 'ISSUED',
      notes: quotation.notes,
      terms: quotation.terms,
      createdBy: auth.userId,
    });

    quotation.status = 'INVOICED';
    quotation.convertedInvoiceId = invoice._id.toString();

    await Promise.all([
      AccountingTransaction.create({
        transactionNumber: `TX-${Date.now()}`,
        companyId: quotation.companyId,
        financialYearId: quotation.financialYearId,
        transactionDate: invoiceDate,
        sourceModule: 'INVOICE',
        sourceId: invoice._id.toString(),
        description: `Invoice ${invoiceNumber} created from Quotation ${quotation.quotationNumber}`,
        accountDebit: 'Accounts Receivable',
        accountCredit: 'Sales Revenue',
        amount: quotation.totalAmount,
        currency: quotation.currency,
        exchangeRate: quotation.exchangeRate,
        baseCurrency: quotation.baseCurrency,
        baseAmount: quotation.baseTotalAmount,
        createdBy: auth.userId,
      }),
      quotation.save(),
    ]);

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: quotation.companyId,
      action: 'CONVERT_QUOTATION_TO_INVOICE',
      module: 'QUOTATIONS',
      recordId: quotation._id.toString(),
      newValues: { invoiceNumber, invoiceId: invoice._id.toString() },
    });

    return jsonSuccess(invoice, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
