import express from 'express';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLogin, endSession, hashPassword, requireUser, startSession } from './auth.mjs';
import { prisma } from './db.mjs';
import { HttpError } from './errors.mjs';
import { importBackup } from './import.mjs';
import {
  customerOut, invoiceIn, invoiceOut, libraryItemIn, libraryItemOut, partyIn, profileIn, profileOut,
  templateDataIn, templateOut, text,
} from './records.mjs';
import { validateInvoice, validateParty } from '../src/utils/validation.js';

export const app = express();
app.disable('x-powered-by');
// Vercel always puts exactly one proxy in front, which sets the visitor's address
app.set('trust proxy', Number(process.env.TRUST_PROXY || process.env.VERCEL) || 'loopback');

const api = express.Router();
app.use('/api', api);

api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  // Other sites can't add this header, so they can't make changes with a visitor's cookie
  if (req.method !== 'GET' && req.get('X-Requested-With') !== 'fetch') throw new HttpError(403, 'Request blocked');
  next();
});

// --- Accounts ---
const smallBody = express.json({ limit: '50kb' });
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_LIMIT) || 20,
  message: { error: 'Too many attempts. Try again in 15 minutes.' },
});
const emailIn = (value) => text(value, 254).toLowerCase();
const DEFAULT_TERMS = '1. This is an electronically generated document.\n2. All disputes are subject to local jurisdiction.';

api.post('/auth/register', authLimit, smallBody, async (req, res) => {
  const email = emailIn(req.body?.email);
  const password = String(req.body?.password ?? '');
  const party = partyIn(req.body?.business);
  const fields = validateParty(party);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = 'Enter a valid email address';
  if (password.length < 8) fields.password = 'Use at least 8 characters';
  if (password.length > 200) fields.password = 'Use at most 200 characters';
  if (Object.keys(fields).length) throw new HttpError(400, 'Please check the highlighted fields', fields);

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, passwordHash, profile: { create: { ...party, terms: DEFAULT_TERMS } } },
  }).catch(rethrowDuplicate('email', 'An account with this email already exists'));
  await startSession(res, user.id);
  res.status(201).json({ email: user.email });
});

api.post('/auth/login', authLimit, smallBody, async (req, res) => {
  const user = await checkLogin(emailIn(req.body?.email), String(req.body?.password ?? '').slice(0, 200));
  await startSession(res, user.id);
  res.json({ email: user.email });
});

api.post('/auth/logout', async (req, res) => {
  await endSession(req, res);
  res.status(204).end();
});

// --- Everything below needs a signed-in user, and only ever touches that user's rows ---
api.use(requireUser, express.json({ limit: '25mb' }));

const loadAccount = async ({ id: userId, email }) => {
  const [profile, customers, items, templates, invoices] = await Promise.all([
    prisma.profile.findUniqueOrThrow({ where: { userId } }),
    prisma.customer.findMany({ where: { userId }, orderBy: { name: 'asc' } }),
    prisma.libraryItem.findMany({ where: { userId }, orderBy: { description: 'asc' } }),
    prisma.template.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    prisma.invoice.findMany({ where: { userId }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], include: { items: true } }),
  ]);
  return {
    user: { id: userId, email },
    profile: profileOut(profile),
    customers: customers.map(customerOut),
    items: items.map(libraryItemOut),
    templates: templates.map(templateOut),
    invoices: invoices.map(invoiceOut),
  };
};

api.get('/account', async (req, res) => res.json(await loadAccount(req.user)));

api.put('/profile', async (req, res) => {
  const data = profileIn(req.body ?? {});
  const fields = validateParty(data);
  if (Object.keys(fields).length) throw new HttpError(400, 'Please check the highlighted fields', fields);
  res.json(profileOut(await prisma.profile.update({ where: { userId: req.user.id }, data })));
});

const rethrowDuplicate = (field, message) => (error) => {
  if (error.code === 'P2002') throw new HttpError(409, message, { [field]: message });
  throw error;
};
const found = (count) => {
  if (!count) throw new HttpError(404, 'Not found. It may have been deleted on another device.');
};

