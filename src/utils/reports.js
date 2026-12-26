import { getBalance, getDisplayStatus, getToday } from './invoice';
import { findStateByCode } from './gstin';

const total = (inv) => inv.totals.roundedGrandTotal;
const sum = (list, read) => list.reduce((acc, item) => acc + read(item), 0);
const inMonth = (month) => (inv) => inv.invoiceDetails.date.startsWith(month);

/** The last 12 months as { value: '2026-12', label: 'December 2026' }, newest first. */
export const recentMonths = (today = getToday()) => {
  const [year, month] = today.split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const date = new Date(year, month - 1 - i, 1);
    return {
      value: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      label: date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    };
  });
};

/** Drafts are left out of every figure: they have not been issued. */
export const summarize = (invoices, month, today = getToday()) => {
  const issued = invoices.filter(inv => inv.status !== 'Draft');
  const unpaid = issued.filter(inv => getBalance(inv) > 0)
    .sort((a, b) => (a.invoiceDetails.dueDate || a.invoiceDetails.date).localeCompare(b.invoiceDetails.dueDate || b.invoiceDetails.date));
  const overdue = unpaid.filter(inv => getDisplayStatus(inv, today) === 'Overdue');
  const monthly = issued.filter(inMonth(month));

  const byCustomer = new Map();
  issued.forEach(inv => {
    const { name } = inv.buyerDetails;
    const entry = byCustomer.get(name.toLowerCase()) || { name, count: 0, total: 0, unpaid: 0 };
    entry.count += 1;
    entry.total += total(inv);
    entry.unpaid += getBalance(inv);
    byCustomer.set(name.toLowerCase(), entry);
  });

  return {
    unpaid,
    unpaidTotal: sum(unpaid, getBalance),
    overdueCount: overdue.length,
    overdueTotal: sum(overdue, getBalance),
    customers: [...byCustomer.values()].sort((a, b) => b.total - a.total),
    draftsInMonth: invoices.filter(inv => inv.status === 'Draft').filter(inMonth(month)).length,
    month: {
      count: monthly.length,
      sales: sum(monthly, total),
      taxable: sum(monthly, inv => inv.totals.subtotal),
      cgst: sum(monthly, inv => inv.totals.totalCgst),
      sgst: sum(monthly, inv => inv.totals.totalSgst),
      igst: sum(monthly, inv => inv.totals.totalIgst),
      tax: sum(monthly, inv => inv.totals.totalTax),
    },
  };
};

const round = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const gstDate = (date) => {
  const [year, month, day] = date.split('-');
  return `${day}-${MONTHS[month - 1]}-${year}`;
};
const placeOfSupply = (inv) => {
  const party = inv.buyerDetails.stateCode ? inv.buyerDetails : inv.sellerDetails;
  const state = findStateByCode(party.stateCode);
  return state ? `${state.code}-${state.name}` : party.state;
};

/** Adds up values that share a key. */
const groupBy = (entries, toKey, fields) => {
  const groups = new Map();
  entries.forEach(entry => {
    const key = toKey(entry);
    const group = groups.get(key);
    if (group) fields.forEach(field => { group[field] += entry[field]; });
    else groups.set(key, { ...entry });
  });
  return [...groups.values()];
};

/**
 * GSTR-1 sheets for one month, laid out like the sheets of the GST offline tool:
 * registered buyers (b2b), large other-state sales to unregistered buyers (b2cl),
 * all other unregistered sales (b2cs) and the HSN summaries.
 */
export const buildGstr1 = (invoices, month) => {
  const issued = invoices.filter(inv => inv.status !== 'Draft').filter(inMonth(month))
    .sort((a, b) => a.invoiceDetails.number.localeCompare(b.invoiceDetails.number));
  // The B2C (large) limit dropped from 2.5 lakh to 1 lakh in August 2024
  const largeLimit = month >= '2024-08' ? 100000 : 250000;

  const lines = issued.flatMap(inv => inv.items.map(item => {
    const taxable = item.quantity * item.rate;
    const tax = (taxable * item.gstRate) / 100;
    const { isInterState } = inv.totals;
    const registered = Boolean(inv.buyerDetails.gstin);
    return {
      inv, registered, taxable, rate: item.gstRate,
      isLarge: !registered && isInterState && total(inv) > largeLimit,
      place: placeOfSupply(inv),
      hsn: item.hsn, description: item.description, quantity: item.quantity,
      value: taxable + tax,
      igst: isInterState ? tax : 0,
      cgst: isInterState ? 0 : tax / 2,
      sgst: isInterState ? 0 : tax / 2,
    };
  }));
  const perInvoiceRate = (list) => groupBy(list, l => `${l.inv.id}|${l.rate}`, ['taxable']);
  const hsnRows = (list) => [
    ['HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value',
      'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount'],
    ...groupBy(list, l => `${l.hsn}|${l.rate}`, ['quantity', 'value', 'taxable', 'igst', 'cgst', 'sgst'])
      .map(l => [l.hsn, l.description, 'OTH-OTHERS', round(l.quantity), round(l.value), l.rate, round(l.taxable),
        round(l.igst), round(l.cgst), round(l.sgst), 0]),
  ];

  return {
    'b2b,sez,de': [
      ['GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply',
        'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type', 'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount'],
      ...perInvoiceRate(lines.filter(l => l.registered)).map(({ inv, place, rate, taxable }) => [
        inv.buyerDetails.gstin, inv.buyerDetails.name, inv.invoiceDetails.number, gstDate(inv.invoiceDetails.date), total(inv),
        place, inv.invoiceDetails.reverseCharge === 'YES' ? 'Y' : 'N', '', 'Regular B2B', '', rate, round(taxable), 0]),
    ],
    b2cl: [
      ['Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate',
        'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN'],
      ...perInvoiceRate(lines.filter(l => l.isLarge)).map(({ inv, place, rate, taxable }) => [
        inv.invoiceDetails.number, gstDate(inv.invoiceDetails.date), total(inv), place, '', rate, round(taxable), 0, '']),
    ],
    b2cs: [
      ['Type', 'Place Of Supply', 'Applicable % of Tax Rate', 'Rate', 'Taxable Value', 'Cess Amount', 'E-Commerce GSTIN'],
      ...groupBy(lines.filter(l => !l.registered && !l.isLarge), l => `${l.place}|${l.rate}`, ['taxable'])
        .map(l => ['OE', l.place, '', l.rate, round(l.taxable), 0, '']),
    ],
    'hsn(b2b)': hsnRows(lines.filter(l => l.registered)),
    'hsn(b2c)': hsnRows(lines.filter(l => !l.registered)),
  };
};
