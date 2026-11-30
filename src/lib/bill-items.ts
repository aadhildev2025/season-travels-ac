/**
 * Formats an invoice line item into a structured bill item with full item name and details.
 */
export function formatSingleBillItem(invItem: any, amount: number, fallbackName?: string) {
  const itemName = (invItem?.airlineName || invItem?.itemName || fallbackName || 'Item').trim();
  const detailParts: string[] = [];

  if (invItem?.description && invItem.description.trim()) {
    detailParts.push(invItem.description.trim());
  } else {
    if (invItem?.route) detailParts.push(`Route: ${invItem.route}`);
    if (invItem?.flightNumber) detailParts.push(`Flight: ${invItem.flightNumber}`);
    if (invItem?.departureDate) detailParts.push(`Date: ${invItem.departureDate}`);
  }

  if (invItem?.pnr && !detailParts.some((d) => d.includes(invItem.pnr))) {
    detailParts.push(`PNR: ${invItem.pnr}`);
  }
  if (invItem?.passengerName && !detailParts.some((d) => d.includes(invItem.passengerName))) {
    detailParts.push(`Passenger: ${invItem.passengerName}`);
  }

  const description = detailParts.length > 0 ? `${itemName}\n${detailParts.join('\n')}` : itemName;
  const qty = Math.max(1, Number(invItem?.quantity) || 1);
  const total = Number(amount) || 0;
  const unitPrice = qty > 0 ? total / qty : total;

  return {
    itemName,
    airlineName: invItem?.airlineName || itemName,
    airlineCode: invItem?.airlineCode || '',
    flightNumber: invItem?.flightNumber || '',
    imageUrl: invItem?.imageUrl || '',
    description,
    quantity: qty,
    unitPrice,
    total,
  };
}

/**
 * Builds bill items from an invoice and optional vendor-cost item selections.
 */
export function buildBillItemsFromInvoice(
  invoice: any,
  incomingItems: any[] = [],
  batchAmount = 0
) {
  if (Array.isArray(incomingItems) && incomingItems.length > 0) {
    return incomingItems.map((it: any) => {
      const invItem = invoice?.items?.[it.itemIndex];
      const amount = Number(it.amount) || 0;
      return formatSingleBillItem(invItem, amount, it.itemName);
    });
  }

  const invItems = Array.isArray(invoice?.items) ? invoice.items : [];
  if (invItems.length > 0) {
    const totalSale = invItems.reduce((s: number, it: any) => s + (Number(it.total) || 0), 0);
    return invItems.map((invItem: any, idx: number) => {
      let amount = Number(invItem.vendorCost) || 0;
      if (amount <= 0 && batchAmount > 0) {
        if (invItems.length === 1) {
          amount = batchAmount;
        } else if (totalSale > 0) {
          amount = Math.round(((Number(invItem.total) || 0) / totalSale) * batchAmount * 100) / 100;
        } else {
          amount = idx === 0 ? batchAmount : 0;
        }
      }
      return formatSingleBillItem(invItem, amount);
    });
  }

  return [
    {
      itemName: `Vendor / Ticket Cost (${invoice?.invoiceNumber || ''})`,
      description: `Vendor / Ticket Cost (${invoice?.invoiceNumber || ''})`,
      quantity: 1,
      unitPrice: batchAmount,
      total: batchAmount,
    },
  ];
}

/**
 * Returns true if a bill's items are empty or only contain a generic placeholder.
 */
export function isGenericBillItems(items: any[]): boolean {
  if (!Array.isArray(items) || items.length === 0) return true;
  if (items.length === 1) {
    const desc = String(items[0]?.description || items[0]?.itemName || '').trim();
    return (
      !desc ||
      desc === 'Vendor Purchase' ||
      desc.startsWith('Vendor / Ticket Cost')
    );
  }
  return false;
}
