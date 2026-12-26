// Converts between the shapes the browser uses and the database rows
import { calculateTotals, getToday } from '../src/utils/invoice.js';
import { findStateByCode, normalizeGSTIN, STATES } from '../src/utils/gstin.js';

export const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);
const number = (value, max = 9_999_999_999) => Math.min(Math.max(Number(value) || 0, 0), max);
const isoDate = (date) => date?.toISOString().slice(0, 10) ?? '';
const toDate = (value) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? new Date(`${value}T00:00:00Z`) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

export const partyIn = (party = {}) => {
  const state = findStateByCode(party?.stateCode)
    || STATES.find(s => s.name.toLowerCase() === text(party?.state).toLowerCase());
  return {
    name: text(party?.name),
    address: text(party?.address, 500),
    gstin: normalizeGSTIN(party?.gstin).slice(0, 15),
    state: state?.name ?? text(party?.state),
    stateCode: state?.code ?? '',
  };
};
const partyOut = ({ name, address, gstin, state, stateCode }) => ({ name, address, gstin, state, stateCode });

export const itemIn = (item = {}) => ({
  description: text(item?.description, 300),
  hsn: text(item?.hsn, 20),
  quantity: number(item?.quantity),
  rate: number(item?.rate),
  gstRate: number(item?.gstRate, 100),
});
const itemOut = (item) => ({
  description: item.description,
  hsn: item.hsn,
  quantity: Number(item.quantity),
  rate: Number(item.rate),
  gstRate: Number(item.gstRate),
});

export const libraryItemIn = (item) => ({ ...itemIn(item), category: text(item?.category, 60) });
export const libraryItemOut = (item) => ({ id: item.id, ...itemOut(item), category: item.category });

export const customerOut = (customer) => ({ id: customer.id, ...partyOut(customer), updatedAt: customer.updatedAt });

const LOGO = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
export const profileIn = (profile) => ({
  ...partyIn(profile),
  terms: text(profile.terms, 2000),
  logo: LOGO.test(profile.logo || '') && profile.logo.length < 1_500_000 ? profile.logo : null,
  showLogo: profile.showLogo !== false,
  pdfMargin: Math.round(Math.min(Math.max(Number(profile.pdfMargin) || 14, 5), 30)),
  pdfFontSize: Math.round(Math.min(Math.max(Number(profile.pdfFontSize) || 9, 6), 12)),
});
export const profileOut = (profile) => ({
  ...partyOut(profile),
  terms: profile.terms,
  logo: profile.logo,
  showLogo: profile.showLogo,
  pdfMargin: profile.pdfMargin,
  pdfFontSize: profile.pdfFontSize,
});

/** Templates hold only what is worth reusing: never a number, date or payment. */
export const templateDataIn = (data) => ({
  buyerDetails: partyIn(data?.buyerDetails),
  items: (Array.isArray(data?.items) ? data.items : []).slice(0, 500).map(itemIn),
  terms: text(data?.terms, 2000),
});
export const templateOut = ({ id, name, data, createdAt }) => ({ id, name, data, createdAt });

/** Totals are always calculated here, never taken from the browser. */
export const invoiceIn = (invoice) => {
  const seller = partyIn(invoice.sellerDetails);
  const buyer = partyIn(invoice.buyerDetails);
  const items = (Array.isArray(invoice.items) ? invoice.items : []).slice(0, 500).map(itemIn);
  const totals = calculateTotals(items, seller, buyer);
  const details = invoice.invoiceDetails ?? {};
  const status = invoice.status === 'Overdue' ? 'Sent' : invoice.status;
  return {
    row: {
      number: text(details.number, 50),
      date: toDate(details.date) ?? toDate(getToday()),
      dueDate: toDate(details.dueDate),
      status: ['Draft', 'Sent', 'Paid'].includes(status) ? status : 'Draft',
      reverseCharge: String(details.reverseCharge).toUpperCase() === 'YES',
      sellerName: seller.name,
      sellerAddress: seller.address,
      sellerGstin: seller.gstin,
      sellerState: seller.state,
      sellerStateCode: seller.stateCode,
      buyerName: buyer.name,
      buyerAddress: buyer.address,
      buyerGstin: buyer.gstin,
      buyerState: buyer.state,
      buyerStateCode: buyer.stateCode,
      terms: text(invoice.terms, 2000),
      isInterState: totals.isInterState,
      subtotal: totals.subtotal.toFixed(2),
      totalCgst: totals.totalCgst.toFixed(2),
      totalSgst: totals.totalSgst.toFixed(2),
      totalIgst: totals.totalIgst.toFixed(2),
      grandTotal: totals.roundedGrandTotal.toFixed(2),
      amountPaid: number(invoice.amountPaid).toFixed(2),
    },
    items: items.map((item, position) => ({ ...item, position })),
  };
};

export const invoiceOut = (row) => {
  const items = [...row.items].sort((a, b) => a.position - b.position).map(itemOut);
  const party = (prefix) => ({
    name: row[`${prefix}Name`],
    address: row[`${prefix}Address`],
    gstin: row[`${prefix}Gstin`],
    state: row[`${prefix}State`],
    stateCode: row[`${prefix}StateCode`],
  });
  const sellerDetails = party('seller');
  const buyerDetails = party('buyer');
  return {
    id: row.id,
    status: row.status,
    amountPaid: Number(row.amountPaid),
    terms: row.terms,
    sellerDetails,
    buyerDetails,
    invoiceDetails: {
      number: row.number,
      date: isoDate(row.date),
      dueDate: isoDate(row.dueDate),
      reverseCharge: row.reverseCharge ? 'YES' : 'NO',
    },
    items,
    totals: calculateTotals(items, sellerDetails, buyerDetails),
    updatedAt: row.updatedAt,
  };
};
