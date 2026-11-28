import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  SEASON_TRAVELS_LOGO_BASE64,
  TURKISH_AIRLINES_LOGO_BASE64,
  AIRLINE_LOGOS_PRESET
} from './pdf-assets';

export function generateInvoicePDF(invoice: any, company: any, customer: any) {
  const doc = new jsPDF();

  // Header Banner & Branding
  doc.setFillColor(15, 23, 42); // Dark slate navy
  doc.rect(0, 0, 210, 40, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text(company.name.toUpperCase(), 14, 20);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`${company.address} | Tel: ${company.phone} | ${company.email}`, 14, 30);

  // Document Title
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(`TAX INVOICE: ${invoice.invoiceNumber}`, 14, 52);

  // Invoice & Customer Info Box
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');

  doc.text(`Invoice Date: ${invoice.invoiceDate}`, 14, 62);
  doc.text(`Due Date: ${invoice.dueDate}`, 14, 68);
  doc.text(`Payment Status: ${invoice.paymentStatus}`, 14, 74);
  doc.text(`Currency: ${invoice.currency}`, 14, 80);

  doc.setFont('helvetica', 'bold');
  doc.text('BILLED TO:', 120, 62);
  doc.setFont('helvetica', 'normal');
  const custName = customer?.displayName || customer?.fullName || invoice.customerName || invoice.customerId;
  doc.text(custName, 120, 68);
  let billedY = 74;
  if (customer?.companyName) {
    doc.text(customer.companyName, 120, billedY);
    billedY += 6;
  }
  if (customer?.address) {
    doc.text(customer.address, 120, billedY);
    billedY += 6;
  }
  const emailToShow = customer?.email || invoice.customerEmail;
  if (emailToShow && !emailToShow.includes('@client.local') && !emailToShow.includes('@customer.local') && !emailToShow.includes('@season.local')) {
    doc.text(emailToShow, 120, billedY);
    billedY += 6;
  }
  const telToShow = customer?.mobile || customer?.phone || invoice.customerMobile;
  if (telToShow && telToShow !== 'N/A') {
    doc.text(`Tel: ${telToShow}`, 120, billedY);
    billedY += 6;
  }

  // Items Table
  const tableHead = [['#', 'Passenger / Route', 'Flight / Ticket', 'Qty', 'Unit Price', 'Total']];
  const tableData = (invoice.items || []).map((item: any, idx: number) => [
    idx + 1,
    `${item.passengerName}\nRoute: ${item.route}`,
    `${item.airlineName || ''} ${item.flightNumber || ''}\nTkt: ${item.ticketNumber || 'N/A'} (PNR ${item.pnr || 'N/A'})`,
    item.quantity || 1,
    `${invoice.currency} ${(item.unitPrice || 0).toLocaleString()}`,
    `${invoice.currency} ${(item.total || 0).toLocaleString()}`,
  ]);

  autoTable(doc, {
    startY: 95,
    head: tableHead,
    body: tableData,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 3 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 10;

  // Summary Box
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Subtotal: ${invoice.currency} ${(invoice.subtotal || invoice.totalAmount).toLocaleString()}`, 130, finalY);
  doc.text(`Discount: ${invoice.currency} ${(invoice.discountAmount || 0).toLocaleString()}`, 130, finalY + 6);
  doc.text(`Tax / Fees: ${invoice.currency} ${(invoice.taxAmount || 0).toLocaleString()}`, 130, finalY + 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Total Amount: ${invoice.currency} ${invoice.totalAmount.toLocaleString()}`, 130, finalY + 20);
  doc.text(`Amount Paid: ${invoice.currency} ${invoice.paidAmount.toLocaleString()}`, 130, finalY + 26);
  doc.text(`Balance Due: ${invoice.currency} ${invoice.outstandingAmount.toLocaleString()}`, 130, finalY + 32);

  // Bank & Payment Details
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('BANK & PAYMENT DETAILS:', 14, finalY);
  doc.setFont('helvetica', 'normal');
  doc.text(`Bank Name: ${company.bankDetails?.bankName || 'N/A'}`, 14, finalY + 6);
  doc.text(`Account Name: ${company.bankDetails?.accountName || 'N/A'}`, 14, finalY + 12);
  doc.text(`Account Number: ${company.bankDetails?.accountNumber || 'N/A'}`, 14, finalY + 18);
  if (company.bankDetails?.swiftCode) doc.text(`SWIFT / IBAN: ${company.bankDetails.swiftCode}`, 14, finalY + 24);

  // Terms & Footer
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text(`Terms: ${company.termsAndConditions || 'Payment due as specified.'}`, 14, finalY + 45);
  doc.text(company.footerText || 'Thank you for your business with Season Travels.', 14, finalY + 50);

  return doc;
}

async function resolveAirlineLogo(item: any): Promise<string | null> {
  const code = (
    item.airlineCode ||
    (item.flightNumber ? item.flightNumber.slice(0, 2) : '') ||
    (item.description ? item.description.match(/\b([A-Z0-9]{2})\s*\d{3,4}\b/)?.[1] : '') ||
    'TK'
  ).toUpperCase();

  // 1. Check pre-cached presets
  if (code && AIRLINE_LOGOS_PRESET[code]) {
    return AIRLINE_LOGOS_PRESET[code];
  }

  // 2. Turkish Airlines
  if (code === 'TK' || (item.airlineName && item.airlineName.toLowerCase().includes('turkish'))) {
    return TURKISH_AIRLINES_LOGO_BASE64;
  }

  // 3. If already base64 data url
  if (item.logoUrl && item.logoUrl.startsWith('data:image')) {
    return item.logoUrl;
  }

  // 4. Try fetching from pics.avs.io
  const url = item.logoUrl || (code ? `https://pics.avs.io/200/200/${code}.png` : null);
  if (url && typeof window !== 'undefined') {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        return new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
      }
    } catch {}
  }

  return TURKISH_AIRLINES_LOGO_BASE64;
}

