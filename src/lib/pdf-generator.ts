import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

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

export function generateQuotationPDF(quotation: any, company: any, customer: any) {
  const doc = new jsPDF();

  // Header Banner & Branding
  doc.setFillColor(15, 23, 42);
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
  doc.text(`PRICE QUOTATION: ${quotation.quotationNumber}`, 14, 50);
  if (quotation.subject) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Subject: ${quotation.subject}`, 14, 56);
  }

  // Info Box
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  let leftY = quotation.subject ? 62 : 58;
  doc.text(`Quotation Date: ${quotation.quotationDate}`, 14, leftY);
  doc.text(`Valid Until: ${quotation.validUntil}`, 14, leftY + 5);
  if (quotation.referenceNumber) {
    doc.text(`Ref Number: ${quotation.referenceNumber}`, 14, leftY + 10);
    leftY += 5;
  }
  if (quotation.salesperson) {
    doc.text(`Salesperson: ${quotation.salesperson}`, 14, leftY + 10);
    leftY += 5;
  }
  doc.text(`Status: ${quotation.status}`, 14, leftY + 10);
  doc.text(`Currency: ${quotation.currency}`, 14, leftY + 15);

  doc.setFont('helvetica', 'bold');
  doc.text('QUOTED TO:', 120, quotation.subject ? 62 : 58);
  doc.setFont('helvetica', 'normal');
  const custName = quotation.customerName || customer?.displayName || customer?.fullName || quotation.customerId;
  doc.text(custName, 120, (quotation.subject ? 62 : 58) + 5);
  let rightY = (quotation.subject ? 62 : 58) + 10;
  if (customer?.companyName) {
    doc.text(customer.companyName, 120, rightY);
    rightY += 5;
  }
  const emailToShow = customer?.email || quotation.customerEmail;
  if (emailToShow && !emailToShow.includes('@client.local') && !emailToShow.includes('@customer.local') && !emailToShow.includes('@season.local')) {
    doc.text(emailToShow, 120, rightY);
    rightY += 5;
  }
  const telToShow = customer?.mobile || quotation.customerMobile;
  if (telToShow && telToShow !== 'N/A') {
    doc.text(`Tel: ${telToShow}`, 120, rightY);
  }

  // Items Table
  const tableHead = [['#', 'Airline / Item', 'Flight Details & Inclusions', 'Qty', 'Rate', 'Total']];
  const tableData = (quotation.items || []).map((item: any, idx: number) => {
    const airlineInfo = [item.airlineName, item.airlineCode ? `(${item.airlineCode})` : ''].filter(Boolean).join(' ') || item.passengerName || 'Flight Option';
    
    // Collect all detail lines
    const rawLines: string[] = [];
    
    // Only add Route if it's a valid route and not baggage/inclusion/placeholder
    if (
      item.route &&
      !item.route.toLowerCase().includes('baggage') &&
      !item.route.toLowerCase().includes('online check') &&
      item.route !== 'Flight Booking' &&
      (!item.description || !item.description.includes(item.route))
    ) {
      rawLines.push(`Route: ${item.route}`);
    }

    if (item.flightNumber && (!item.description || !item.description.includes(item.flightNumber))) {
      rawLines.push(`Flight: ${item.flightNumber}`);
    }

    if (item.description) {
      item.description.split('\n').forEach((l: string) => {
        const trimmed = l.trim();
        if (trimmed) rawLines.push(trimmed);
      });
    }

    if (item.baggage && item.baggage.trim()) {
      rawLines.push(item.baggage.trim());
    }

    if (item.inclusions && item.inclusions.trim()) {
      rawLines.push(item.inclusions.trim());
    }

    // Deduplicate lines case-insensitively while preserving original casing
    const seen = new Set<string>();
    const uniqueLines: string[] = [];
    for (const line of rawLines) {
      const normalized = line.trim().toLowerCase();
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        uniqueLines.push(line.trim());
      }
    }

    if (uniqueLines.length === 0) {
      uniqueLines.push('Scheduled Flight Booking');
    }

    const unitPrice = item.rate || item.baseFare || item.total || 0;
    const itemTotal = item.total || (unitPrice * (item.quantity || 1) - (item.discount || 0));

    return [
      idx + 1,
      airlineInfo,
      uniqueLines.join('\n'),
      item.quantity || 1,
      `${quotation.currency} ${unitPrice.toLocaleString()}${item.discount ? `\n(Disc: -${item.discount})` : ''}`,
      `${quotation.currency} ${itemTotal.toLocaleString()}`,
    ];
  });

  autoTable(doc, {
    startY: Math.max(leftY + 22, rightY + 12, 85),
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
  doc.text(`Subtotal: ${quotation.currency} ${(quotation.subtotal || quotation.totalAmount).toLocaleString()}`, 130, finalY);
  if (quotation.discountAmount) doc.text(`Discount: ${quotation.currency} ${quotation.discountAmount.toLocaleString()}`, 130, finalY + 6);
  if (quotation.taxAmount) doc.text(`Taxes & Fees: ${quotation.currency} ${quotation.taxAmount.toLocaleString()}`, 130, finalY + 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Total Quoted: ${quotation.currency} ${quotation.totalAmount.toLocaleString()}`, 130, finalY + 20);

  // Bank & Payment Details
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('PAYMENT INSTRUCTIONS:', 14, finalY);
  doc.setFont('helvetica', 'normal');
  doc.text(`Bank Name: ${company.bankDetails?.bankName || 'N/A'}`, 14, finalY + 6);
  doc.text(`Account Name: ${company.bankDetails?.accountName || 'N/A'}`, 14, finalY + 12);
  doc.text(`Account Number: ${company.bankDetails?.accountNumber || 'N/A'}`, 14, finalY + 18);
  if (company.bankDetails?.swiftCode) doc.text(`SWIFT / IBAN: ${company.bankDetails.swiftCode}`, 14, finalY + 24);

  // Terms & Footer
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text(`Terms: ${quotation.terms || company.termsAndConditions || 'Quotation valid as indicated.'}`, 14, finalY + 45);
  doc.text(company.footerText || 'Thank you for choosing Season Travels.', 14, finalY + 50);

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
