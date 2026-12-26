// Runs against DATABASE_URL using throwaway accounts, which are deleted at the end
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';

process.env.AUTH_LIMIT = '12';
const { app } = await import('./app.mjs');
const { prisma } = await import('./db.mjs');

const run = randomUUID();
const emails = ['a', 'b'].map(name => `${name}-${run}@example.test`);
let server;
let base;

const client = () => {
  let cookie = '';
  return async (method, path, body, headers = { 'X-Requested-With': 'fetch' }) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...headers, 'Content-Type': 'application/json', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const raw = await res.text();
    return { status: res.status, body: raw ? JSON.parse(raw) : null, setCookie: set };
  };
};
const a = client();
const b = client();
const business = { name: 'VR Traders', gstin: '33CDOPV9001M1ZZ', stateCode: '33' };
const invoice = (number, overrides = {}) => ({
  status: 'Sent',
  amountPaid: 100,
  terms: 'Pay in 30 days',
  sellerDetails: business,
  buyerDetails: { name: 'Apex', address: 'Pune', gstin: '27AAPFU0939F1ZV', stateCode: '27' },
  invoiceDetails: { number, date: '2026-12-26', dueDate: '2027-01-25', reverseCharge: 'NO' },
  items: [
    { description: 'Yarn', hsn: '5509', quantity: 10, rate: 99.5, gstRate: 5 },
    { description: 'Cotton', hsn: '5205', quantity: 2.5, rate: 100, gstRate: 12 },
  ],
  ...overrides,
});

before(async () => {
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
  server.close();
});

test('register validates, stores a hashed password and signs in', async () => {
  const bad = await a('POST', '/auth/register', { email: 'x', password: 'short', business: { name: '', gstin: '33CDOPV9001M1ZA' } });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['email', 'gstin', 'name', 'password']);

  const ok = await a('POST', '/auth/register', { email: emails[0].toUpperCase(), password: 'correct horse', business });
  assert.equal(ok.status, 201);
  assert.match(ok.setCookie, /HttpOnly/);
  const user = await prisma.user.findUnique({ where: { email: emails[0] } });
  assert.ok(!user.passwordHash.includes('correct horse'));

  assert.equal((await b('POST', '/auth/register', { email: emails[0], password: 'another pass', business })).status, 409);
  assert.equal((await b('POST', '/auth/register', { email: emails[1], password: 'another pass', business })).status, 201);
});

test('requests need a session and the anti-forgery header', async () => {
  assert.equal((await client()('GET', '/account')).status, 401);
  assert.equal((await a('POST', '/invoices', invoice('X-1'), {})).status, 403);
});

let saved;
test('an invoice is stored with every detail and server-side totals', async () => {
  const created = await a('POST', '/invoices', { ...invoice('T-1'), totals: { roundedGrandTotal: 1 } });
  assert.equal(created.status, 201);
  saved = (await a('GET', '/account')).body.invoices[0];
  assert.equal(saved.buyerDetails.state, 'Maharashtra');
  assert.deepEqual(saved.invoiceDetails, invoice('T-1').invoiceDetails);
  assert.deepEqual(saved.items, invoice('T-1').items);
  assert.equal(saved.terms, 'Pay in 30 days');
  assert.equal(saved.amountPaid, 100);
  const row = await prisma.invoice.findUnique({ where: { id: saved.id } });
  assert.equal(row.isInterState, true);
  assert.equal(Number(row.totalIgst), 79.75);
  assert.equal(Number(row.grandTotal), 1325);
});

test('invoices are validated, updated and keep unique numbers', async () => {
  const bad = await a('POST', '/invoices', invoice('T-2', { items: [] }));
  assert.equal(bad.status, 400);
  assert.ok(bad.body.fields.items);
  const duplicate = await a('POST', '/invoices', invoice('T-1'));
  assert.equal(duplicate.status, 409);
  assert.ok(duplicate.body.fields.number);
  const updated = await a('PUT', `/invoices/${saved.id}`, { ...saved, status: 'Paid', items: [saved.items[1]] });
  assert.equal(updated.body.items.length, 1);
  assert.equal(await prisma.invoiceItem.count({ where: { invoiceId: saved.id } }), 1);
});

