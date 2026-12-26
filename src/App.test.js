import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { calculateTotals, generateInvoiceNumber, getToday } from './utils/invoice';

jest.mock('./utils/pdfGenerator', () => ({ buildPDF: jest.fn(), downloadPDF: jest.fn(), printPDF: jest.fn() }));

const seller = { name: 'Ruba Textiles', address: 'Tiruppur', gstin: '33CDOPV9001M1ZZ', state: 'Tamil Nadu', stateCode: '33' };
const buyer = { name: 'Acme Traders', address: '1 Main Road', gstin: '', state: 'Tamil Nadu', stateCode: '33' };
const item = { description: 'Cotton shirt', hsn: '6105', quantity: 2, rate: 500, gstRate: 5 };
const stored = (id, number, changes = {}) => {
  const base = {
    id, status: 'Draft', amountPaid: 0, terms: '', sellerDetails: seller, buyerDetails: buyer, items: [item],
    invoiceDetails: { number, date: getToday(), dueDate: '', reverseCharge: 'NO' }, ...changes,
  };
  return { ...base, totals: calculateTotals(base.items, base.sellerDetails, base.buyerDetails) };
};

let account;
let signedIn;
let calls;
// A stand-in for the API server, which has its own tests in server/api.test.mjs
const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
const handle = (method, path, body) => {
  if (path === '/auth/login' || path === '/auth/register') {
    if (body.password === 'wrong') return reply(401, { error: 'Wrong email or password' });
    if (path === '/auth/register' && !body.business.name) return reply(400, { error: 'Please check the highlighted fields', fields: { name: 'Enter the business name' } });
    signedIn = true;
    return reply(200, {});
  }
  if (!signedIn) return reply(401, { error: 'Please log in' });
  if (path === '/auth/logout') { signedIn = false; return reply(204, null); }
  if (path === '/account') return reply(200, account);
  if (path === '/profile') { account = { ...account, profile: body }; return reply(200, body); }
  if (path === '/account/data') { account = { ...account, invoices: [], customers: [], items: [], templates: [] }; return reply(200, account); }
  if (path === '/import') { account = { ...account, invoices: body.invoices }; return reply(200, { added: { invoices: body.invoices.length, customers: 0, items: 0, templates: 0, renumbered: 0 }, account }); }
  const [, key, id] = path.split('/');
  if (method === 'DELETE') { account = { ...account, [key]: account[key].filter(r => r.id !== id) }; return reply(204, null); }
  if (key === 'invoices' && account.invoices.some(i => i.id !== id && i.invoiceDetails.number === body.invoiceDetails.number)) {
    return reply(409, { error: 'Another invoice already uses this number', fields: { number: 'Another invoice already uses this number' } });
  }
  const record = { ...body, id: id || `${key}-${calls.length}` };
  if (key === 'invoices') record.totals = calculateTotals(body.items, body.sellerDetails, body.buyerDetails);
  account = { ...account, [key]: [record, ...account[key].filter(r => r.id !== record.id)] };
  return reply(200, record);
};

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
  signedIn = true;
  calls = [];
  account = {
    user: { id: 'u1', email: 'me@example.test' },
    profile: { ...seller, terms: 'Pay within 30 days', logo: null, showLogo: false, pdfMargin: 10, pdfFontSize: 8 },
    customers: [], items: [], templates: [], invoices: [],
  };
  global.fetch = jest.fn(async (url, { method, body }) => {
    const path = url.replace('/api', '');
    const data = body && JSON.parse(body);
    calls.push([method, path, data]);
    return handle(method, path, data);
  });
});

const open = async (page) => {
  window.location.hash = `#/${page}`;
  render(<App />);
  await screen.findByRole('navigation', { name: 'Main' });
};
const go = (name) => fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByText(name));
const type = (input, value) => fireEvent.change(input, { target: { value } });
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const buyerCard = () => within(screen.getByRole('heading', { name: 'Buyer' }).closest('section'));
const fillInvoice = () => {
  type(buyerCard().getByLabelText('Business name'), 'Acme Traders');
  type(buyerCard().getByLabelText('Address'), '1 Main Road');
  type(buyerCard().getByLabelText('State'), '33');
  type(screen.getByLabelText('Item'), 'Cotton shirt');
  type(screen.getByLabelText('Rate (₹)'), '500');
};

test('signs in, keeps the error on a wrong password, and signs out', async () => {
  signedIn = false;
  render(<App />);
  type(await screen.findByLabelText('Email'), 'me@example.test');
  type(screen.getByLabelText('Password'), 'wrong');
  click('Log in');
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password');
  type(screen.getByLabelText('Password'), 'right-password');
  click('Log in');
  expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  click(/^Log out/);
  expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
});

test('says so when the server answers with a page instead of data', async () => {
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => JSON.parse('<!doctype html>') }));
  render(<App />);
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
});

test('registering shows errors beside the field', async () => {
  signedIn = false;
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Create an account' }));
  click('Create account');
  await waitFor(() => expect(screen.getByLabelText('Business name')).toHaveAccessibleDescription('Enter the business name'));
});

test('an empty invoice is not sent, and each problem is shown at its field', async () => {
  await open('new');
  click('Save');
  await waitFor(() => expect(buyerCard().getByLabelText('Business name')).toBeInvalid());
  expect(screen.getByLabelText('Item')).toBeInvalid();
  await waitFor(() => expect(buyerCard().getByLabelText('Business name')).toHaveFocus());
  expect(calls.filter(([method]) => method !== 'GET')).toEqual([]);
});

