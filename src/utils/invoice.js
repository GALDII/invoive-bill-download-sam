/**
 * Today's date as YYYY-MM-DD in the user's own timezone.
 * (toISOString() is UTC, which is still "yesterday" in India until 5:30 AM.)
 */
export const getToday = () => {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${mm}-${dd}`;
};

/**
 * Next number in the consecutive series for the invoice date's financial year
 * (April to March). Format: INV-2627-0001, within the 16 characters GST allows.
 */
export const generateInvoiceNumber = (invoices = [], date = getToday()) => {
  const [year, month] = (date || getToday()).split('-').map(Number);
  const startYear = month >= 4 ? year : year - 1;
  const yy = (y) => String(y % 100).padStart(2, '0');
  const prefix = `INV-${yy(startYear)}${yy(startYear + 1)}-`;

  const last = invoices.reduce((max, inv) => {
    const number = String(inv.invoiceDetails?.number || '');
    const serial = number.startsWith(prefix) ? number.slice(prefix.length) : '';
    return /^\d+$/.test(serial) ? Math.max(max, Number(serial)) : max;
  }, 0);

  return prefix + String(last + 1).padStart(4, '0');
};

const getStateCode = (party) => {
  const code = String(party?.stateCode || '').trim() || String(party?.gstin || '').trim().slice(0, 2);
  return /^\d{1,2}$/.test(code) ? Number(code) : null;
};

/**
 * True when seller and buyer are in different states, so IGST applies.
 * Uses state codes (or the GSTIN prefix), then state names. Unknown means same state.
 */
export const isInterStateSale = (seller, buyer) => {
  const sellerCode = getStateCode(seller);
  const buyerCode = getStateCode(buyer);
  if (sellerCode !== null && buyerCode !== null) return sellerCode !== buyerCode;

  const sellerState = String(seller?.state || '').trim().toLowerCase();
  const buyerState = String(buyer?.state || '').trim().toLowerCase();
  return Boolean(sellerState && buyerState) && sellerState !== buyerState;
};

/**
 * Calculates totals for the invoice items
 */
export const calculateTotals = (items, seller, buyer) => {
  const isInterState = isInterStateSale(seller, buyer);
  let subtotal = 0, totalTax = 0;

  items.forEach(item => {
    const taxableValue = (Number(item.quantity) || 0) * (Number(item.rate) || 0);
    subtotal += taxableValue;
    totalTax += (taxableValue * (Number(item.gstRate) || 0)) / 100;
  });

  const grandTotalBeforeRounding = subtotal + totalTax;
  const roundedGrandTotal = Math.round(grandTotalBeforeRounding);

  return {
    subtotal,
    isInterState,
    totalCgst: isInterState ? 0 : totalTax / 2,
    totalSgst: isInterState ? 0 : totalTax / 2,
    totalIgst: isInterState ? totalTax : 0,
    grandTotal: grandTotalBeforeRounding,
    roundedGrandTotal,
    roundOffAmount: roundedGrandTotal - grandTotalBeforeRounding,
    totalTax
  };
};

/** What the buyer still owes. */
export const getBalance = (invoice) =>
  invoice.status === 'Paid'
    ? 0
    : Math.max(0, (invoice.totals?.roundedGrandTotal || 0) - (Number(invoice.amountPaid) || 0));

/** Overdue isn't stored: it is a sent invoice whose due date has passed. */
export const getDisplayStatus = (invoice, today = getToday()) => {
  const dueDate = invoice.invoiceDetails?.dueDate;
  return invoice.status === 'Sent' && dueDate && dueDate < today ? 'Overdue' : invoice.status;
};
