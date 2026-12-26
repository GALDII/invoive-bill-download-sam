import { getGSTINError } from './gstin';
import { calculateTotals, generateInvoiceNumber, getDisplayStatus, getToday } from './invoice';
import { buildPDF } from './pdfGenerator';
import { buildGstr1, summarize } from './reports';

const seller = { name: 'Ruba', address: 'Tiruppur', gstin: '33CDOPV9001M1ZZ', state: 'Tamil Nadu', stateCode: '33' };
const profile = { ...seller, terms: '', logo: null, showLogo: false, pdfMargin: 10, pdfFontSize: 8 };
const invoice = (number, { buyer, status = 'Sent', items = [{ description: 'Shirt', hsn: '6105', quantity: 10, rate: 100, gstRate: 5 }] }) => {
  const buyerDetails = { name: number, address: 'x', gstin: '', state: 'Tamil Nadu', stateCode: '33', ...buyer };
  return {
    id: number, status, amountPaid: 0, terms: 'Terms', sellerDetails: seller, buyerDetails, items,
    invoiceDetails: { number, date: '2026-12-05', dueDate: '2026-12-20', reverseCharge: 'NO' },
    totals: calculateTotals(items, seller, buyerDetails),
  };
};
const other = { gstin: '27AAPFU0939F1ZV', state: 'Maharashtra', stateCode: '27' };

test('numbers follow the financial year', () => {
  const list = [{ invoiceDetails: { number: 'INV-2627-0009' } }, { invoiceDetails: { number: 'INV-2526-0050' } }];
  expect(generateInvoiceNumber(list, '2027-03-31')).toBe('INV-2627-0010');
  expect(generateInvoiceNumber(list, '2027-04-01')).toBe('INV-2728-0001');
});

test('today is the local date', () => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 26, 0, 30));
  expect(getToday()).toBe('2026-12-26');
  jest.useRealTimers();
});

test('GSTIN check character', () => {
  expect(getGSTINError('27AAPFU0939F1ZV')).toBe('');
  expect(getGSTINError('27AAPFU0993F1ZV')).toMatch(/typo/);
  expect(getGSTINError('99')).toMatch(/15 characters/);
});

test('overdue is a sent invoice past its due date', () => {
  const inv = invoice('A', {});
  expect(getDisplayStatus(inv, '2026-12-20')).toBe('Sent');
  expect(getDisplayStatus(inv, '2026-12-21')).toBe('Overdue');
  expect(getDisplayStatus({ ...inv, status: 'Paid' }, '2026-12-21')).toBe('Paid');
});

test('GSTR-1 puts each sale on the right sheet and leaves drafts out', () => {
  const big = [{ description: 'Loom', hsn: '8446', quantity: 1, rate: 200000, gstRate: 18 }];
  const list = [
    invoice('B2B', { buyer: other }),
    invoice('LARGE', { buyer: { ...other, gstin: '' }, items: big }),
    invoice('SMALL-1', {}), invoice('SMALL-2', {}),
    invoice('DRAFT', { status: 'Draft' }),
  ];
  const sheets = buildGstr1(list, '2026-12');
  expect(sheets['b2b,sez,de'].slice(1)).toEqual([
    [other.gstin, 'B2B', 'B2B', '05-Dec-2026', 1050, '27-Maharashtra', 'N', '', 'Regular B2B', '', 5, 1000, 0]]);
  expect(sheets.b2cl.slice(1).map(r => r[0])).toEqual(['LARGE']);
  expect(sheets.b2cs.slice(1)).toEqual([['OE', '33-Tamil Nadu', '', 5, 2000, 0, '']]);
  expect(sheets['hsn(b2c)'].slice(1).map(r => [r[0], r[6], r[7], r[8]])).toEqual([['8446', 200000, 36000, 0], ['6105', 2000, 0, 50]]);

  const report = summarize(list, '2026-12', '2026-12-26');
  expect(report.month).toMatchObject({ count: 4, taxable: 203000, igst: 36050, cgst: 50, sgst: 50 });
  expect(report).toMatchObject({ overdueCount: 4, draftsInMonth: 1 });
});

test('the PDF shows IGST, or CGST and SGST, and continues onto more pages', () => {
  const text = (doc) => doc.output();
  expect(text(buildPDF(invoice('A', { buyer: other }), profile))).toContain('IGST');
  expect(text(buildPDF(invoice('B', {}), profile))).toContain('CGST');
  const many = Array.from({ length: 80 }, () => ({ description: 'Shirt', hsn: '6105', quantity: 1, rate: 1, gstRate: 5 }));
  expect(buildPDF(invoice('C', { items: many }), profile).getNumberOfPages()).toBeGreaterThan(1);
});