test('customers, items, templates and business details are stored', async () => {
  const customer = await a('POST', '/customers', { name: 'Apex', gstin: '27AAPFU0939F1ZV', stateCode: '27' });
  assert.equal(customer.status, 201);
  assert.equal((await a('POST', '/customers', { name: 'APEX' })).status, 409);
  assert.equal((await a('PUT', `/customers/${customer.body.id}`, { ...customer.body, address: 'Pune' })).body.address, 'Pune');
  assert.equal((await a('POST', '/items', { description: 'Yarn', hsn: '5509', rate: 230.5, gstRate: 0, category: 'Yarn' })).body.gstRate, 0);
  assert.equal((await a('POST', '/templates', { name: 'Std', data: invoice('T-9') })).body.data.items.length, 2);
  const { profile } = (await a('GET', '/account')).body;
  assert.equal((await a('PUT', '/profile', { ...profile, terms: 'New terms' })).body.terms, 'New terms');
});

test("one account cannot see or change another's data", async () => {
  const customer = (await a('GET', '/account')).body.customers[0];
  const account = (await b('GET', '/account')).body;
  assert.equal(account.invoices.length + account.customers.length, 0);
  assert.equal((await b('PUT', `/invoices/${saved.id}`, invoice('HACK'))).status, 404);
  assert.equal((await b('PUT', `/customers/${customer.id}`, { name: 'HACK' })).status, 404);
  await b('DELETE', `/invoices/${saved.id}`);
  await b('DELETE', `/customers/${customer.id}`);
  await b('DELETE', '/account/data');
  const mine = (await a('GET', '/account')).body;
  assert.equal(mine.invoices[0].invoiceDetails.number, 'T-1');
  assert.equal(mine.customers[0].name, 'Apex');
});

test('old browser data imports once, keeping duplicate copies', async () => {
  const old = (id, number, updatedAt, name) => ({
    ...invoice(number, { buyerDetails: { name, address: 'x', state: 'tamil nadu' } }), id, updatedAt, status: 'Draft',
  });
  const backup = {
    invoices: [old(1, 'INV-20260101-101010', '2026-01-01T00:00:00Z', 'Older'), old(2, 'INV-20260101-101010', '2026-01-02T00:00:00Z', 'Newer')],
    customers: [{ name: 'Zenith', state: 'Tamil Nadu', stateCode: '33' }, { name: 'zenith' }],
    items: [{ description: 'Yarn', rate: 1 }],
    templates: [{ name: 'Old', data: invoice('Z') }],
    settings: { logo: 'data:image/png;base64,AAAA' },
  };
  const first = (await b('POST', '/import', backup)).body;
  assert.deepEqual(first.added, { invoices: 2, customers: 1, items: 1, templates: 1, renumbered: 1 });
  const byNumber = Object.fromEntries(first.account.invoices.map(i => [i.invoiceDetails.number, i]));
  assert.equal(byNumber['INV-20260101-101010'].buyerDetails.name, 'Newer');
  assert.equal(byNumber['INV-20260101-101010-COPY2'].buyerDetails.name, 'Older');
  assert.equal(byNumber['INV-20260101-101010'].buyerDetails.stateCode, '33');
  assert.equal(first.account.profile.logo, 'data:image/png;base64,AAAA');
  const again = (await b('POST', '/import', backup)).body.added;
  assert.deepEqual(again, { invoices: 0, customers: 0, items: 0, templates: 0, renumbered: 1 });
});

test('logout ends the session, login works, and guessing is limited', async () => {
  assert.equal((await a('POST', '/auth/logout')).status, 204);
  assert.equal((await a('GET', '/account')).status, 401);
  assert.equal((await a('POST', '/auth/login', { email: emails[0], password: 'wrong' })).status, 401);
  assert.equal((await a('POST', '/auth/login', { email: emails[0], password: 'correct horse' })).status, 200);
  assert.equal((await a('GET', '/account')).status, 200);
  const statuses = [];
  for (let i = 0; i < 8; i++) statuses.push((await b('POST', '/auth/login', { email: emails[1], password: 'wrong' })).status);
  assert.equal(statuses.at(-1), 429);
});
