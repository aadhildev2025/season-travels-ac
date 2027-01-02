import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { withBasePath } from './client-api';
import { getAirlineLogoUrl } from './countries';
import {
  SEASON_TRAVELS_LOGO_BASE64,
  SEASON_TRAVELS_FOOTER_BASE64,
  TURKISH_AIRLINES_LOGO_BASE64,
  AIRLINE_LOGOS_PRESET
} from './pdf-assets';

// ---------------------------------------------------------
// PNR Extraction Helper
// ---------------------------------------------------------
export function extractPNR(primaryDoc: any, fallbackDoc?: any): string {
  // 1. Direct fields (bookingReference takes precedence over legacy pnr when explicitly edited)
  const candidates = [
    primaryDoc?.bookingReference,
    primaryDoc?.pnr,
    primaryDoc?.referenceNumber,
    fallbackDoc?.bookingReference,
    fallbackDoc?.pnr,
    fallbackDoc?.referenceNumber,
  ];
  for (const c of candidates) {
    if (typeof c === 'string') {
      const trimmed = c.trim().toUpperCase();
      if (trimmed && trimmed !== '-' && trimmed !== 'N/A' && trimmed !== 'NULL' && trimmed !== 'UNDEFINED') {
        const m = trimmed.match(/(?:PNR|BOOKING|REF|LOCATOR)[\s:#-]*([A-Z0-9]{5,8})\b/i);
        if (m) return m[1].toUpperCase();
        return trimmed;
      }
    }
  }

  // 2. Check items in both docs
  const allItems = [...(primaryDoc?.items || []), ...(fallbackDoc?.items || [])];
  for (const it of allItems) {
    if (it?.pnr && typeof it.pnr === 'string' && it.pnr.trim()) {
      return it.pnr.trim().toUpperCase();
    }
    if (it?.bookingReference && typeof it.bookingReference === 'string' && it.bookingReference.trim()) {
      return it.bookingReference.trim().toUpperCase();
    }
    const text = `${it?.description || ''} ${it?.notes || ''}`;
    const m = text.match(/(?:PNR|BOOKING|REF|LOCATOR)[\s:#-]*([A-Z0-9]{5,8})\b/i);
    if (m) return m[1].toUpperCase();
  }

  // 3. Check subject/notes
  const fullText = `${primaryDoc?.subject || ''} ${primaryDoc?.notes || ''} ${fallbackDoc?.subject || ''} ${fallbackDoc?.notes || ''}`;
  const sm = fullText.match(/(?:PNR|BOOKING|REF|LOCATOR)[\s:#-]*([A-Z0-9]{5,8})\b/i);
  if (sm) return sm[1].toUpperCase();

  // 4. Scan item descriptions for standard 6-char PNR codes
  for (const it of allItems) {
    const desc = it?.description || '';
    const codes = desc.match(/\b([A-Z0-9]{6})\b/g);
    if (codes) {
      const blacklist = ['FLIGHT', 'TICKET', 'ADULTS', 'PERSON', 'SECTOR', 'RETURN', 'DIRECT', 'TRAVEL', 'SYSTEM', 'SEASON', 'SWEDEN', 'EUROPE', 'CLIENT', 'AGENCY'];
      const valid = codes.find((c: string) => !blacklist.includes(c.toUpperCase()) && /[A-Z]/.test(c));
      if (valid) return valid.toUpperCase();
    }
  }

  return '-';
}

export const FLIGHT_REGEX = /^\s*(?:(\d+)\s+)?([A-Z0-9]{2})\s*(\d{1,4})\s+([0-9]{1,2}[A-Z]{3})\s+([A-Z]{3}\s*[-/]?\s*[A-Z]{3})\s+([0-9]{2}:?[0-9]{2})\s+([0-9]{2}:?[0-9]{2}(?:\+\d)?)/i;

function getPdfImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  const lower = (dataUrl || '').toLowerCase();
  if (lower.includes('image/jpeg') || lower.includes('image/jpg')) return 'JPEG';
  if (lower.includes('image/webp')) return 'WEBP';
  return 'PNG';
}

const resolvedLogoPromiseCache = new Map<string, Promise<string | null>>();

async function fetchWithTimeout(url: string, timeoutMs = 3500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveAirlineLogo(item: any): Promise<string | null> {
  const rawName = String(item?.airlineName || item?.itemName || '').trim().toUpperCase();
  const firstTok = rawName.split(/\s+/)[0] || '';
  const code = String(item?.airlineCode || (/^[A-Z0-9]{2}$/.test(firstTok) ? firstTok : '')).trim().toUpperCase();
  const bundledFallback = code ? getAirlineLogoUrl(code) : '';
  const customLogo = (item?.imageUrl || item?.logoUrl || '').trim() || bundledFallback;
  if (!customLogo) return null;

  if (customLogo.startsWith('data:image')) {
    return customLogo;
  }

  const tryFetchDataUrl = async (url: string): Promise<string | null> => {
    if (!url || !(url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/'))) return null;
    const cached = resolvedLogoPromiseCache.get(url);
    if (cached) return cached;

    const promise = (async () => {
      try {
        if (typeof window !== 'undefined') {
          const res = await fetchWithTimeout(url, 3500);
          if (res.ok) {
            const blob = await res.blob();
            return await new Promise<string | null>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result as string);
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(blob);
            });
          }
        } else {
          const res = await fetchWithTimeout(url, 3500);
          if (res.ok) {
            const arrayBuffer = await res.arrayBuffer();
            const base64 = Buffer.from(arrayBuffer).toString('base64');
            const contentType = res.headers.get('content-type') || 'image/png';
            return `data:${contentType};base64,${base64}`;
          }
        }
      } catch {}
      return null;
    })();

    resolvedLogoPromiseCache.set(url, promise);
    const result = await promise;
    if (!result) resolvedLogoPromiseCache.delete(url);
    return result;
  };

  const primary = await tryFetchDataUrl(customLogo);
  if (primary) return primary;
  if (bundledFallback && bundledFallback !== customLogo) {
    return tryFetchDataUrl(bundledFallback);
  }
  return null;
}

function createFitPdf(options?: any) {
  const doc = options ? new jsPDF(options) : new jsPDF();
  doc.setDisplayMode('100%', 'single');
  return doc;
}

export function formatFlightItems(rawItems: any[]) {
  return (rawItems || []).map((item: any, idx: number) => {
    const airlineCode = (
      item.airlineCode ||
      (item.flightNumber ? item.flightNumber.slice(0, 2) : '') ||
      (item.description ? item.description.match(/\b([A-Z0-9]{2})\s*\d{3,4}\b/)?.[1] : '') ||
      ''
    ).toUpperCase();

    const rawItemName = (item.airlineName || item.itemName || '').toUpperCase().trim();
    const title = rawItemName || (airlineCode ? `${airlineCode} ADULT` : (item.route || 'ITEM').toUpperCase().trim());

    const rawDescLines = item.description ? String(item.description).split('\n').map((l: string) => l.trim()) : [];
    while (rawDescLines.length > 0 && rawDescLines[0] === '') rawDescLines.shift();
    while (rawDescLines.length > 0 && rawDescLines[rawDescLines.length - 1] === '') rawDescLines.pop();
    const descLines = rawDescLines.filter(Boolean);

    const hasCustomDescription = descLines.length > 0;
    const isInfantOrChild = /\b(infant|infad|child|chd|inf)\b/i.test(title);
    const hasBaggage = descLines.some((l) => /baggage/i.test(l));
    const hasInclusions = descLines.some((l) => /check\s*in|seat/i.test(l));

    const extraLines: string[] = [];
    if (!hasCustomDescription && !isInfantOrChild) {
      if (!hasBaggage && item.baggage && item.baggage.trim()) {
        let b = item.baggage.trim().replace(/^baggage\s*:?\s*/i, '').replace(/^\*+|\*+$/g, '').trim();
        extraLines.push(`Baggage ** ${b} **`);
      }
      if (!hasInclusions && item.inclusions && item.inclusions.trim()) {
        let inc = item.inclusions.trim().replace(/^\*+|\*+$/g, '').trim();
        extraLines.push(`**${inc.toUpperCase()}**`);
      }
    }

    const orderedLines: string[] = [...rawDescLines];
    if (extraLines.length > 0) {
      if (orderedLines.length > 0) orderedLines.push('');
      orderedLines.push(...extraLines);
    }

    const fullTextParts = [title, ...orderedLines];

    const unitPrice = item.rate || item.baseFare || item.unitPrice || item.total || 0;
    const qty = item.quantity || 1;
    const amount = item.total || unitPrice * qty;

    return {
      idx: idx + 1,
      title,
      flightLines: orderedLines,
      bagAndIncLines: [] as string[],
      fullText: fullTextParts.join('\n'),
      qty: Number(qty).toFixed(2),
      rate: Number(unitPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      amount: Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    };
  });
}

function drawConfiguredFooter(
  doc: jsPDF,
  company: any,
  variant: 'invoice' | 'quotation' | 'bill' | 'creditNote'
) {
  const pdfSettings = company?.pdfSettings || {};
  const templateKey = variant === 'invoice' || variant === 'quotation' ? 'sales' : variant;
  const tpl = pdfSettings.footerTemplates?.[templateKey];

  if (tpl && tpl.mode === 'CUSTOM' && Array.isArray(tpl.items)) {
    doc.setDrawColor(215, 220, 228);
    doc.setLineWidth(0.35);
    doc.line(14, 268.5, 196, 268.5);

    const stripX = 14;
    const stripY = 272;
    const stripW = 182;
    const stripH = 18;

    tpl.items.forEach((item: any) => {
      const ix = stripX + ((Number(item.x) || 0) / 100) * stripW;
      const iy = stripY + ((Number(item.y) || 0) / 100) * stripH;

      if (item.type === 'IMAGE' && item.src) {
        const imgH = Math.max(4, Math.min(18, Number(item.height) || 9));
        let imgW = imgH * 2;
        try {
          const p = doc.getImageProperties(item.src);
          const ratio = p.width && p.height ? p.width / p.height : 2;
          imgW = Math.min(70, imgH * ratio);
        } catch {}
        try {
          doc.addImage(item.src, getPdfImageFormat(item.src), Math.min(196 - imgW, Math.max(14, ix)), Math.min(290 - imgH, iy), imgW, imgH, undefined, 'NONE');
        } catch {}
      } else if (item.type === 'TEXT' && item.text) {
        const fSize = Math.max(6, Math.min(14, Number(item.fontSize) || 8.5));
        doc.setFont('helvetica', item.bold ? 'bold' : 'normal');
        doc.setFontSize(fSize);
        const hex = String(item.color || '#1e293b').replace('#', '');
        if (/^[0-9a-fA-F]{6}$/.test(hex)) {
          doc.setTextColor(
            parseInt(hex.slice(0, 2), 16),
            parseInt(hex.slice(2, 4), 16),
            parseInt(hex.slice(4, 6), 16)
          );
        } else {
          doc.setTextColor(30, 41, 59);
        }
        const lines = String(item.text).split('\n').slice(0, 3);
        doc.text(lines, Math.min(196, Math.max(14, ix)), Math.min(288, iy + fSize * 0.35), {
          align: item.align === 'center' ? 'center' : item.align === 'right' ? 'right' : 'left',
        });
      }
    });
    return;
  }

  // Legacy fallback if footerMode was saved without footerTemplates
  const mode: string = pdfSettings.footerMode || 'DEFAULT';
  const images: string[] = Array.isArray(pdfSettings.footerImages) ? pdfSettings.footerImages.filter(Boolean) : [];
  const customText: string = String(pdfSettings.footerText || pdfSettings.footerNotes || '').trim();

  if (
    (variant === 'invoice' || variant === 'quotation') &&
    (mode === 'TEXT' || ((mode === 'IMAGES' || mode === 'IMAGES_TEXT') && images.length > 0))
  ) {
    doc.setDrawColor(215, 220, 228);
    doc.setLineWidth(0.35);
    doc.line(14, 268.5, 196, 268.5);

    if (variant === 'invoice' || variant === 'quotation') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120, 128, 140);
      doc.text(`Page ${doc.getNumberOfPages()}`, 196, 272.5, { align: 'right' });
    }

    if ((mode === 'IMAGES' || mode === 'IMAGES_TEXT') && images.length > 0) {
      const targetH = mode === 'IMAGES_TEXT' && customText ? 8.5 : 11;
      const gap = 6;
      const dims = images.map((src) => {
        try {
          const p = doc.getImageProperties(src);
          const ratio = p.width && p.height ? p.width / p.height : 2.5;
          return { src, w: Math.min(42, targetH * ratio), h: targetH };
        } catch {
          return { src, w: 22, h: targetH };
        }
      });
      const totalW = dims.reduce((s, d) => s + d.w, 0) + gap * Math.max(0, dims.length - 1);
      let curX = Math.max(14, (210 - totalW) / 2);
      const imgY = mode === 'IMAGES_TEXT' && customText ? 271.5 : 274;
      dims.forEach((d) => {
        try {
          doc.addImage(d.src, 'PNG', curX, imgY, d.w, d.h, undefined, 'NONE');
        } catch {}
        curX += d.w + gap;
      });
    }

    if ((mode === 'TEXT' || mode === 'IMAGES_TEXT') && customText) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      const textY = mode === 'IMAGES_TEXT' && images.length > 0 ? 284 : 278;
      const lines = doc.splitTextToSize(customText, 180).slice(0, 2);
      doc.text(lines, 105, textY, { align: 'center' });
    }
    return;
  }

  // Default fallback per document type
  if (variant === 'bill') {
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.35);
    doc.line(14, 272, 196, 272);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text('WWW.SEASONTRAVELS.COM', 105, 280, { align: 'center' });
    return;
  }

  if (variant === 'creditNote') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(70, 80, 95);
    doc.text('WWW.SEASONTRAVELS.COM', 105, 285, { align: 'center' });
    return;
  }

  // Default branded strip for Invoice & Quotation
  doc.setDrawColor(215, 220, 228);
  doc.setLineWidth(0.35);
  doc.line(14, 268.5, 196, 268.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 128, 140);
  doc.text(`Page ${doc.getNumberOfPages()}`, 196, 272.8, { align: 'right' });

  try {
    const fProps = doc.getImageProperties(SEASON_TRAVELS_FOOTER_BASE64);
    const fRatio = fProps.width && fProps.height ? fProps.width / fProps.height : (182 / 11.14);
    const fWidth = 182;
    const fHeight = Math.min(14.5, fWidth / fRatio);
    doc.addImage(SEASON_TRAVELS_FOOTER_BASE64, 'PNG', 14, 275, fWidth, fHeight, undefined, 'NONE');
  } catch {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text('6759-456111611  •  Handelsbanken  •  BG 5200-1310', 105, 279, { align: 'center' });
    doc.text('WWW.SEASONTRAVELS.COM', 105, 284, { align: 'center' });
  }
}

export async function generateInvoicePDF(
  invoice: any,
  company: any,
  customer: any,
  quotation?: any,
  payments?: any[],
  options?: { existingDoc?: jsPDF }
) {
  const doc = options?.existingDoc ? options.existingDoc : createFitPdf();
  if (options?.existingDoc) {
    doc.addPage();
  }
  const currency = invoice.currency || quotation?.currency || company?.defaultCurrency || 'SEK';

  // Choose the most informative item list
  const rawItems = (invoice.items && invoice.items.length > 0 && invoice.items[0].description)
    ? invoice.items
    : (quotation?.items && quotation.items.length > 0)
      ? quotation.items
      : (invoice.items || []);

  const processedItems = formatFlightItems(rawItems);

  // Pre-resolve all airline logos in parallel
  const itemLogos: (string | null)[] = await Promise.all(
    rawItems.map((item: any) => resolveAirlineLogo(item))
  );

  // 1. Header: Season Travels Logo & Company Subheader OR Full A4 Letterhead
  const pdfSettings = company?.pdfSettings || {};
  const useLetterhead = Boolean(pdfSettings.letterheadUrl && (pdfSettings.useLetterhead !== false));
  const contentTopMargin = Number(pdfSettings.contentTopMargin) || 58;

  if (useLetterhead && pdfSettings.letterheadUrl) {
    try {
      const isPng = pdfSettings.letterheadUrl.startsWith('data:image/png') || pdfSettings.letterheadUrl.toLowerCase().endsWith('.png');
      doc.addImage(pdfSettings.letterheadUrl, isPng ? 'PNG' : 'JPEG', 0, 0, 210, 297);
    } catch (e) {
      console.error('Failed to draw custom A4 letterhead background:', e);
    }
  } else {
    // Standard Season Travels logo dimensions on A4: 56mm x 9.1mm, positioned at x: 14mm, y: 12mm
    let logoWidth = 56;
    if (pdfSettings.logoWidth) {
      const w = Number(pdfSettings.logoWidth);
      if (w > 0) {
        // If stored as percentage (<= 45%), convert to mm: (w / 100) * 210
        logoWidth = w <= 45 ? (w / 100) * 210 : w;
      }
    }
    const logoHeight = Number(pdfSettings.logoHeight) || (logoWidth * (9.1 / 56));

    let logoX = 14;
    if (typeof pdfSettings.logoX === 'number' && !isNaN(pdfSettings.logoX)) {
      const rawX = pdfSettings.logoX;
      logoX = rawX <= 100 ? (rawX / 100) * 210 : rawX;
    }

    let logoY = 12;
    if (typeof pdfSettings.logoY === 'number' && !isNaN(pdfSettings.logoY)) {
      const rawY = pdfSettings.logoY;
      logoY = rawY <= 100 ? (rawY / 100) * 297 : rawY;
    }

    if (pdfSettings.logoAlignment === 'center') {
      logoX = (210 - logoWidth) / 2;
    } else if (pdfSettings.logoAlignment === 'right') {
      logoX = 196 - logoWidth;
    }

    const logoSrc = pdfSettings.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64;
    if (logoSrc) {
      try {
        doc.addImage(logoSrc, 'PNG', logoX, logoY, logoWidth, logoHeight);
      } catch {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(18);
        doc.setTextColor(220, 38, 38);
        doc.text('SEASON TRAVELS', logoX, logoY + 8);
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
  }

  // 2. Header Right: INVOICE Title, ORDER NO & Balance Due
  let headerRightY = useLetterhead ? Math.max(14, contentTopMargin - 26) : 21;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(14, 56, 122); // Royal navy blue
  const invTitle = (!pdfSettings.invoiceTitle || ['TAX INVOICE', 'INVOICE'].includes(pdfSettings.invoiceTitle.trim().toUpperCase()))
    ? 'RECEIPT'
    : pdfSettings.invoiceTitle;
  doc.text(invTitle, 196, headerRightY, { align: 'right' });

  // ORDER NO : SVE02142
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const orderNo = invoice.invoiceNumber ? invoice.invoiceNumber.replace(/^#\s*/, '') : 'SVE02142';
  doc.text(`ORDER NO : ${orderNo}`, 196, headerRightY + 6.5, { align: 'right' });

  // Balance Due header text & amount
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(90, 90, 90);
  doc.text('Balance Due', 196, headerRightY + 13, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  const balDue = Number(invoice.outstandingAmount ?? (invoice.totalAmount - (invoice.paidAmount || 0)));
  doc.text(`${currency}${balDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 196, headerRightY + 18, { align: 'right' });

  // Green PAID Badge Stamp if invoice is paid, else Red DRAFT Badge Stamp before payment is recorded
  const isPaid = invoice.paymentStatus === 'PAID' || balDue <= 0 || (Number(invoice.paidAmount || 0) >= Number(invoice.totalAmount || 0) && Number(invoice.totalAmount || 0) > 0);
  const hasNoPayment = Number(invoice.paidAmount || 0) <= 0;
  if (isPaid) {
    const paidBoxX = 96.5;
    const paidBoxY = 15;
    const paidBoxW = 19;
    const paidBoxH = 7.5;
    doc.setDrawColor(46, 125, 50); // Forest green
    doc.setLineWidth(0.5);
    doc.rect(paidBoxX, paidBoxY, paidBoxW, paidBoxH, 'S');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(46, 125, 50);
    doc.text('PAID', paidBoxX + paidBoxW / 2, paidBoxY + 5.3, { align: 'center' });
  } else if (hasNoPayment || invoice.paymentStatus === 'DRAFT') {
    const draftBoxX = 95.5;
    const draftBoxY = 15;
    const draftBoxW = 21;
    const draftBoxH = 7.5;
    doc.setDrawColor(220, 38, 38); // Crimson red
    doc.setLineWidth(0.5);
    doc.rect(draftBoxX, draftBoxY, draftBoxW, draftBoxH, 'S');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(220, 38, 38);
    doc.text('DRAFT', draftBoxX + draftBoxW / 2, draftBoxY + 5.3, { align: 'center' });
  }

  // 3. Middle Section: Bill To (Left) & Meta (Right)
  let leftY = useLetterhead ? contentTopMargin : 54;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 100, 100);
  doc.text('Bill To', 14, leftY);

  leftY += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const rawCustName = customer?.displayName || customer?.fullName || invoice.customerName || quotation?.customerName || invoice.customerId || 'Customer';
  doc.text(rawCustName.toUpperCase(), 14, leftY);

  leftY += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(40, 40, 40);

  const emailToShow = customer?.email || invoice.customerEmail || quotation?.customerEmail;
  if (emailToShow && !emailToShow.includes('@client.local') && !emailToShow.includes('@customer.local') && !emailToShow.includes('@season.local')) {
    doc.text(emailToShow, 14, leftY);
    leftY += 4;
  }

  const phoneToShow = customer?.mobile || customer?.phone || invoice.customerMobile || quotation?.customerMobile;
  if (phoneToShow && phoneToShow !== 'N/A') {
    doc.text(phoneToShow, 14, leftY);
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
  const rawSubj = (invoice.subject || quotation?.subject || 'COPENHAGEN/COLOMBO/QATAR AIR').toUpperCase();
  doc.text(rawSubj, 14, leftY);

  // Right Meta: DATE, SALES PERSON
  let rightY = useLetterhead ? contentTopMargin : 54;
  const salesPerson = invoice.salesperson || quotation?.salesperson || 'Sheron';
  const bookingPnr = extractPNR(invoice, quotation);

  const invStatusLabel =
    invoice.paymentStatus === 'CREDIT'
      ? 'CREDIT'
      : invoice.paymentStatus === 'PAID' || Number(invoice.outstandingAmount) <= 0 || invoice.quotePaymentStatus === 'PAID'
      ? 'PAID'
      : invoice.quotePaymentStatus === 'HOLD'
      ? 'HOLD'
      : invoice.quotePaymentStatus === 'REFUND_PROCESS'
      ? 'REFUND PROCESS'
      : invoice.quotePaymentStatus === 'OPEN_TICKET'
      ? 'OPEN TICKET'
      : invoice.quotePaymentStatus === 'PARTLY_PAID' || invoice.paymentStatus === 'PARTIALLY_PAID' || (Number(invoice.paidAmount) > 0 && Number(invoice.outstandingAmount) > 0)
      ? 'PARTLY PAID'
      : 'DUE';

  const metaLabels = [
    { label: 'CUSTOMER ID :', val: customer?.customerId || invoice.customerId || '-' },
    { label: 'DATE :', val: invoice.invoiceDate || new Date().toISOString().slice(0, 10) },
    { label: 'BOOKING RF. :', val: bookingPnr },
    { label: 'SALES PERSON :', val: salesPerson },
    { label: 'STATUS :', val: invStatusLabel },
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

  // 4. Items Table
  const tableHead = [['#', 'BOOKING & DESCRIPTION', 'QTY', 'RATE', 'AMOUNT']];
  const tableData = processedItems.map((p: any) => [p.idx, p.fullText, p.qty, p.rate, p.amount]);

  autoTable(doc, {
    startY: Math.max(leftY + 3, rightY + 1, 76),
    margin: { left: 14, right: 14, bottom: 32 },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    head: tableHead,
    body: tableData,
    theme: 'plain',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      font: 'helvetica',
      fontStyle: 'normal',
      fontSize: 8.5,
      cellPadding: { top: 2, bottom: 2, left: 2, right: 2 },
      minCellHeight: 7,
    },
    bodyStyles: {
      minCellHeight: 15,
    },
    styles: {
      font: 'helvetica',
      fontStyle: 'normal',
      fontSize: 9.5,
      textColor: [30, 30, 30],
      cellPadding: { top: 3, bottom: 3, left: 2, right: 2 },
      overflow: 'linebreak',
      valign: 'top',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center', cellPadding: { top: 2.5, bottom: 2.5, left: 1, right: 1 } },
      1: {
        cellWidth: 107,
        halign: 'left',
        cellPadding: { top: 3, bottom: 3, left: 15, right: 2 },
      },
      2: { cellWidth: 15, halign: 'right' },
      3: { cellWidth: 25, halign: 'right' },
      4: { cellWidth: 27, halign: 'right' },
    },
    didParseCell: (data: any) => {
      if (data.section === 'head') {
        if (data.column.index === 0) data.cell.styles.halign = 'center';
        if (data.column.index >= 2) data.cell.styles.halign = 'right';
      }
    },
    willDrawCell: (data: any) => {
      if (data.column.index === 1 && data.section === 'body') {
        data.cell.text = [];
      }
    },
    didDrawCell: (data: any) => {
      if (data.column.index === 1 && data.section === 'body') {
        const itemInfo = processedItems[data.row.index];
        const logo = itemLogos[data.row.index];
        const logoBoxSize = 13;
        const logoX = data.cell.x - 0.5;
        const logoY = data.cell.y + 1.5;

        if (logo && logo.startsWith('data:image')) {
          try {
            const props = doc.getImageProperties(logo);
            const ratio = props.width && props.height ? props.width / props.height : 1;
            let drawW = logoBoxSize;
            let drawH = logoBoxSize;
            if (ratio > 1) {
              drawH = logoBoxSize / ratio;
            } else if (ratio < 1) {
              drawW = logoBoxSize * ratio;
            }
            const offsetY = logoY + (logoBoxSize - drawH) / 2;
            doc.addImage(logo, getPdfImageFormat(logo), logoX, offsetY, drawW, drawH);
          } catch {
            doc.setFillColor(200, 16, 46);
            doc.circle(logoX + 6.5, logoY + 6.5, 6.5, 'F');
          }
        }

        const textX = data.cell.x + 14.5;
        let curY = data.cell.y + 6.0;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(20, 20, 20);
        doc.text(itemInfo.title, textX, curY);
        curY += 4.5;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 30, 30);

        itemInfo.flightLines.forEach((fl: string, fIdx: number) => {
          if (!fl) {
            curY += 2.2;
            return;
          }
          const m = fl.match(FLIGHT_REGEX);
          if (m) {
            const segNum = m[1] || (fIdx + 1).toString();
            const flightCode = `${m[2].toUpperCase()} ${m[3]}`;
            const dateStr = m[4].toUpperCase();
            const routeStr = m[5].replace(/[\s\-/]/g, '').toUpperCase();
            const depStr = m[6].replace(':', '');
            const arrStr = m[7].replace(':', '');

            doc.text(segNum, textX + 0, curY);
            doc.text(flightCode, textX + 5, curY);
            doc.text(dateStr, textX + 24, curY);
            doc.text(routeStr, textX + 40, curY);
            doc.text(depStr, textX + 58, curY);
            doc.text(arrStr, textX + 72, curY);
            curY += 4.5;
          } else {
            const wrapped = doc.splitTextToSize(fl, 96);
            doc.text(wrapped, textX, curY);
            curY += wrapped.length * 4.3;
          }
        });

        if (itemInfo.bagAndIncLines.length > 0) {
          curY += 2.0;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9.2);
          doc.setTextColor(45, 45, 45);
          itemInfo.bagAndIncLines.forEach((bl: string) => {
            doc.text(bl, textX, curY);
            curY += 4.3;
          });
        }
      }

      if (data.section === 'body') {
        doc.setDrawColor(215, 215, 215);
        doc.setLineWidth(0.35);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
    },
  });

  let finalY = (doc as any).lastAutoTable.finalY + 3;
  if (finalY > 218) {
    doc.addPage();
    finalY = 20;
  }

  // 5. Notes (Left) & Totals (Right)
  // Left: Notes (blank when DRAFT)
  const isDraftInvoice = invoice.status === 'DRAFT' || invoice.paymentStatus === 'DRAFT';
  const notesY = finalY + 5;
  let nY = notesY + 4.5;
  if (!isDraftInvoice) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(20, 20, 20);
    doc.text('Notes', 14, notesY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.0);
    doc.setTextColor(50, 50, 50);

    const notesLines: string[] = [];
    if (payments && payments.length > 0) {
      payments.forEach((p: any) => {
        const pDate = p.paymentDate || p.createdAt || invoice.invoiceDate;
        const d = new Date(pDate);
        const dStr = isNaN(d.getTime()) ? String(pDate) : d.toISOString().split('T')[0];
        const pCurr = p.currency || currency;
        const pAmtStr = Number(p.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const methodStr = p.paymentMethod ? ` [${String(p.paymentMethod).replace(/_/g, ' ')}]` : '';
        notesLines.push(`${dStr} - Paid ${pCurr} ${pAmtStr}${methodStr}`);
        const targetCurr = p.baseCurrency || company?.defaultCurrency || 'SEK';
        if (p.currency && p.currency !== targetCurr && p.baseAmount) {
          notesLines.push(
            `  (${targetCurr} ${Number(p.baseAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })} | Rate: 1 ${p.currency} = ${Number(p.exchangeRate).toFixed(2)} ${targetCurr})`
          );
        }
      });
    } else if (invoice.paidAmount > 0) {
      const d = new Date(invoice.invoiceDate);
      const dStr = isNaN(d.getTime()) ? String(invoice.invoiceDate || '-') : d.toISOString().split('T')[0];
      const pAmtStr = Number(invoice.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      notesLines.push(`${dStr} - Paid ${currency} ${pAmtStr}`);
    }

    if (invoice.notes) {
      invoice.notes.split('\n').forEach((n: string) => {
        const tr = n.trim();
        if (tr && !notesLines.includes(tr)) notesLines.push(tr);
      });
    } else if (quotation?.notes && notesLines.length === 0) {
      quotation.notes.split('\n').forEach((n: string) => {
        const tr = n.trim();
        if (tr && !notesLines.includes(tr)) notesLines.push(tr);
      });
    }

    notesLines.forEach((nl) => {
      doc.text(nl, 14, nY);
      nY += 4.0;
    });
  }

  // Right: Totals (Sub Total Tax Inclusive, Total, Payment Made, Balance Due)
  // Sub Total (Tax Inclusive)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  doc.text('Sub Total', 155, finalY + 4, { align: 'right' });
  doc.setFontSize(7.2);
  doc.setTextColor(120, 120, 120);
  doc.text('(Tax Inclusive)', 155, finalY + 7.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${Number(invoice.subtotal || invoice.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    194,
    finalY + 5,
    { align: 'right' }
  );

  // Total
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Total', 155, finalY + 12.5, { align: 'right' });
  doc.text(
    `${currency}${Number(invoice.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    194,
    finalY + 12.5,
    { align: 'right' }
  );

  // Payment Made (in red)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(50, 50, 50);
  doc.text('Payment Made', 155, finalY + 18.5, { align: 'right' });

  const paidAmt = Number(invoice.paidAmount || 0);
  doc.setTextColor(220, 38, 38); // Crimson red for (-) payment
  doc.text(
    `(-) ${paidAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    194,
    finalY + 18.5,
    { align: 'right' }
  );

  // Balance Due (with light gray highlight box)
  const totalBoxY = finalY + 23;
  doc.setFillColor(245, 245, 245);
  doc.rect(105, totalBoxY, 91, 8.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Balance Due', 155, totalBoxY + 5.8, { align: 'right' });
  doc.text(
    `${currency}${balDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    194,
    totalBoxY + 5.8,
    { align: 'right' }
  );

  // 6. Terms & Conditions (only from branch PDF settings)
  const isInvMultiPage = doc.getNumberOfPages() > 1;
  let termsY = isInvMultiPage ? Math.max(totalBoxY + 12, nY + 6) : Math.max(totalBoxY + 16, nY + 4, 226);
  const rawTerms = company?.pdfSettings?.invoiceTerms || '';
  if (rawTerms.trim()) {
    const termsLines = rawTerms.split('\n').map((l: string) => l.trim()).filter(Boolean);
    if (termsY + termsLines.length * 4 > 266) {
      doc.addPage();
      termsY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(20, 20, 20);
    doc.text('TERMS & CONDITIONS', 14, termsY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(45, 45, 45);
    let tY = termsY + 4.8;
    termsLines.forEach((tl: string) => {
      doc.text(tl, 14, tY);
      tY += 4.0;
    });
  }

  // 7. Footer (Pinned at bottom - only drawn if not using custom pre-designed letterhead)
  if (!useLetterhead) {
    drawConfiguredFooter(doc, company, 'invoice');
  }

  return doc;
}

export async function generateBillPDF(bill: any, company?: any, options?: { download?: boolean; existingDoc?: jsPDF }) {
  const doc = options?.existingDoc ? options.existingDoc : createFitPdf();
  if (options?.existingDoc) {
    doc.addPage();
  }
  const currency = bill.currency || company?.defaultCurrency || 'SEK';
  const billTotal = Number(bill.totalAmount) || 0;
  const billPaid = bill.status === 'PAID' ? billTotal : (Number(bill.paidAmount) || 0);
  const balanceDue = Math.max(0, billTotal - billPaid);
  const isPaid = bill.status === 'PAID' || balanceDue <= 0;

  const billItems = Array.isArray(bill.items) ? bill.items : [];
  const itemLogos: (string | null)[] = await Promise.all(
    billItems.map((it: any) =>
      resolveAirlineLogo({
        ...it,
        airlineName: it.airlineName || it.itemName || String(it.description || '').split('\n')[0],
      })
    )
  );

  const pdfSettings = company?.pdfSettings || {};
  const useLetterhead = Boolean(pdfSettings.letterheadUrl && (pdfSettings.useLetterhead !== false));
  const contentTopMargin = Number(pdfSettings.contentTopMargin) || 58;

  if (useLetterhead && pdfSettings.letterheadUrl) {
    try {
      const isPng = pdfSettings.letterheadUrl.startsWith('data:image/png') || pdfSettings.letterheadUrl.toLowerCase().endsWith('.png');
      doc.addImage(pdfSettings.letterheadUrl, isPng ? 'PNG' : 'JPEG', 0, 0, 210, 297);
    } catch (e) {
      console.error('Failed to draw custom A4 letterhead background:', e);
    }
  } else {
    let logoWidth = 56;
    if (pdfSettings.logoWidth) {
      const w = Number(pdfSettings.logoWidth);
      if (w > 0) logoWidth = w <= 45 ? (w / 100) * 210 : w;
    }
    const logoHeight = Number(pdfSettings.logoHeight) || (logoWidth * (9.1 / 56));

    let logoX = 14;
    if (typeof pdfSettings.logoX === 'number' && !isNaN(pdfSettings.logoX)) {
      const rawX = pdfSettings.logoX;
      logoX = rawX <= 100 ? (rawX / 100) * 210 : rawX;
    }

    let logoY = 12;
    if (typeof pdfSettings.logoY === 'number' && !isNaN(pdfSettings.logoY)) {
      const rawY = pdfSettings.logoY;
      logoY = rawY <= 100 ? (rawY / 100) * 297 : rawY;
    }

    if (pdfSettings.logoAlignment === 'center') logoX = (210 - logoWidth) / 2;
    else if (pdfSettings.logoAlignment === 'right') logoX = 196 - logoWidth;

    const logoSrc = pdfSettings.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64;
    if (logoSrc) {
      try {
        doc.addImage(logoSrc, getPdfImageFormat(logoSrc), logoX, logoY, logoWidth, logoHeight);
      } catch {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.setTextColor(220, 38, 38);
        doc.text((company?.name || 'SEASON TRAVELS').toUpperCase(), logoX, logoY + 8);
      }
    }

    // --- Left: Company Details under logo ---
    let leftY = 26;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text((company?.name || 'Season Travels').toUpperCase(), 14, leftY);
    leftY += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(90, 90, 90);
    if (company?.address) { doc.text(company.address, 14, leftY); leftY += 4; }
    if (company?.country) { doc.text(company.country, 14, leftY); leftY += 4; }
    if (company?.phone) { doc.text(company.phone, 14, leftY); leftY += 4; }
    if (company?.email) { doc.text(company.email, 14, leftY); leftY += 4; }
  }

  // Top-Middle Green PAID Box Stamp (matching Paid Invoice)
  if (isPaid) {
    const paidBoxX = 96.5;
    const paidBoxY = useLetterhead ? Math.max(12, contentTopMargin - 30) : 15;
    const paidBoxW = 19;
    const paidBoxH = 7.5;
    doc.setDrawColor(46, 125, 50);
    doc.setLineWidth(0.5);
    doc.rect(paidBoxX, paidBoxY, paidBoxW, paidBoxH, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(46, 125, 50);
    doc.text('PAID', paidBoxX + paidBoxW / 2, paidBoxY + 5.3, { align: 'center' });
  }

  // --- Right: Bill Title + Number + Balance ---
  const rightHeaderTop = useLetterhead ? Math.max(18, contentTopMargin - 24) : 26;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(22);
  doc.setTextColor(15, 23, 42);
  doc.text('Bill', 196, rightHeaderTop, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(`Order# ${bill.orderNumber || '-'}`, 196, rightHeaderTop + 7, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(90, 90, 90);
  doc.text('Balance Due', 196, rightHeaderTop + 15, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`${currency}${balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 196, rightHeaderTop + 21, { align: 'right' });

  const sectionStartY = useLetterhead ? Math.max(contentTopMargin + 4, rightHeaderTop + 28) : 56;

  // --- Bill From + Meta ---
  let metaY = sectionStartY + 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(130, 130, 130);
  doc.text('Bill From', 14, metaY);
  metaY += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text((bill.vendorName || 'Vendor').toUpperCase(), 14, metaY);

  const metaDates = [
    { label: 'Booking Ref :', val: bill.bookingReference || bill.pnr || '-' },
    { label: 'Vendor Bill :', val: bill.billNumber || '-' },
    { label: 'Bill Date :', val: bill.billDate || '-' },
    { label: 'DueDate :', val: bill.dueDate || bill.billDate || '-' },
    { label: 'Terms :', val: 'Due On Receipt' },
  ];
  let datesY = sectionStartY + 7;
  metaDates.forEach((m) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.text(m.label, 120, datesY);
    doc.setTextColor(15, 23, 42);
    doc.text(m.val, 196, datesY, { align: 'right' });
    datesY += 5;
  });

  const tableStartY = sectionStartY + 31;

  // --- Items Table ---
  const parsedRows = billItems.map((it: any) => {
    const rawDesc = it.itemName && it.description && !String(it.description).startsWith(it.itemName)
      ? `${it.itemName}\n${it.description}`
      : (it.description || it.itemName || it.name || '-');
    const lines = String(rawDesc).split('\n').map((l) => l.trim()).filter(Boolean);
    const title = lines[0] || '-';
    const details = lines.slice(1);
    return { title, details, fullText: lines.join('\n') };
  });

  const tableData = billItems.map((it: any, i: number) => {
    const qty = Number(it.quantity || it.qty || 1);
    const total = Number(it.total ?? it.amount ?? 0);
    const rate = Number(it.unitPrice ?? it.rate ?? (qty > 0 ? total / qty : total));
    return [
      String(i + 1),
      parsedRows[i].fullText,
      qty.toFixed(2),
      rate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    ];
  });

  autoTable(doc, {
    startY: tableStartY,
    head: [['#', 'Item & Description', 'Qty', 'Rate', 'Amount']],
    body: tableData,
    theme: 'plain',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: 8.5,
      fontStyle: 'bold',
      cellPadding: { top: 2, bottom: 2, left: 2, right: 2 },
      minCellHeight: 7,
    },
    bodyStyles: {
      minCellHeight: 15,
    },
    styles: { fontSize: 9.5, cellPadding: { top: 3, bottom: 3, left: 2, right: 2 }, textColor: [25, 25, 25], valign: 'top' },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center', cellPadding: { top: 2.5, bottom: 2.5, left: 1, right: 1 } },
      1: { cellWidth: 104, halign: 'left', cellPadding: { top: 3, bottom: 3, left: 15, right: 2 } },
      2: { cellWidth: 14, halign: 'right' },
      3: { cellWidth: 28, halign: 'right' },
      4: { cellWidth: 28, halign: 'right' },
    },
    margin: { left: 14, right: 14 },
    didParseCell: (data: any) => {
      if (data.section === 'head') {
        if (data.column.index === 0) data.cell.styles.halign = 'center';
        if (data.column.index >= 2) data.cell.styles.halign = 'right';
      }
    },
    willDrawCell: (data: any) => {
      if (data.column.index === 1 && data.section === 'body') {
        data.cell.text = [];
      }
    },
    didDrawCell: (data: any) => {
      if (data.column.index === 1 && data.section === 'body') {
        const rowInfo = parsedRows[data.row.index];
        const logo = itemLogos[data.row.index];
        const hasLogo = Boolean(logo && logo.startsWith('data:image'));
        const logoBoxSize = 13;
        const logoX = data.cell.x - 0.5;
        const logoY = data.cell.y + 1.5;

        if (hasLogo && logo) {
          try {
            const props = doc.getImageProperties(logo);
            const ratio = props.width && props.height ? props.width / props.height : 1;
            let drawW = logoBoxSize;
            let drawH = logoBoxSize;
            if (ratio > 1) {
              drawH = logoBoxSize / ratio;
            } else if (ratio < 1) {
              drawW = logoBoxSize * ratio;
            }
            const offsetY = logoY + (logoBoxSize - drawH) / 2;
            doc.addImage(logo, getPdfImageFormat(logo), logoX, offsetY, drawW, drawH);
          } catch {
            // ignore image render error
          }
        }

        const textX = itemLogos.some((l) => Boolean(l && l.startsWith('data:image')))
          ? data.cell.x + 14.5
          : data.cell.x + 3;
        let curY = data.cell.y + 6;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(20, 20, 20);
        doc.text(rowInfo.title, textX, curY);
        curY += 4.5;

        if (rowInfo.details.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9.5);
          doc.setTextColor(60, 60, 60);
          rowInfo.details.forEach((line: string) => {
            doc.text(line, textX, curY);
            curY += 4.5;
          });
        }
      }
    },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 110) + 8;
  let totY = finalY;

  const drawTotalRow = (label: string, val: string, bold = false, red = false, shaded = false) => {
    if (shaded) {
      doc.setFillColor(243, 244, 246);
      doc.rect(120, totY - 4.5, 76, 7, 'F');
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(bold ? 15 : 80, bold ? 23 : 80, bold ? 42 : 80);
    doc.text(label, 122, totY);
    doc.setTextColor(red ? 220 : 15, red ? 38 : 23, red ? 38 : 42);
    doc.text(val, 194, totY, { align: 'right' });
    totY += 6;
  };

  drawTotalRow('Sub Total', Number(bill.subtotal || billTotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  drawTotalRow('Total (Tax Inclusive)', `${currency} ${billTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, true);
  if (billPaid > 0) {
    drawTotalRow('Payments Made', `(-) ${billPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, false, true);
  }
  drawTotalRow('Balance Due', `${currency} ${balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, true, false, true);

  const formatBillPayMethod = (m: any) => {
    if (!m) return '';
    if (String(m).toUpperCase() === 'IATA_EASY_PAY') return ' [BG-IATA Easy Pay]';
    return ` [${String(m).replace(/_/g, ' ')}]`;
  };
  const billPaymentLines: string[] = [];
  const billPaymentsList: any[] = Array.isArray(bill.payments) ? bill.payments : [];
  if (billPaymentsList.length > 0) {
    billPaymentsList.forEach((p: any) => {
      const pDate = p.paymentDate || bill.billDate || '-';
      const pAmt = Number(p.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const pMethod = formatBillPayMethod(p.paymentMethod);
      billPaymentLines.push(`${pDate} - Paid ${currency} ${pAmt}${pMethod}`);
    });
  } else if (billPaid > 0) {
    const pDate = bill.billDate || '-';
    const pAmt = billPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const pMethod = formatBillPayMethod(bill.paymentMethod);
    billPaymentLines.push(`${pDate} - Paid ${currency} ${pAmt}${pMethod}`);
  }

  if (bill.status !== 'DRAFT' && billPaymentLines.length > 0) {
    const noteTopY = Math.min(finalY, 245);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('Notes', 14, noteTopY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    let bNoteY = noteTopY + 4.5;
    billPaymentLines.forEach((lineStr) => {
      const wrappedNotes = doc.splitTextToSize(lineStr, 102);
      doc.text(wrappedNotes, 14, bNoteY);
      bNoteY += wrappedNotes.length * 4.0;
    });
  }

  // Terms & Conditions for Bill if configured in branch PDF settings
  const rawBillTerms = company?.pdfSettings?.billTerms || '';
  if (rawBillTerms.trim()) {
    const bTermsLines = rawBillTerms.split('\n').map((l: string) => l.trim()).filter(Boolean);
    let bTermsY = Math.max(finalY + (billPaymentLines.length > 0 ? 18 : 6), 232);
    if (bTermsY + bTermsLines.length * 4 > 266) {
      doc.addPage();
      bTermsY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('TERMS & CONDITIONS', 14, bTermsY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(45, 45, 45);
    let btY = bTermsY + 4.8;
    bTermsLines.forEach((tl: string) => {
      doc.text(tl, 14, btY);
      btY += 4.0;
    });
  }

  // Footer
  if (!useLetterhead) {
    drawConfiguredFooter(doc, company, 'bill');
  }

  if (options?.download !== false) {
    const baseName = bill.orderNumber ? `${bill.orderNumber}-Bill` : `${bill.billNumber || 'Bill'}`;
    doc.save(`${baseName}.pdf`);
  }
  return doc;
}

export async function generateQuotationPDF(quotation: any, company: any, customer: any) {
  const doc = createFitPdf();
  const currency = quotation.currency || company?.defaultCurrency || 'SEK';

  // Pre-resolve all airline logos in parallel
  const itemLogos: (string | null)[] = await Promise.all(
    (quotation.items || []).map((item: any) => resolveAirlineLogo(item))
  );

  // 2. Header: Season Travels Logo & Company Subheader OR Full A4 Letterhead
  const quotePdfSettings = company?.pdfSettings || {};
  const qUseLetterhead = Boolean(quotePdfSettings.letterheadUrl && (quotePdfSettings.useLetterhead !== false));
  const qContentTopMargin = Number(quotePdfSettings.contentTopMargin) || 58;

  if (qUseLetterhead && quotePdfSettings.letterheadUrl) {
    try {
      const isPng = quotePdfSettings.letterheadUrl.startsWith('data:image/png') || quotePdfSettings.letterheadUrl.toLowerCase().endsWith('.png');
      doc.addImage(quotePdfSettings.letterheadUrl, isPng ? 'PNG' : 'JPEG', 0, 0, 210, 297);
    } catch (e) {
      console.error('Failed to draw custom A4 letterhead background for quote:', e);
    }
  } else {
    // Standard Season Travels logo dimensions on A4: 56mm x 9.1mm, positioned at x: 14mm, y: 12mm
    let qLogoWidth = 56;
    if (quotePdfSettings.logoWidth) {
      const w = Number(quotePdfSettings.logoWidth);
      if (w > 0) {
        // If stored as percentage (<= 45%), convert to mm: (w / 100) * 210
        qLogoWidth = w <= 45 ? (w / 100) * 210 : w;
      }
    }
    const qLogoHeight = Number(quotePdfSettings.logoHeight) || (qLogoWidth * (9.1 / 56));

    let qLogoX = 14;
    if (typeof quotePdfSettings.logoX === 'number' && !isNaN(quotePdfSettings.logoX)) {
      const rawX = quotePdfSettings.logoX;
      qLogoX = rawX <= 100 ? (rawX / 100) * 210 : rawX;
    }

    let qLogoY = 12;
    if (typeof quotePdfSettings.logoY === 'number' && !isNaN(quotePdfSettings.logoY)) {
      const rawY = quotePdfSettings.logoY;
      qLogoY = rawY <= 100 ? (rawY / 100) * 297 : rawY;
    }

    if (quotePdfSettings.logoAlignment === 'center') {
      qLogoX = (210 - qLogoWidth) / 2;
    } else if (quotePdfSettings.logoAlignment === 'right') {
      qLogoX = 196 - qLogoWidth;
    }

    const qLogoSrc = quotePdfSettings.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64;
    if (qLogoSrc) {
      try {
        doc.addImage(qLogoSrc, 'PNG', qLogoX, qLogoY, qLogoWidth, qLogoHeight);
      } catch {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(18);
        doc.setTextColor(220, 38, 38);
        doc.text('SEASON TRAVELS', qLogoX, qLogoY + 8);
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
  }

  // 3. Header Right: QUOTE Title & Quote Number & DRAFT label
  let qHeaderRightY = qUseLetterhead ? Math.max(14, qContentTopMargin - 26) : 21;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(14, 56, 122); // Royal navy blue
  doc.text('QUOTE', 196, qHeaderRightY, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`# ${quotation.quotationNumber || 'QT-006490'}`, 196, qHeaderRightY + 6.5, { align: 'right' });

  // DRAFT Label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(220, 38, 38); // Crimson red
  doc.text('DRAFT', 196, qHeaderRightY + 12.5, { align: 'right' });

  // 4. Middle Section: Bill To (Left) & Meta (Right)
  // Left: Bill To
  let leftY = qUseLetterhead ? qContentTopMargin : 54;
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
  let rightY = qUseLetterhead ? qContentTopMargin : 54;
  const quotePnr = extractPNR(quotation);

  const metaLabels = [
    { label: 'ESTIMATE DATE :', val: quotation.quotationDate || new Date().toISOString().slice(0, 10) },
    { label: 'EXPIRE DATE :', val: quotation.validUntil || quotation.quotationDate || new Date().toISOString().slice(0, 10) },
    { label: 'SALES PERSON :', val: quotation.salesperson || 'Sheron' },
    {
      label: 'FARE VALIDITY :',
      val:
        quotation.expiryHours === 0
          ? 'Immediate Ticketing'
          : quotation.expiryHours
          ? `${quotation.expiryHours} Hours`
          : quotation.validUntil || quotation.fareValidity || '-',
    },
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
  const processedItems = (quotation.items || []).map((item: any, idx: number) => {
    // 1. Title line: e.g. "TK ADULT" or "QR ADULT"
    const airlineCode = (
      item.airlineCode ||
      (item.flightNumber ? item.flightNumber.slice(0, 2) : '') ||
      (item.description ? item.description.match(/\b([A-Z0-9]{2})\s*\d{3,4}\b/)?.[1] : '') ||
      'TK'
    ).toUpperCase();

    const rawItemName = (item.airlineName || item.itemName || '').toUpperCase().trim();
    const title = rawItemName || (airlineCode ? `${airlineCode} ADULT` : (item.route || 'ITEM').toUpperCase().trim());

    // 2. Flight description segments
    const rawDescLines = item.description ? String(item.description).split('\n').map((l: string) => l.trim()) : [];
    while (rawDescLines.length > 0 && rawDescLines[0] === '') rawDescLines.shift();
    while (rawDescLines.length > 0 && rawDescLines[rawDescLines.length - 1] === '') rawDescLines.pop();
    const descLines = rawDescLines.filter(Boolean);

    const hasCustomDescription = descLines.length > 0;
    const isInfantOrChild = /\b(infant|infad|child|chd|inf)\b/i.test(title);
    const hasBaggage = descLines.some((l) => /baggage/i.test(l));
    const hasInclusions = descLines.some((l) => /check\s*in|seat/i.test(l));

    // 3. Extra baggage & inclusions only when description is empty and not Infant/Child
    const extraLines: string[] = [];
    if (!hasCustomDescription && !isInfantOrChild) {
      if (!hasBaggage && item.baggage && item.baggage.trim()) {
        let b = item.baggage.trim().replace(/^baggage\s*:?\s*/i, '').replace(/^\*+|\*+$/g, '').trim();
        extraLines.push(`Baggage ** ${b} **`);
      }
      if (!hasInclusions && item.inclusions && item.inclusions.trim()) {
        let inc = item.inclusions.trim().replace(/^\*+|\*+$/g, '').trim();
        extraLines.push(`**${inc.toUpperCase()}**`);
      }
    }

    const orderedLines: string[] = [...rawDescLines];
    if (extraLines.length > 0) {
      if (orderedLines.length > 0) orderedLines.push('');
      orderedLines.push(...extraLines);
    }

    const fullTextParts = [title, ...orderedLines];

    const unitPrice = item.rate || item.baseFare || item.unitPrice || item.total || 0;
    const qty = item.quantity || 1;
    const amount = item.total || unitPrice * qty;

    return {
      idx: idx + 1,
      title,
      flightLines: orderedLines,
      bagAndIncLines: [] as string[],
      fullText: fullTextParts.join('\n'),
      qty: Number(qty).toFixed(2),
      rate: Number(unitPrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      amount: Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    };
  });

  const tableHead = [['#', 'BOOKING & DESCRIPTION', 'QTY', 'RATE', 'AMOUNT']];
  const tableData = processedItems.map((p: any) => [p.idx, p.fullText, p.qty, p.rate, p.amount]);

  autoTable(doc, {
    startY: Math.max(leftY + 3, rightY + 1, 76),
    margin: { left: 14, right: 14, bottom: 32 },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    head: tableHead,
    body: tableData,
    theme: 'plain',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      font: 'helvetica',
      fontStyle: 'normal',
      fontSize: 8.5,
      cellPadding: { top: 2, bottom: 2, left: 2, right: 2 },
      minCellHeight: 7,
    },
    bodyStyles: {
      minCellHeight: 15,
    },
    styles: {
      font: 'helvetica',
      fontStyle: 'normal',
      fontSize: 9.5,
      textColor: [30, 30, 30],
      cellPadding: { top: 3, bottom: 3, left: 2, right: 2 },
      overflow: 'linebreak',
      valign: 'top',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center', cellPadding: { top: 2.5, bottom: 2.5, left: 1, right: 1 } },
      1: {
        cellWidth: 107,
        halign: 'left',
        cellPadding: { top: 3, bottom: 3, left: 15, right: 2 },
      },
      2: { cellWidth: 15, halign: 'right' },
      3: { cellWidth: 25, halign: 'right' },
      4: { cellWidth: 27, halign: 'right' },
    },
    didParseCell: (data: any) => {
      if (data.section === 'head') {
        if (data.column.index === 0) data.cell.styles.halign = 'center';
        if (data.column.index >= 2) data.cell.styles.halign = 'right';
      }
    },
    willDrawCell: (data: any) => {
      if (data.column.index === 1 && data.section === 'body') {
        data.cell.text = [];
      }
    },
    didDrawCell: (data: any) => {
      if (data.column.index === 1 && data.section === 'body') {
        const itemInfo = processedItems[data.row.index];
        const logo = itemLogos[data.row.index];
        const logoBoxSize = 13;
        const logoX = data.cell.x - 0.5;
        const logoY = data.cell.y + 1.5;

        if (logo && logo.startsWith('data:image')) {
          try {
            const props = doc.getImageProperties(logo);
            const ratio = props.width && props.height ? props.width / props.height : 1;
            let drawW = logoBoxSize;
            let drawH = logoBoxSize;
            if (ratio > 1) {
              drawH = logoBoxSize / ratio;
            } else if (ratio < 1) {
              drawW = logoBoxSize * ratio;
            }
            const offsetY = logoY + (logoBoxSize - drawH) / 2;
            doc.addImage(logo, getPdfImageFormat(logo), logoX, offsetY, drawW, drawH);
          } catch {
            doc.setFillColor(200, 16, 46);
            doc.circle(logoX + 6.5, logoY + 6.5, 6.5, 'F');
          }
        }

        const textX = data.cell.x + 14.5;
        let curY = data.cell.y + 6.0;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.2);
        doc.setTextColor(20, 20, 20);
        doc.text(itemInfo.title, textX, curY);
        curY += 4.5;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 30, 30);

        itemInfo.flightLines.forEach((fl: string, fIdx: number) => {
          if (!fl) {
            curY += 2.2;
            return;
          }
          const m = fl.match(FLIGHT_REGEX);
          if (m) {
            const segNum = m[1] || (fIdx + 1).toString();
            const flightCode = `${m[2].toUpperCase()} ${m[3]}`;
            const dateStr = m[4].toUpperCase();
            const routeStr = m[5].replace(/[\s\-/]/g, '').toUpperCase();
            const depStr = m[6].replace(':', '');
            const arrStr = m[7].replace(':', '');

            doc.text(segNum, textX + 0, curY);
            doc.text(flightCode, textX + 5, curY);
            doc.text(dateStr, textX + 24, curY);
            doc.text(routeStr, textX + 40, curY);
            doc.text(depStr, textX + 58, curY);
            doc.text(arrStr, textX + 72, curY);
            curY += 4.5;
          } else {
            const wrapped = doc.splitTextToSize(fl, 96);
            doc.text(wrapped, textX, curY);
            curY += wrapped.length * 4.3;
          }
        });

        if (itemInfo.bagAndIncLines.length > 0) {
          curY += 2.0;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9.2);
          doc.setTextColor(45, 45, 45);
          itemInfo.bagAndIncLines.forEach((bl: string) => {
            doc.text(bl, textX, curY);
            curY += 4.3;
          });
        }
      }

      if (data.section === 'body') {
        doc.setDrawColor(215, 215, 215);
        doc.setLineWidth(0.35);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
    },
  });

  let finalY = (doc as any).lastAutoTable.finalY + 3;
  if (finalY > 232) {
    doc.addPage();
    finalY = 20;
  }

  // 6. Subtotal & Total Block (hidden if hideTotalOnPdf is enabled)
  let totalBoxY = finalY;
  if (!quotation.hideTotalOnPdf) {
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
    totalBoxY = finalY + 12;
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
  } else {
    totalBoxY = finalY + 4;
    doc.setFillColor(245, 245, 245);
    doc.rect(105, totalBoxY, 91, 8.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Quoted Currency', 155, totalBoxY + 5.8, { align: 'right' });
    doc.text(String(currency || 'SEK'), 194, totalBoxY + 5.8, { align: 'right' });
  }

  // 7. Terms & Conditions (only from branch PDF settings)
  const isQuoteMultiPage = doc.getNumberOfPages() > 1;
  let termsY = isQuoteMultiPage ? totalBoxY + 12 : Math.max(totalBoxY + 16, 226);
  const rawQuoteTerms = company?.pdfSettings?.quotationTerms || '';
  if (rawQuoteTerms.trim()) {
    const termsLines = rawQuoteTerms.split('\n').map((l: string) => l.trim()).filter(Boolean);
    if (termsY + termsLines.length * 4 > 266) {
      doc.addPage();
      termsY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(20, 20, 20);
    doc.text('TERMS & CONDITIONS', 14, termsY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(45, 45, 45);
    let tY = termsY + 4.8;
    termsLines.forEach((tl: string) => {
      doc.text(tl, 14, tY);
      tY += 4.0;
    });
  }

  // 8. Footer (Pinned at bottom - only drawn if not using custom pre-designed letterhead)
  if (!qUseLetterhead) {
    drawConfiguredFooter(doc, company, 'quotation');
  }

  return doc;
}

export function generateStatementPDF(title: string, entity: any, company: any, statementLines: any[], currency: string) {
  const doc = createFitPdf();
  const isSoa = title.toUpperCase() === 'STATEMENT OF ACCOUNTS' || entity.billedAmount !== undefined;

  if (isSoa) {
    // Left: To + Party Name
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.text('To', 14, 18);
    doc.text((entity.vendorName || entity.fullName || '-').toUpperCase(), 14, 24);
    if (entity.vendorId || entity.customerId) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`ID: ${entity.vendorId || entity.customerId}`, 14, 29);
    }

    // Right: Statement of Accounts + Period
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(17);
    doc.setFont('helvetica', 'bold');
    doc.text('Statement of Accounts', 196, 20, { align: 'right' });

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.line(125, 23, 196, 23);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(entity.periodLabel || company?.name || '', 196, 28.5, { align: 'right' });
    doc.line(125, 31, 196, 31);

    // Account Summary Box (right aligned)
    const boxX = 120;
    const boxY = 39;
    const boxW = 76;
    doc.setFillColor(241, 245, 249);
    doc.rect(boxX, boxY, boxW, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Account Summary', boxX + 2.5, boxY + 5.2);

    const fmtAmt = (val: number) =>
      `${currency} ${Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const openingBalance = Number(entity.openingBalance || 0);
    const billedAmount = Number(entity.billedAmount || 0);
    const paidAmount = Number(entity.paidAmount || 0);
    const balanceDue = Number(entity.balanceDue ?? Math.max(0, openingBalance + billedAmount - paidAmount));

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('Opening Balance', boxX + 2.5, boxY + 13);
    doc.text(fmtAmt(openingBalance), 196 - 1.5, boxY + 13, { align: 'right' });

    doc.text('Billed Amount', boxX + 2.5, boxY + 19.5);
    doc.text(fmtAmt(billedAmount), 196 - 1.5, boxY + 19.5, { align: 'right' });

    doc.text('Amount Paid', boxX + 2.5, boxY + 26);
    doc.text(fmtAmt(paidAmount), 196 - 1.5, boxY + 26, { align: 'right' });

    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(boxX, boxY + 29, 196, boxY + 29);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Balance Due', boxX + 2.5, boxY + 34.5);
    doc.text(fmtAmt(balanceDue), 196 - 1.5, boxY + 34.5, { align: 'right' });

    const hasBookingRef = statementLines.some((line: any) => line.bookingReference !== undefined);
    const tableHead = hasBookingRef
      ? [['DATE', 'TRANSACTIONS', 'BOOKING REF', 'DETAILS', 'AMOUNT', 'PAYMENTS', 'BALANCE']]
      : [['DATE', 'TRANSACTIONS', 'DETAILS', 'AMOUNT', 'PAYMENTS', 'BALANCE']];
    const tableData = statementLines.map((line: any) => {
      const amtStr =
        line.amount !== undefined
          ? (line.amount > 0 ? Number(line.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '')
          : (line.debit ? Number(line.debit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
      const payStr =
        line.payments !== undefined
          ? (line.payments > 0 ? Number(line.payments).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '')
          : (line.credit ? Number(line.credit).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');
      const balStr = Number(line.balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return hasBookingRef
        ? [
            line.date || '-',
            line.transactionType || line.reference || '-',
            line.bookingReference || '-',
            line.details || line.description || '-',
            amtStr,
            payStr,
            balStr,
          ]
        : [
            line.date || '-',
            line.transactionType || line.reference || '-',
            line.details || line.description || '-',
            amtStr,
            payStr,
            balStr,
          ];
    });

    autoTable(doc, {
      startY: boxY + 43,
      head: tableHead,
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [40, 44, 38], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
      alternateRowStyles: { fillColor: [244, 248, 242] },
      styles: { fontSize: 8, cellPadding: 3, textColor: [30, 41, 59] },
      columnStyles: hasBookingRef
        ? {
            0: { cellWidth: 21 },
            1: { cellWidth: 24 },
            2: { cellWidth: 22 },
            3: { cellWidth: 45 },
            4: { cellWidth: 24, halign: 'right' },
            5: { cellWidth: 24, halign: 'right' },
            6: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
          }
        : {
            0: { cellWidth: 23 },
            1: { cellWidth: 28 },
            2: { cellWidth: 55 },
            3: { cellWidth: 26, halign: 'right' },
            4: { cellWidth: 26, halign: 'right' },
            5: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
          },
      didParseCell: (data) => {
        const rightStartIdx = hasBookingRef ? 4 : 3;
        if (data.section === 'head' && data.column.index >= rightStartIdx) {
          data.cell.styles.halign = 'right';
        }
      },
    });

    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setDrawColor(210, 210, 210);
      doc.setLineWidth(0.35);
      doc.line(14, 274, 196, 274);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text('WWW.SEASONTRAVELS.COM', 105, 282, { align: 'center' });
    }

    return doc;
  }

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
    const res = await fetch(withBasePath('/images/logo_red_white.png'));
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
  const doc = createFitPdf();
  const currency = reportData.currency || company?.defaultCurrency || 'SEK';

  const totalRevenue = reportData.revenue?.totalRevenue ?? reportData.totalRevenue ?? 0;
  const directCosts = typeof reportData.directCosts === 'number'
    ? reportData.directCosts
    : (reportData.directCosts?.totalDirectCosts ?? 0);
  const grossProfit = reportData.grossProfit ?? (totalRevenue - directCosts);
  const expensesByCategory = reportData.expenses?.byCategory || reportData.expensesByCategory || {};
  const totalOperatingExpenses = reportData.expenses?.totalExpenses ?? reportData.totalOperatingExpenses ?? 0;
  const netProfit = reportData.netProfit ?? (grossProfit - totalOperatingExpenses);

  // Logo & Header (standard 56mm x 9.1mm aspect ratio on white background)
  const logoData = company?.pdfSettings?.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64;
  if (logoData) {
    try {
      const props = doc.getImageProperties(logoData);
      const ratio = props.width && props.height ? props.width / props.height : (56 / 9.1);
      const drawW = 56;
      const drawH = Math.min(16, drawW / ratio);
      const drawY = 14 - drawH / 2 + 2;
      doc.addImage(logoData, 'PNG', 14, drawY, drawW, drawH);
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(15, 23, 42);
      doc.text('SEASON TRAVELS', 14, 20);
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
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

  const fmtAmt = (n: number) =>
    `${currency} ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const incomeCategories: any[] = Array.isArray(reportData.revenue?.incomeCategories)
    ? reportData.revenue.incomeCategories
    : [];

  // Table Data
  const bodyRows: any[] = [
    [{ content: 'INCOME (OPERATING REVENUE)', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 9 } }],
  ];

  if (incomeCategories.length > 0) {
    incomeCategories.forEach((cat: any) => {
      bodyRows.push([cat.label, fmtAmt(cat.amount)]);
    });
  } else {
    bodyRows.push(['Ticket Sales Revenue', fmtAmt(totalRevenue)]);
  }

  bodyRows.push(
    [{ content: 'Total Income', styles: { fontStyle: 'bold' } }, { content: fmtAmt(totalRevenue), styles: { fontStyle: 'bold', halign: 'right' } }],
    ['Less: Refunds & Credit Deductions', `(${fmtAmt(directCosts)})`],
    [
      { content: 'Gross Profit', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
      { content: fmtAmt(grossProfit), styles: { fontStyle: 'bold', textColor: [5, 150, 105], halign: 'right', fillColor: [248, 250, 252] } }
    ],

    // Spacer
    [{ content: '', colSpan: 2, styles: { cellPadding: 1.5, fillColor: [255, 255, 255] } }],

    // Header: Expenses
    [{ content: 'EXPENSES (VENDORS & OPERATING)', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 9 } }],
  );

  const expEntries = Object.entries(expensesByCategory);
  if (expEntries.length === 0) {
    bodyRows.push([{ content: 'No operating expenses recorded for this period.', colSpan: 2, styles: { fontStyle: 'italic', textColor: [148, 163, 184] } }]);
  } else {
    expEntries.forEach(([cat, amt]) => {
      bodyRows.push([cat, fmtAmt(Number(amt))]);
    });
  }

  bodyRows.push([
    { content: 'Total Expenses', styles: { fontStyle: 'bold', fillColor: [248, 250, 252] } },
    { content: `(${fmtAmt(totalOperatingExpenses)})`, styles: { fontStyle: 'bold', textColor: [225, 29, 72], halign: 'right', fillColor: [248, 250, 252] } }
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
        ? `(${fmtAmt(Math.abs(netProfit))})`
        : fmtAmt(netProfit),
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
    didParseCell: (data: any) => {
      if (data.section === 'head' && data.column.index === 1) {
        data.cell.styles.halign = 'right';
      }
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      lineColor: [226, 232, 240],
      lineWidth: 0.1,
    },
  });

  // Minimal Website Footer
  doc.setDrawColor(210, 210, 210);
  doc.setLineWidth(0.35);
  doc.line(14, 274, 196, 274);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('WWW.SEASONTRAVELS.COM', 105, 282, { align: 'center' });

  return doc;
}

export async function generateReportPDF(reportType: string, reportData: any, company: any, fy: any) {
  if (reportType === 'pnl') {
    return generatePnLStatementPDF(reportData, company, fy);
  }

  const doc = createFitPdf();
  const currency = reportData.currency || company?.defaultCurrency || 'SEK';
  const logoData = company?.pdfSettings?.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64;

  if (logoData) {
    try {
      const props = doc.getImageProperties(logoData);
      const ratio = props.width && props.height ? props.width / props.height : (56 / 9.1);
      const drawW = 56;
      const drawH = Math.min(16, drawW / ratio);
      const drawY = 14 - drawH / 2 + 2;
      doc.addImage(logoData, 'PNG', 14, drawY, drawW, drawH);
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(15, 23, 42);
      doc.text('SEASON TRAVELS', 14, 20);
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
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
    'staff-sales': 'SALES BY STAFF REPORT',
    'staff-detail': `STAFF SALES STATEMENT - ${(reportData.staffName || '').toUpperCase()}`,
    'customer-sales': 'SALES BY CUSTOMER SUMMARY REPORT',
    'customer-detail': `CUSTOMER SALES STATEMENT - ${(reportData.customerName || '').toUpperCase()}`,
    'item-sales': 'SALES BY ITEM REPORT',
    'item-detail': `ITEM SALES STATEMENT - ${(reportData.itemName || '').toUpperCase()}`,
    'income-category-detail': `${(reportData.label || 'INCOME').toUpperCase()} STATEMENT`,
    'vendor-purchases': 'PURCHASE BY VENDOR EXPENSES REPORT',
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
  doc.text(`Company: ${company?.name}   |   Period: ${reportData.periodLabel || (fy ? `FY ${fy.yearLabel}` : 'All Financial Years')}   |   Date: ${new Date().toLocaleDateString('en-GB')}`, 20, 46);

  if (reportType === 'staff-sales') {
    const head = [['Staff Member', 'Invoices', 'Tickets Sold', `Total Sales (${currency})`, `Profit (${currency})`]];
    const body = (reportData.staffSales || reportData.staffReport || []).map((s: any) => [
      s.staffName,
      s.invoiceCount ?? 0,
      s.ticketsCount ?? s.ticketsSold ?? 0,
      Number(s.totalSales ?? s.sales ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 }),
      Number(s.totalProfit ?? s.profit ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 }),
    ]);
    autoTable(doc, {
      startY: 55,
      head,
      body,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 8.5 },
    });
  } else if (reportType === 'staff-detail' || reportType === 'customer-detail') {
    const head = [['Date', 'Invoice #', 'Booking Ref', 'Customer', 'Status', `Amount (${currency})`, `Paid (${currency})`]];
    const body = (reportData.invoices || []).map((inv: any) => [
      inv.invoiceDate || '-',
      inv.invoiceNumber || '-',
      inv.bookingReference || '-',
      inv.customerName || reportData.customerName || '-',
      inv.paymentStatus || '-',
      Number(inv.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 }),
      Number(inv.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 }),
    ]);
    autoTable(doc, {
      startY: 55,
      head,
      body,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 8.5 },
    });
  } else if (reportType === 'item-detail' || reportType === 'income-category-detail') {
    const head = [['Date', 'Ref #', 'Customer', 'Booking Ref', 'Description', `Amount (${currency})`]];
    const body = (reportData.entries || []).map((e: any) => [
      e.date || '-',
      e.refNumber || '-',
      e.customerName || '-',
      e.bookingReference || '-',
      e.description || '-',
      Number(e.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 }),
    ]);
    autoTable(doc, {
      startY: 55,
      head,
      body,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 8.5 },
    });
  } else if (reportType === 'customer-sales') {
    const head = [['Customer', 'Invoices', `Total Sales (${currency})`, `Paid (${currency})`, `Balance (${currency})`]];
    const body = (reportData.customerSales || []).map((c: any) => [
      c.customerName,
      c.invoiceCount ?? 0,
      Number(c.totalSales ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 }),
      Number(c.totalPaid ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 }),
      Number(c.balanceDue ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 }),
    ]);
    autoTable(doc, {
      startY: 55,
      head,
      body,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 8.5 },
    });
  } else if (reportType === 'item-sales') {
    const head = [['Item', 'Qty Sold', 'Invoices', `Total Sales (${currency})`]];
    const body = (reportData.itemSales || []).map((it: any) => [
      it.itemName,
      it.quantitySold ?? 0,
      it.invoiceCount ?? 0,
      Number(it.totalSales ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 }),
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
  } else if (reportType === 'vendor-purchases') {
    const head = [['Vendor', 'Bills', `Total Purchases (${currency})`, `Paid (${currency})`, `Balance Due (${currency})`]];
    const vendorsList: any[] = reportData.vendorExpenses || [];
    const body = vendorsList.map((v: any) => {
      const total = Number(v.totalAmount || 0);
      const paid = Number(v.paidAmount || 0);
      const due = Math.max(0, total - paid);
      return [
        v.vendorName || '-',
        String(v.billCount || 0),
        total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        paid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        due.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      ];
    });
    autoTable(doc, {
      startY: 55,
      head,
      body,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42] },
      styles: { fontSize: 8.5 },
      columnStyles: {
        1: { halign: 'center' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
      },
    });
  }

  doc.setDrawColor(210, 210, 210);
  doc.setLineWidth(0.35);
  doc.line(14, 274, 196, 274);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('WWW.SEASONTRAVELS.COM', 105, 282, { align: 'center' });

  return doc;
}

export async function generateRefundNotePDF(
  refundNote: any,
  company?: any,
  customer?: any,
  options?: { download?: boolean }
) {
  const doc = createFitPdf({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logo = company?.pdfSettings?.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64;
  try {
    doc.addImage(logo, getPdfImageFormat(logo), 14, 14, 56, 9.1);
  } catch {
    // ignore logo error
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text((company?.name || 'SEASON TRAVELS').toUpperCase(), 14, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(90, 90, 90);
  let cy = 34.5;
  if (company?.address) { doc.text(company.address, 14, cy); cy += 4; }
  if (company?.email) { doc.text(company.email, 14, cy); cy += 4; }
  if (company?.phone) { doc.text(company.phone, 14, cy); }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(20);
  doc.setTextColor(180, 83, 9);
  doc.text('REFUND NOTE', 196, 22, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`# ${refundNote.refundNumber || '-'}`, 196, 28, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text(`Date: ${refundNote.refundDate || '-'}`, 196, 34, { align: 'right' });
  doc.text(`Status: ${refundNote.status || 'REFUNDED'}`, 196, 39, { align: 'right' });
  if (refundNote.bookingReference || refundNote.bookingRef) {
    doc.text(`Booking Ref: ${refundNote.bookingReference || refundNote.bookingRef}`, 196, 44, { align: 'right' });
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 52, 196, 52);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('CUSTOMER', 14, 60);
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(customer?.displayName || customer?.fullName || refundNote.customerName || refundNote.customerId || '-', 14, 65);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(90, 90, 90);
  doc.text(`ID: ${refundNote.customerId || '-'}`, 14, 70);
  if (customer?.email) doc.text(customer.email, 14, 74.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 116, 139);
  doc.text('REFUND REASON', 110, 60);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  const reasonLines = doc.splitTextToSize(String(refundNote.refundReason || '-'), 84);
  doc.text(reasonLines, 110, 65);

  const cur = refundNote.currency || company?.defaultCurrency || 'SEK';
  const refundItemsRows = Array.isArray(refundNote.items) && refundNote.items.length > 0
    ? refundNote.items.map((it: any) => [
        it.description || '-',
        `${cur} ${Number(it.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
      ])
    : [];
  autoTable(doc, {
    startY: 88,
    margin: { left: 14, right: 14 },
    head: [['Description', 'Amount']],
    body: [
      ...refundItemsRows,
      ['Original Ticket / Invoice Amount', `${cur} ${Number(refundNote.originalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`],
      ['Gross Refund Amount', `${cur} ${Number(refundNote.refundAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`],
      ['Cancellation / Refund Fee', `(-) ${cur} ${Number(refundNote.refundFee || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`],
      ['Net Refund Amount', `${cur} ${Number(refundNote.netRefundAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`],
    ],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5 },
    styles: { fontSize: 9 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  if (options?.download !== false) {
    doc.save(`${refundNote.refundNumber || 'RefundNote'}.pdf`);
  }
  return doc;
}

export async function generateCreditNotePDF(
  creditNote: any,
  company?: any,
  customer?: any,
  options?: { download?: boolean; invoice?: any }
) {
  const doc = createFitPdf({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cur = creditNote.currency || company?.defaultCurrency || 'SEK';
  const pdfSettings = company?.pdfSettings || {};
  const useLetterhead = Boolean(pdfSettings.letterheadUrl && pdfSettings.useLetterhead !== false);
  const contentTopMargin = Number(pdfSettings.contentTopMargin) || 58;

  if (useLetterhead && pdfSettings.letterheadUrl) {
    try {
      const isPng = pdfSettings.letterheadUrl.startsWith('data:image/png') || pdfSettings.letterheadUrl.toLowerCase().endsWith('.png');
      doc.addImage(pdfSettings.letterheadUrl, isPng ? 'PNG' : 'JPEG', 0, 0, 210, 297);
    } catch {
      // ignore letterhead error
    }
  } else {
    const logo = pdfSettings.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64;
    try {
      doc.addImage(logo, getPdfImageFormat(logo), 14, 12, 56, 9.1);
    } catch {
      // ignore logo error
    }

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
  }

  // Header Right: CREDIT NOTE, CREDIT NOTE NO & Remaining Balance (matching Receipt/Invoice PDF)
  const headerRightY = useLetterhead ? Math.max(14, contentTopMargin - 26) : 21;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(14, 56, 122);
  doc.text('CREDIT NOTE', 196, headerRightY, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`CREDIT NOTE NO : ${creditNote.creditNoteNumber || '-'}`, 196, headerRightY + 6.5, { align: 'right' });

  const remBal = Number(creditNote.remainingAmount ?? creditNote.amount ?? 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(90, 90, 90);
  doc.text('Remaining Balance', 196, headerRightY + 13, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${cur}${remBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 196, headerRightY + 18, { align: 'right' });

  // Middle Section: Bill To (Left) & Meta (Right)
  let leftY = useLetterhead ? contentTopMargin : 54;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 100, 100);
  doc.text('Bill To', 14, leftY);

  leftY += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const rawCustName = customer?.displayName || customer?.fullName || creditNote.customerName || creditNote.customerId || 'Customer';
  doc.text(String(rawCustName).toUpperCase(), 14, leftY);

  leftY += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(40, 40, 40);
  if (customer?.email && !String(customer.email).includes('.local')) {
    doc.text(customer.email, 14, leftY);
    leftY += 4;
  }
  if (customer?.mobile && customer.mobile !== 'N/A') {
    doc.text(customer.mobile, 14, leftY);
    leftY += 4;
  }

  const linkedInv = options?.invoice;
  const invNo = creditNote.passengerInvoiceNumber || linkedInv?.invoiceNumber || '-';
  const cnDate = creditNote.issueDate || '-';
  const refDate = creditNote.refundDate || '';
  const bRef = extractPNR(creditNote, linkedInv) || '-';

  let rightY = useLetterhead ? contentTopMargin : 54;
  const metaRows = [
    { label: 'CUSTOMER ID :', val: customer?.customerId || creditNote.customerId || '-' },
    { label: 'DATE :', val: cnDate },
    ...(refDate ? [{ label: 'REFUND DATE :', val: refDate }] : []),
    { label: 'ORDER NO :', val: invNo },
    { label: 'BOOKING RF. :', val: bRef },
    { label: 'STATUS :', val: creditNote.status || 'DRAFT' },
  ];

  metaRows.forEach((m) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text(m.label, 128, rightY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(m.val), 196, rightY, { align: 'right' });
    rightY += 5;
  });

  const tableStartY = Math.max(leftY + 6, rightY + 6, 94);
  const rawItems = Array.isArray(creditNote.items) ? creditNote.items : [];
  const itemMeta: Array<{ title: string; desc: string }> =
    rawItems.length > 0
      ? rawItems.map((it: any) => {
          const title = String(it.title || '').trim();
          const rawDesc = String(it.description || '').trim();
          const desc = rawDesc && rawDesc !== title ? rawDesc : '';
          return { title: title || rawDesc || '-', desc };
        })
      : [{ title: String(creditNote.reason || 'Credit Note'), desc: '' }];

  const tableBody =
    rawItems.length > 0
      ? rawItems.map((it: any, idx: number) => {
          const meta = itemMeta[idx];
          const label = meta.desc ? `${meta.title}\n${meta.desc}` : meta.title;
          const qty = Number(it.quantity) || 1;
          const rate = Number(it.rate ?? it.amount) || 0;
          const amt = Number(it.amount) || qty * rate;
          return [
            String(idx + 1),
            label,
            qty.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            rate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          ];
        })
      : [
          [
            '1',
            String(creditNote.reason || 'Credit Note'),
            '1.00',
            Number(creditNote.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            Number(creditNote.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          ],
        ];

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: 14, right: 14 },
    head: [['#', 'BOOKING & DESCRIPTION', 'QTY', 'RATE', 'AMOUNT']],
    body: tableBody,
    theme: 'plain',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'normal',
      cellPadding: { top: 2.5, bottom: 2.5, left: 3, right: 3 },
    },
    styles: {
      fontSize: 8.5,
      textColor: [15, 23, 42],
      cellPadding: { top: 3.5, bottom: 3.5, left: 3, right: 3 },
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto', fontStyle: 'normal' },
      2: { halign: 'right', cellWidth: 20 },
      3: { halign: 'right', cellWidth: 28 },
      4: { halign: 'right', cellWidth: 30 },
    },
    didParseCell: (data: any) => {
      if (data.section === 'head') {
        if (data.column.index === 0) data.cell.styles.halign = 'center';
        if (data.column.index >= 2) data.cell.styles.halign = 'right';
      }
      if (data.section === 'body' && data.column.index === 1) {
        data.cell.text = [''];
      }
    },
    didDrawCell: (data: any) => {
      if (data.section === 'body' && data.column.index === 1) {
        const meta = itemMeta[data.row.index];
        if (!meta) return;
        const maxWidth = Math.max(20, data.cell.width - 6);
        let y = data.cell.y + 6.2;
        if (meta.title) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(15, 23, 42);
          const titleLines = doc.splitTextToSize(meta.title, maxWidth);
          doc.text(titleLines, data.cell.x + 3, y);
          y += titleLines.length * 4;
        }
        if (meta.desc) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(51, 65, 85);
          const descLines = doc.splitTextToSize(meta.desc, maxWidth);
          doc.text(descLines, data.cell.x + 3, y);
        }
      }
    },
  });

  const tableEndY = ((doc as any).lastAutoTable?.finalY || tableStartY + 25) + 4;
  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.3);
  doc.line(14, tableEndY, 196, tableEndY);

  const summaryY = tableEndY + 8;

  // Left: Notes + Bank Transfer (blank when DRAFT)
  if (creditNote.status !== 'DRAFT') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Notes', 14, summaryY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(80, 80, 80);
    const noteLines: string[] = [];
    if (String(creditNote.note || '').trim()) {
      noteLines.push(...doc.splitTextToSize(String(creditNote.note).trim(), 92));
    }
    noteLines.push(creditNote.paymentMethod || 'Bank Transfer');
    doc.text(noteLines, 14, summaryY + 5);
  }

  // Right: Sub Total, Used/Items Deduction, Remaining Balance
  const totalAmt = Number(creditNote.amount || 0);
  const usedAmt = Number(creditNote.usedAmount || 0);
  const refundedAmt = Number(creditNote.refundedAmount || (creditNote.status === 'REFUNDED' ? Math.max(0, totalAmt - usedAmt) : 0));

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text('Sub Total', 145, summaryY, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(totalAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 194, summaryY, { align: 'right' });

  doc.setFontSize(7);
  doc.setTextColor(120, 120, 120);
  doc.text('(Tax Inclusive)', 145, summaryY + 4, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Total', 145, summaryY + 10, { align: 'right' });
  doc.text(`${cur}${totalAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 194, summaryY + 10, { align: 'right' });

  let nextSumY = summaryY + 16;
  if (usedAmt > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 80, 80);
    doc.text('Deduct', 145, nextSumY, { align: 'right' });
    doc.setTextColor(220, 38, 38);
    doc.text(`(-) ${usedAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 194, nextSumY, { align: 'right' });
    nextSumY += 7;
  }
  if (refundedAmt > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 80, 80);
    doc.text('Refunded', 145, nextSumY, { align: 'right' });
    doc.setTextColor(5, 150, 105);
    doc.text(`${cur}${refundedAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 194, nextSumY, { align: 'right' });
    nextSumY += 7;
  }

  doc.setFillColor(245, 246, 248);
  doc.rect(108, nextSumY, 88, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Remaining Balance', 145, nextSumY + 6.5, { align: 'right' });
  doc.text(`${cur}${remBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 194, nextSumY + 6.5, { align: 'right' });

  // Terms & Conditions for Credit Note if configured in branch PDF settings
  const rawCnTerms = company?.pdfSettings?.creditNoteTerms || '';
  if (rawCnTerms.trim()) {
    const cnTermsLines = rawCnTerms.split('\n').map((l: string) => l.trim()).filter(Boolean);
    let cnTermsY = Math.max(summaryY + 26, 232);
    if (cnTermsY + cnTermsLines.length * 4 > 266) {
      doc.addPage();
      cnTermsY = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('TERMS & CONDITIONS', 14, cnTermsY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(45, 45, 45);
    let cntY = cnTermsY + 4.8;
    cnTermsLines.forEach((tl: string) => {
      doc.text(tl, 14, cntY);
      cntY += 4.0;
    });
  }

  // Footer
  if (!useLetterhead) {
    drawConfiguredFooter(doc, company, 'creditNote');
  }

  if (options?.download !== false) {
    doc.save(`${creditNote.creditNoteNumber || 'CreditNote'}.pdf`);
  }
  return doc;
}

export function generateCustomerDirectoryPDF(
  customers: any[],
  company: any,
  options?: { download?: boolean }
) {
  const doc = createFitPdf({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoSrc = company?.pdfSettings?.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64;
  if (logoSrc) {
    try {
      doc.addImage(logoSrc, 'PNG', 14, 12, 52, 8.5);
    } catch {
      // ignore logo error
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(14, 56, 122);
  doc.text('CUSTOMER DIRECTORY', 196, 18, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(80, 90, 105);
  doc.text(`${company?.name || 'Season Travels'} • ${customers.length} Customer(s)`, 196, 23.5, { align: 'right' });
  doc.text(`Generated: ${new Date().toISOString().split('T')[0]}`, 196, 28, { align: 'right' });

  const rows = customers.map((c) => {
    const cid = String(c.customerId || '').replace(/^CUST-[A-Z0-9]+-/i, 'CUSID').replace(/^CUSID-/i, 'CUSID') || '-';
    const name = c.displayName || c.fullName || '-';
    const phone = c.mobile || c.altPhone || '-';
    const email = c.email || '-';
    const address = [c.address, c.country].filter(Boolean).join(', ') || '-';
    const companyName = c.companyName || '-';
    return [cid, name, companyName, phone, email, address];
  });

  autoTable(doc, {
    startY: 34,
    head: [['Customer ID', 'Name', 'Company', 'Phone', 'Email', 'Address']],
    body: rows,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2.3,
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [13, 24, 43],
      textColor: 255,
      fontSize: 7.5,
      fontStyle: 'bold',
      cellPadding: 2.5,
    },
    bodyStyles: {
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 24, fontStyle: 'bold' },
      1: { cellWidth: 34, fontStyle: 'bold' },
      2: { cellWidth: 28 },
      3: { cellWidth: 26 },
      4: { cellWidth: 40 },
      5: { cellWidth: 30 },
    },
    margin: { left: 14, right: 14 },
  });

  if (options?.download !== false) {
    doc.save(`Customers-${new Date().toISOString().split('T')[0]}.pdf`);
  }
  return doc;
}