const customerData = async (userId, body, id) => {
  const data = partyIn(body);
  const fields = validateParty(data);
  if (Object.keys(fields).length) throw new HttpError(400, 'Please check the highlighted fields', fields);
  const same = await prisma.customer.findFirst({
    where: { userId, name: { equals: data.name.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' }, NOT: { id } },
  });
  if (same) throw new HttpError(409, 'A customer with this name already exists', { name: 'A customer with this name already exists' });
  return data;
};
const libraryData = (_userId, body) => {
  const data = libraryItemIn(body);
  if (!data.description) throw new HttpError(400, 'Enter the item name', { description: 'Enter the item name' });
  return data;
};
const templateData = (_userId, body) => {
  const name = text(body?.name, 100);
  if (!name) throw new HttpError(400, 'Enter a template name', { name: 'Enter a template name' });
  return { name, data: templateDataIn(body.data) };
};

const crud = (route, model, toData, toClient) => {
  api.post(route, async (req, res) => {
    const data = await toData(req.user.id, req.body, '');
    res.status(201).json(toClient(await model.create({ data: { ...data, userId: req.user.id } })));
  });
  api.put(`${route}/:id`, async (req, res) => {
    const where = { id: req.params.id, userId: req.user.id };
    const { count } = await model.updateMany({ where, data: await toData(req.user.id, req.body, req.params.id) });
    found(count);
    res.json(toClient(await model.findFirstOrThrow({ where })));
  });
  api.delete(`${route}/:id`, async (req, res) => {
    await model.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
    res.status(204).end();
  });
};
crud('/customers', prisma.customer, customerData, customerOut);
crud('/items', prisma.libraryItem, libraryData, libraryItemOut);
crud('/templates', prisma.template, templateData, templateOut);

// --- Invoices ---
const invoiceData = (body) => {
  const fields = validateInvoice(body ?? {});
  if (Object.keys(fields).length) throw new HttpError(400, 'Please check the highlighted fields', fields);
  return invoiceIn(body);
};
const duplicateNumber = rethrowDuplicate('number', 'Another invoice already uses this number');

api.post('/invoices', async (req, res) => {
  const { row, items } = invoiceData(req.body);
  const invoice = await prisma.invoice.create({
    data: { ...row, userId: req.user.id, items: { create: items } },
    include: { items: true },
  }).catch(duplicateNumber);
  res.status(201).json(invoiceOut(invoice));
});

api.put('/invoices/:id', async (req, res) => {
  const { row, items } = invoiceData(req.body);
  const { id } = req.params;
  found(await prisma.invoice.count({ where: { id, userId: req.user.id } }));
  const invoice = await prisma.invoice.update({
    where: { id, userId: req.user.id },
    data: { ...row, items: { deleteMany: {}, create: items } },
    include: { items: true },
  }).catch(duplicateNumber);
  res.json(invoiceOut(invoice));
});

api.delete('/invoices/:id', async (req, res) => {
  await prisma.invoice.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
  res.status(204).end();
});

// --- Backup ---
api.post('/import', async (req, res) => {
  if (!req.body || typeof req.body !== 'object') throw new HttpError(400, 'This is not a backup file');
  const added = await importBackup(req.user.id, req.body);
  res.json({ added, account: await loadAccount(req.user) });
});

/** Clears invoices, customers, items and templates. The login and business details stay. */
api.delete('/account/data', async (req, res) => {
  const where = { userId: req.user.id };
  await prisma.$transaction([
    prisma.invoice.deleteMany({ where }),
    prisma.customer.deleteMany({ where }),
    prisma.libraryItem.deleteMany({ where }),
    prisma.template.deleteMany({ where }),
  ]);
  res.json(await loadAccount(req.user));
});

api.use((req, res) => res.status(404).json({ error: 'Not found' }));
api.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  return res.status(status).json({
    error: error instanceof HttpError ? error.message : status === 500 ? 'Something went wrong on the server' : 'Bad request',
    fields: error.fields,
  });
});

// In production the same server also delivers the built website
const build = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'build');
app.use(express.static(build));