export async function generateQuotationPDF(quotation: any, company: any, customer: any) {
  const doc = new jsPDF();
  const currency = quotation.currency || company?.defaultCurrency || 'SEK';

  // Pre-resolve all airline logos in parallel
  const itemLogos: (string | null)[] = await Promise.all(
    (quotation.items || []).map((item: any) => resolveAirlineLogo(item))
  );

  // 1. Watermark DRAFT across the center of the page
  try {
    doc.saveGraphicsState();
    doc.setTextColor(242, 243, 248);
    doc.setFontSize(65);
    doc.setFont('helvetica', 'bold');
    doc.text('DRAFT', 105, 145, { align: 'center', angle: 45 });
    doc.restoreGraphicsState();
  } catch {}

  // 2. Header Left: Season Travels Logo & Company Subheader
  if (SEASON_TRAVELS_LOGO_BASE64) {
    try {
      doc.addImage(SEASON_TRAVELS_LOGO_BASE64, 'PNG', 14, 12, 56, 9.1);
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(220, 38, 38);
      doc.text('SEASON TRAVELS', 14, 20);
    }
  }

  // Company Contact Details (under logo)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(60, 60, 60);
  const companyLines = [
    company?.tagline || 'Sweden,Denmark,Italy,UAE and Sri Lanka',
    company?.address || 'Njalsgade 21F, 2 Copenhagen S 2300',
    company?.email || 'eu@seasontravels.com',
    `${company?.phone || '+46 737887845'} ${company?.altPhone || '+39 0599127871'}`.trim(),
  ];
  let compY = 26;
  companyLines.forEach((line) => {
    if (line) {
      doc.text(line, 14, compY);
      compY += 3.8;
    }
  });

  // 3. Header Right: QUOTE Title & Quote Number & DRAFT label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(14, 56, 122); // Royal navy blue
  doc.text('QUOTE', 196, 21, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`# ${quotation.quotationNumber || 'QT-006490'}`, 196, 27.5, { align: 'right' });

  // DRAFT Label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(220, 38, 38); // Crimson red
  doc.text('DRAFT', 196, 33.5, { align: 'right' });

  // 4. Middle Section: Bill To (Left) & Meta (Right)
  // Left: Bill To
  let leftY = 54;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 100, 100);
  doc.text('Bill To', 14, leftY);

  leftY += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const rawCustName = quotation.customerName || customer?.displayName || customer?.fullName || quotation.customerId || 'Customer';
  doc.text(rawCustName.toUpperCase(), 14, leftY);

  leftY += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(40, 40, 40);

  const phoneToShow = customer?.mobile || quotation.customerMobile;
  if (phoneToShow && phoneToShow !== 'N/A') {
    doc.text(phoneToShow, 14, leftY);
    leftY += 4;
  }

  const emailToShow = customer?.email || quotation.customerEmail;
  if (emailToShow && !emailToShow.includes('@client.local') && !emailToShow.includes('@customer.local') && !emailToShow.includes('@season.local')) {
    doc.text(emailToShow, 14, leftY);
    leftY += 4;
  }

  // Subject
  leftY = Math.max(leftY + 2, 74);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(90, 90, 90);
  doc.text('SUBJECT :', 14, leftY);

  leftY += 4.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text((quotation.subject || 'COPENHAGEN / COLOMBO / TURKISH AIR').toUpperCase(), 14, leftY);

  // Right: Quote Meta
  let rightY = 54;
  const metaLabels = [
    { label: 'ESTIMATE DATE :', val: quotation.quotationDate || new Date().toISOString().slice(0, 10) },
    { label: 'EXPIRE DATE :', val: quotation.validUntil || quotation.quotationDate || new Date().toISOString().slice(0, 10) },
    { label: 'SALES PERSON :', val: quotation.salesperson || 'Sheron' },
    { label: 'FARE VALIDITY :', val: quotation.fareValidity || '12 HOURS' },
  ];

  metaLabels.forEach((item) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(90, 90, 90);
    doc.text(item.label, 130, rightY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(item.val, 196, rightY, { align: 'right' });
    rightY += 5.5;
  });

  // 5. Items Table
  const tableHead = [['#', 'BOOKING & DESCRIPTION', 'QTY', 'RATE', 'AMOUNT']];
  const tableData = (quotation.items || []).map((item: any, idx: number) => {
    // 1. Title line: e.g. "TK ADULT"
    const airlineCode = (
      item.airlineCode ||
      (item.flightNumber ? item.flightNumber.slice(0, 2) : '') ||
      (item.description ? item.description.match(/\b([A-Z0-9]{2})\s*\d{3,4}\b/)?.[1] : '') ||
      'TK'
    ).toUpperCase();

    let pType = (item.passengerName || 'ADULT').toUpperCase().trim();
    if (pType.includes('/') || pType.length > 15) {
      pType = 'ADULT';
    }
    const title = `${airlineCode} ${pType}`;

    // 2. Flight description segments
    const descLines: string[] = [];
    if (item.description) {
      item.description.split('\n').forEach((l: string) => {
        const tr = l.trim();
        if (tr) descLines.push(tr);
      });
    }

    // Check if description already contains baggage or inclusions
    const hasBaggage = descLines.some((l) => /baggage/i.test(l));
    const hasInclusions = descLines.some((l) => /check\s*in|seat/i.test(l));

    // 3. Extra baggage & inclusions only if NOT already present in description
    const extraLines: string[] = [];
    if (!hasBaggage && item.baggage && item.baggage.trim()) {
      let b = item.baggage.trim().replace(/^baggage\s*:?\s*/i, '').replace(/^\*+|\*+$/g, '').trim();
      extraLines.push(`Baggage ** ${b} **`);
    }
    if (!hasInclusions && item.inclusions && item.inclusions.trim()) {
      let inc = item.inclusions.trim().replace(/^\*+|\*+$/g, '').trim();
      extraLines.push(`**${inc.toUpperCase()}**`);
    }

    // Separate flight description segments and baggage/inclusions
    const flightLines: string[] = [];
    const bagAndIncLines: string[] = [];

    descLines.forEach((l) => {
      if (/baggage|\*\*|check\s*in|seat/i.test(l)) {
        bagAndIncLines.push(l);
      } else {
        flightLines.push(l);
      }
    });

    if (extraLines.length > 0) {
      bagAndIncLines.push(...extraLines);
    }

    const fullTextParts = [title, ...flightLines];
    if (bagAndIncLines.length > 0) {
      fullTextParts.push(''); // blank line separation matching screenshot
      fullTextParts.push(...bagAndIncLines);
    }

    const unitPrice = item.rate || item.baseFare || item.unitPrice || item.total || 0;
    const qty = item.quantity || 1;
    const amount = item.total || unitPrice * qty;

    return [
      idx + 1,
      fullTextParts.join('\n'),
      Number(qty).toFixed(2),
      Number(unitPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    ];
  });

  autoTable(doc, {
    startY: Math.max(leftY + 8, rightY + 4, 88),
    margin: { left: 14, right: 14 },
    head: tableHead,
    body: tableData,
    theme: 'plain',
    headStyles: {
      fillColor: [59, 61, 57], // Dark charcoal header matching reference
      textColor: [255, 255, 255],
      font: 'helvetica',
      fontStyle: 'normal',
      fontSize: 8.5,
      cellPadding: { top: 3.5, bottom: 3.5, left: 3, right: 3 },
    },
    styles: {
      font: 'helvetica',
      fontStyle: 'normal',
      fontSize: 8.2,
      textColor: [30, 30, 30],
      cellPadding: { top: 4, bottom: 4, left: 3, right: 3 },
      overflow: 'linebreak',
      valign: 'top',
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: {
        cellWidth: 116,
        halign: 'left',
        cellPadding: { top: 4, bottom: 4, left: 21, right: 3 }
      },
      2: { cellWidth: 16, halign: 'right' },
      3: { cellWidth: 21, halign: 'right' },
      4: { cellWidth: 20, halign: 'right' },
    },
    didDrawCell: (data: any) => {
      // Draw airline logo in description cell (inside the 21mm left padding area)
      if (data.column.index === 1 && data.section === 'body') {
        const logo = itemLogos[data.row.index] || TURKISH_AIRLINES_LOGO_BASE64;
        const logoSize = 16; // 16mm x 16mm matching exact proportion from reference
        const logoX = data.cell.x + 2.5;
        const logoY = data.cell.y + 3.8;

        if (logo && logo.startsWith('data:image')) {
          try {
            doc.addImage(logo, 'PNG', logoX, logoY, logoSize, logoSize);
          } catch {
            doc.setFillColor(200, 16, 46);
            doc.circle(logoX + 8, logoY + 8, 8, 'F');
          }
        }
      }
      // Draw bottom separator line between rows
      if (data.section === 'body') {
        doc.setDrawColor(215, 215, 215);
        doc.setLineWidth(0.35);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
    },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 3;

  // 6. Subtotal & Total Block
  // Sub Total
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  doc.text('Sub Total', 155, finalY + 5, { align: 'right' });
  doc.setFontSize(7);
  doc.setTextColor(120, 120, 120);
  doc.text('(Tax Inclusive)', 155, finalY + 8.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const subtotal = quotation.subtotal || quotation.totalAmount || 0;
  doc.text(
    Number(subtotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    196,
    finalY + 5,
    { align: 'right' }
  );

  // Total Box with light gray fill
  const totalBoxY = finalY + 12;
  doc.setFillColor(245, 245, 245);
  doc.rect(105, totalBoxY, 91, 8.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Total', 155, totalBoxY + 5.8, { align: 'right' });

  const totalAmount = quotation.totalAmount || 0;
  doc.text(
    `${currency}${Number(totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    194,
    totalBoxY + 5.8,
    { align: 'right' }
  );

  // 7. Terms & Conditions
  const termsY = Math.max(totalBoxY + 18, 226);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 30, 30);
  doc.text('TERMS & CONDITIONS', 14, termsY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(70, 70, 70);
  const termsLines = [
    '*The current schedule can be canceled without prior notice from the airline',
    '*The current air ticket itinerary date changes, penalties apply',
    '*The entirely booked flights cancellations by the airline, you are legally entitled to a full refund. However, agency admin fees apply to the process of refund',
    '*Skip the first flight without notifying the airline, and the return flight will automatically be canceled.',
    '*Non-Refundable air fares for all tickets',
  ];
  let tY = termsY + 3.8;
  termsLines.forEach((tl) => {
    doc.text(tl, 14, tY);
    tY += 3.2;
  });

  // Page 1 number
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(120, 120, 120);
  doc.text('1', 196, 268, { align: 'right' });

  // 8. Footer (Pinned at bottom y = 282)
  // Left: Payment Badges (Swish, VISA, Mastercard)
  // Swish
  doc.setFillColor(235, 78, 61);
  doc.circle(17.5, 282, 2.2, 'F');
  doc.setFillColor(15, 175, 199);
  doc.circle(19.5, 282, 1.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(20, 20, 20);
  doc.text('swish', 23, 283.5);

  // VISA
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(9);
  doc.setTextColor(26, 31, 113);
  doc.text('VISA', 34, 283.5);

  // Mastercard
  doc.setFillColor(235, 0, 27);
  doc.circle(48, 282.2, 2.6, 'F');
  doc.setFillColor(255, 95, 0);
  doc.circle(51.6, 282.2, 2.6, 'F');

  // Center: Bank details + Website
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 41, 59);
  const bankAccountLine = company?.bankDetails?.accountNumber
    ? `${company.bankDetails.bankName || 'Handelsbanken'} BG ${company.bankDetails.accountNumber}`
    : '6759-456111611 Handelsbanken BG 5200-1310';
  doc.text(bankAccountLine, 110, 280.8, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text((company?.website || 'WWW.SEASONTRAVELS.COM').toUpperCase(), 110, 284.8, { align: 'center' });

  // Right: IATA Accredited Agent
  doc.setFillColor(15, 23, 42);
  doc.rect(170, 279, 13.5, 6.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(255, 255, 255);
  doc.text('IATA', 176.7, 283.3, { align: 'center' });

  // Vertical line
  doc.setDrawColor(180, 180, 180);
  doc.setLineWidth(0.4);
  doc.line(185.5, 279, 185.5, 285.5);

  // Accredited Agent text
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(50, 50, 50);
  doc.text('Accredited', 187.5, 281.8);
  doc.text('Agent', 187.5, 285.2);

  return doc;
}

export function generateStatementPDF(title: string, entity: any, company: any, statementLines: any[], currency: string) {
  const doc = new jsPDF();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 35, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text(company.name.toUpperCase(), 14, 18);
  doc.setFontSize(9);
  doc.text(`${title.toUpperCase()} STATEMENT`, 14, 27);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(`Account Name: ${entity.fullName || entity.vendorName}`, 14, 45);
  doc.text(`ID: ${entity.customerId || entity.vendorId}`, 14, 51);
  doc.text(`Currency: ${currency}`, 14, 57);

  const tableHead = [['Date', 'Reference', 'Description', 'Debit', 'Credit', 'Balance']];
  const tableData = statementLines.map((line: any) => [
    line.date,
    line.reference,
    line.description,
    line.debit ? `${currency} ${line.debit.toLocaleString()}` : '-',
    line.credit ? `${currency} ${line.credit.toLocaleString()}` : '-',
    `${currency} ${line.balance.toLocaleString()}`,
  ]);

  autoTable(doc, {
    startY: 65,
    head: tableHead,
    body: tableData,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42] },
    styles: { fontSize: 8 },
  });

  return doc;
}

// Helper to get logo base64 in client browser
async function getLogoDataUrl(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const img = document.querySelector('img[src*="logo"]') as HTMLImageElement;
    if (img && img.complete && img.naturalWidth > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        return canvas.toDataURL('image/png');
      }
    }
    const res = await fetch('/images/logo_red_white.png');
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generatePnLStatementPDF(reportData: any, company: any, fy: any) {
  const doc = new jsPDF();
  const currency = reportData.currency || company?.defaultCurrency || 'SEK';

  const totalRevenue = reportData.revenue?.totalRevenue ?? reportData.totalRevenue ?? 0;
  const directCosts = typeof reportData.directCosts === 'number'
    ? reportData.directCosts
    : (reportData.directCosts?.totalDirectCosts ?? 0);
  const grossProfit = reportData.grossProfit ?? (totalRevenue - directCosts);
  const expensesByCategory = reportData.expenses?.byCategory || reportData.expensesByCategory || {};
  const totalOperatingExpenses = reportData.expenses?.totalExpenses ?? reportData.totalOperatingExpenses ?? 0;
  const netProfit = reportData.netProfit ?? (grossProfit - totalOperatingExpenses);

  // Logo & Header
  const logoData = await getLogoDataUrl();
  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', 14, 12, 60, 9.8);
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text('SEASON TRAVELS', 14, 20);
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('SEASON TRAVELS', 14, 20);
  }

  // Company Details (Right-aligned)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text((company?.name || 'Season Travels').toUpperCase(), 196, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  if (company?.address) {
    doc.text(company.address, 196, 20, { align: 'right' });
  }
  const contactText = [company?.phone ? `Tel: ${company.phone}` : '', company?.email].filter(Boolean).join(' | ');
  if (contactText) {
    doc.text(contactText, 196, 24, { align: 'right' });
  }

  // Divider Line
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 28, 196, 28);

  // Statement Title Block
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 32, 182, 22, 3, 3, 'F');

  doc.setTextColor(2, 132, 199); // Sky blue
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('STATEMENT OF PROFIT & LOSS', 20, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Base Currency: ${currency}   |   Financial Period: ${fy ? `FY ${fy.yearLabel}` : 'All Financial Years'}   |   Date: ${new Date().toLocaleDateString('en-GB')}`, 20, 49);

  // Table Data
  const bodyRows: any[] = [
    // Header: Operating Revenue
    [{ content: 'OPERATING REVENUE', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 9 } }],
    ['Ticket Sales Revenue', `${currency} ${totalRevenue.toLocaleString()}`],
    ['Less: Airline & Vendor Ticket Costs', `(${currency} ${directCosts.toLocaleString()})`],
    [
      { content: 'Gross Profit', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
      { content: `${currency} ${grossProfit.toLocaleString()}`, styles: { fontStyle: 'bold', textColor: [5, 150, 105], halign: 'right', fillColor: [248, 250, 252] } }
    ],

    // Spacer
    [{ content: '', colSpan: 2, styles: { cellPadding: 1.5, fillColor: [255, 255, 255] } }],

    // Header: Operating Expenses
    [{ content: 'OPERATING EXPENSES', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 9 } }],
  ];

  const expEntries = Object.entries(expensesByCategory);
  if (expEntries.length === 0) {
    bodyRows.push([{ content: 'No operating expenses recorded for this period.', colSpan: 2, styles: { fontStyle: 'italic', textColor: [148, 163, 184] } }]);
  } else {
    expEntries.forEach(([cat, amt]) => {
      bodyRows.push([cat, `${currency} ${Number(amt).toLocaleString()}`]);
    });
  }

  bodyRows.push([
    { content: 'Total Operating Expenses', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
    { content: `(${currency} ${totalOperatingExpenses.toLocaleString()})`, styles: { fontStyle: 'bold', textColor: [225, 29, 72], halign: 'right', fillColor: [248, 250, 252] } }
  ]);

  // Spacer
  bodyRows.push([{ content: '', colSpan: 2, styles: { cellPadding: 2, fillColor: [255, 255, 255] } }]);

  // Net Profit / (Loss)
  const isLoss = netProfit < 0;
  bodyRows.push([
    {
      content: isLoss ? 'NET LOSS' : 'NET PROFIT',
      styles: {
        fontStyle: 'bold',
        fontSize: 11,
        fillColor: isLoss ? [255, 241, 242] : [236, 253, 245],
        textColor: isLoss ? [225, 29, 72] : [4, 120, 87]
      }
    },
    {
      content: isLoss
        ? `(${currency} ${Math.abs(netProfit).toLocaleString()})`
        : `${currency} ${netProfit.toLocaleString()}`,
      styles: {
        fontStyle: 'bold',
        fontSize: 11,
        fillColor: isLoss ? [255, 241, 242] : [236, 253, 245],
        textColor: isLoss ? [225, 29, 72] : [4, 120, 87],
        halign: 'right'
      }
    }
  ]);

  autoTable(doc, {
    startY: 60,
    margin: { left: 14, right: 14 },
    head: [['Financial Category / Account Register', `Amount (${currency})`]],
    body: bodyRows,
    theme: 'plain',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    columnStyles: {
      0: { cellWidth: 125 },
      1: { cellWidth: 57, halign: 'right' },
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      lineColor: [226, 232, 240],
      lineWidth: 0.1,
    },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 160;

  // Signatures & Footer
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text(`Generated on ${new Date().toLocaleString('en-GB')} via Season Travels Accounting & ERP System`, 14, finalY + 20);

  doc.setTextColor(100, 116, 139);
  doc.line(14, finalY + 38, 70, finalY + 38);
  doc.text('Prepared By (Accountant / Staff)', 14, finalY + 43);

  doc.line(140, finalY + 38, 196, finalY + 38);
  doc.text('Authorized Signature / Management', 140, finalY + 43);

  return doc;
}

export async function generateReportPDF(reportType: string, reportData: any, company: any, fy: any) {
  if (reportType === 'pnl') {
    return generatePnLStatementPDF(reportData, company, fy);
  }

  const doc = new jsPDF();
  const currency = reportData.currency || company?.defaultCurrency || 'SEK';
  const logoData = await getLogoDataUrl();

  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', 14, 12, 60, 9.8);
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text('SEASON TRAVELS', 14, 20);
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('SEASON TRAVELS', 14, 20);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text((company?.name || 'Season Travels').toUpperCase(), 196, 15, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 28, 196, 28);

  const titleMap: Record<string, string> = {
    'staff-sales': 'SALES PERFORMANCE BY STAFF REPORT',
    'customer-outstanding': 'CUSTOMER OUTSTANDING BALANCES REPORT',
    'vendor-outstanding': 'VENDOR PAYABLES & LIABILITIES REPORT',
  };
  const title = titleMap[reportType] || 'OPERATIONAL REPORT';

  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 32, 182, 18, 3, 3, 'F');
  doc.setTextColor(2, 132, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(title, 20, 41);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Company: ${company?.name}   |   Period: ${fy ? `FY ${fy.yearLabel}` : 'All Financial Years'}   |   Date: ${new Date().toLocaleDateString('en-GB')}`, 20, 46);

  if (reportType === 'staff-sales') {
    const head = [['Staff Member', 'Tickets Sold', `Sales Volume (${currency})`, `Gross Profit (${currency})`]];
    const body = (reportData.staffSales || []).map((s: any) => [
      s.staffName,
      s.ticketsCount,
      s.totalSales?.toLocaleString(),
      s.totalProfit?.toLocaleString(),
    ]);
    autoTable(doc, {
      startY: 55,
      head,
      body,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 8.5 },
    });
  } else if (reportType === 'customer-outstanding') {
    const head = [['Customer ID', 'Customer Name', 'Contact Mobile', `Outstanding (${currency})`]];
    const body = (reportData.records || []).map((r: any) => [
      r.customerId,
      r.fullName,
      r.mobile,
      r.outstandingAmount?.toLocaleString(),
    ]);
    autoTable(doc, {
      startY: 55,
      head,
      body,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 8.5 },
    });
  }

  return doc;
}
