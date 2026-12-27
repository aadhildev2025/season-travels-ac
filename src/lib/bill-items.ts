/**
 * Formats an invoice line item into a structured bill item:
 * 1. Item Name
 * 2. Date
 * 3. Passenger Name
 * 4. Baggage Details
 * Plus catalog logo (`imageUrl`) & airline metadata.
 */
export function formatSingleBillItem(
  invItem: any,
  amount: number,
  fallbackName?: string,
  _invoice?: any,
  catalogItem?: any,
  vendorDescription?: string
) {
  const itemName = (invItem?.airlineName || invItem?.itemName || fallbackName || 'Item').trim();
  const customDesc = (vendorDescription || '').trim();
  const qty = Math.max(1, Number(invItem?.quantity) || 1);
  const total = Number(amount) || 0;
  const unitPrice = qty > 0 ? total / qty : total;
  return {
    itemName,
    airlineName: invItem?.airlineName || itemName,
    airlineCode: invItem?.airlineCode || catalogItem?.airlineCode || '',
    flightNumber: invItem?.flightNumber || '',
    imageUrl: invItem?.imageUrl || catalogItem?.imageUrl || '',
    description: customDesc ? `${itemName}\n${customDesc}` : itemName,
    quantity: qty,
    unitPrice,
    total,
  };
}

/**
 * Builds bill items from an invoice, optional vendor-cost item selections, and optional catalog Item map.
 */
export function buildBillItemsFromInvoice(
  invoice: any,
  incomingItems: any[] = [],
  batchAmount = 0,
  catalogMap?: Map<string, any>,
  vendorDescription?: string
) {
  const lookupCatalog = (invItem: any, fallback?: string) => {
    if (!catalogMap) return undefined;
    const key = (invItem?.airlineName || invItem?.itemName || fallback || '').trim().toUpperCase();
    return key ? catalogMap.get(key) : undefined;
  };

  if (Array.isArray(incomingItems) && incomingItems.length > 0) {
    return incomingItems.map((it: any) => {
      const invItem = invoice?.items?.[it.itemIndex];
      const amount = Number(it.amount) || 0;
      const itemDesc = (it.description || '').trim() || vendorDescription;
      return formatSingleBillItem(invItem, amount, it.itemName, invoice, lookupCatalog(invItem, it.itemName), itemDesc);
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
      return formatSingleBillItem(invItem, amount, undefined, invoice, lookupCatalog(invItem), vendorDescription);
    });
  }

  const customDesc = (vendorDescription || '').trim();
  return [
    {
      itemName: `Vendor / Ticket Cost (${invoice?.invoiceNumber || ''})`,
      airlineName: `Vendor / Ticket Cost (${invoice?.invoiceNumber || ''})`,
      airlineCode: '',
      flightNumber: '',
      imageUrl: '',
      description: customDesc
        ? `Vendor / Ticket Cost (${invoice?.invoiceNumber || ''})\n${customDesc}`
        : `Vendor / Ticket Cost (${invoice?.invoiceNumber || ''})`,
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