test('saving twice updates one invoice, and undo works', async () => {
  await open('new');
  fillInvoice();
  click('Save');
  await screen.findByText('All changes saved');
  type(screen.getByLabelText('Qty'), '3');
  click('Save');
  await waitFor(() => expect(account.invoices[0].items[0].quantity).toBe(3));
  expect(account.invoices).toHaveLength(1);
  click(/^Undo/);
  expect(screen.getByLabelText('Qty')).toHaveValue(1);
});

test('a duplicate number is reported at the number field', async () => {
  account.invoices = [stored('a', 'X-1')];
  await open('new');
  fillInvoice();
  type(screen.getByLabelText('Invoice number'), 'X-1');
  click('Save');
  await waitFor(() => expect(screen.getByLabelText('Invoice number')).toHaveAccessibleDescription(/already uses this number/));
});

test('unsaved work survives a refresh', async () => {
  window.location.hash = '#/new';
  const { unmount } = render(<App />);
  await screen.findByRole('navigation', { name: 'Main' });
  fillInvoice();
  unmount();
  render(<App />);
  expect(await screen.findByDisplayValue('Cotton shirt')).toBeInTheDocument();
});

test('picking a saved item fills HSN, rate and GST', async () => {
  account.items = [{ id: 'i1', ...item, gstRate: 12, category: '' }];
  await open('new');
  fireEvent.focus(screen.getByLabelText('Item'));
  type(screen.getByLabelText('Item'), 'cott');
  fireEvent.keyDown(screen.getByLabelText('Item'), { key: 'ArrowDown' });
  fireEvent.keyDown(screen.getByLabelText('Item'), { key: 'Enter' });
  expect(screen.getByLabelText('Item')).toHaveValue('Cotton shirt');
  expect(screen.getByLabelText('HSN/SAC')).toHaveValue('6105');
  expect(screen.getByLabelText('Rate (₹)')).toHaveValue(500);
  expect(screen.getByLabelText('GST %')).toHaveValue(12);
});

test('a GSTIN fills the state and switches to IGST; a typo is caught', async () => {
  await open('new');
  type(buyerCard().getByLabelText('GSTIN'), '27AAPFU0939F1ZX');
  expect(buyerCard().getByLabelText('GSTIN')).toHaveAccessibleDescription(/typo/);
  type(buyerCard().getByLabelText('GSTIN'), '27AAPFU0939F1ZV');
  expect(buyerCard().getByLabelText('State')).toHaveValue('27');
  expect(screen.getByText('IGST')).toBeInTheDocument();
  expect(screen.queryByText('CGST')).not.toBeInTheDocument();
});

test('downloading the PDF saves the invoice and marks it as sent', async () => {
  const { downloadPDF } = require('./utils/pdfGenerator');
  await open('new');
  fillInvoice();
  click('PDF');
  await waitFor(() => expect(downloadPDF).toHaveBeenCalled());
  expect(account.invoices[0].status).toBe('Sent');
});

test('invoices can be filtered, marked as paid, duplicated and deleted', async () => {
  account.invoices = [stored('a', 'A-1'), stored('b', 'B-1', { status: 'Sent', buyerDetails: { ...buyer, name: 'Zen Mills' } })];
  await open('invoices');
  type(screen.getByLabelText('Search'), 'zen');
  expect(screen.queryByText('A-1')).not.toBeInTheDocument();
  type(screen.getByLabelText('Status of B-1'), 'Paid');
  await waitFor(() => expect(account.invoices.find(i => i.id === 'b').status).toBe('Paid'));
  click('Duplicate B-1');
  expect(await screen.findByDisplayValue('Zen Mills')).toBeInTheDocument();
  expect(screen.getByLabelText('Invoice number')).toHaveValue(generateInvoiceNumber([]));
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  go('Invoices');
  fireEvent.click(await screen.findByRole('button', { name: 'Delete A-1' }));
  fireEvent.click(screen.getByText('Delete invoice', { selector: 'button' }));
  await waitFor(() => expect(account.invoices.map(i => i.id)).toEqual(['b']));
});

test('the dashboard counts issued invoices and leaves drafts out', async () => {
  account.invoices = [stored('a', 'A-1'), stored('b', 'B-1', { status: 'Sent', amountPaid: 50 })];
  await open('dashboard');
  const unpaid = screen.getByText('Unpaid', { selector: 'dt' }).parentElement;
  expect(unpaid).toHaveTextContent('1,000');
  expect(unpaid).toHaveTextContent('1 invoice');
  expect(screen.getByText(/1 draft in .* not included/)).toBeInTheDocument();
});

test('terms saved in settings are used on the next invoice', async () => {
  await open('settings');
  type(screen.getByLabelText('Terms and conditions'), 'Subject to Chennai jurisdiction');
  click('Save settings');
  await waitFor(() => expect(account.profile.terms).toBe('Subject to Chennai jurisdiction'));
  go('New Invoice');
  expect(await screen.findByLabelText('Terms and conditions')).toHaveValue('Subject to Chennai jurisdiction');
});

test('customers can be added, and Escape closes the form', async () => {
  await open('customers');
  click('New customer');
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  click('New customer');
  type(within(screen.getByRole('dialog')).getByLabelText('Business name'), 'Zen Mills');
  click('Save customer');
  expect(await screen.findByText('Zen Mills')).toBeInTheDocument();
});

test('data from before accounts is offered once and imported', async () => {
  localStorage.setItem('invoiceHistory', JSON.stringify([stored('old', 'OLD-1')]));
  await open('invoices');
  click('Import to my account');
  expect(await screen.findByText('OLD-1')).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Import old data' })).not.toBeInTheDocument();
  expect(localStorage.getItem('invoiceHistory')).not.toBeNull();
});

test('the theme choice is remembered', async () => {
  await open('dashboard');
  const before = localStorage.getItem('theme');
  click(/^Use (dark|light) theme/);
  expect(localStorage.getItem('theme')).not.toBe(before);
});
