import { randomUUID } from 'node:crypto';
import { prisma } from './db.mjs';
import { customerOut, invoiceIn, libraryItemIn, partyIn, profileIn, profileOut, templateDataIn, text } from './records.mjs';

const list = (value) => (Array.isArray(value) ? value.filter(v => v && typeof v === 'object').slice(0, 20_000) : []);
const timeOf = (record) => {
  const time = Date.parse(record.updatedAt || record.savedAt || record.createdAt || '');
  return new Date(Number.isNaN(time) ? 0 : time);
};
const itemKey = (item) => `${item.description.toLowerCase()}|${item.hsn}|${Number(item.rate)}`;

/**
 * Merge a backup (or the data an older version kept in the browser) into an account.
 * Nothing already saved is removed; for the same invoice number the newest copy wins.
 */
export const importBackup = async (userId, backup) => {
  const [profile, customers, items, templates, invoices] = await Promise.all([
    prisma.profile.findUnique({ where: { userId } }),
    prisma.customer.findMany({ where: { userId } }),
    prisma.libraryItem.findMany({ where: { userId } }),
    prisma.template.findMany({ where: { userId } }),
    prisma.invoice.findMany({ where: { userId }, select: { id: true, number: true, updatedAt: true } }),
  ]);
  const work = [];

  // The first copy of a number seen is the newest. Older versions could save one invoice
  // several times under one number; those copies are kept under a changed number.
  const existing = new Map(invoices.map(inv => [inv.number, inv]));
  const seen = new Set();
  const replaced = [];
  const invoiceRows = [];
  const itemRows = [];
  let renumbered = 0;
  list(backup.invoices).sort((a, b) => timeOf(b) - timeOf(a)).forEach(source => {
    const { row, items: lines } = invoiceIn(source);
    const base = row.number || 'IMPORTED';
    row.number = base;
    for (let copy = 2; seen.has(row.number); copy++) row.number = `${base}-COPY${copy}`;
    if (row.number !== base) renumbered++;
    seen.add(row.number);

    const updatedAt = timeOf(source);
    const current = existing.get(row.number);
    if (current && current.updatedAt >= updatedAt) return;
    if (current) replaced.push(current.id);
    const id = randomUUID();
    invoiceRows.push({ ...row, id, userId, updatedAt });
    itemRows.push(...lines.map(line => ({ ...line, invoiceId: id })));
  });
  if (replaced.length) work.push(prisma.invoice.deleteMany({ where: { userId, id: { in: replaced } } }));
  if (invoiceRows.length) work.push(prisma.invoice.createMany({ data: invoiceRows }));
  if (itemRows.length) work.push(prisma.invoiceItem.createMany({ data: itemRows }));

  const names = new Set(customers.map(c => customerOut(c).name.toLowerCase()));
  const customerRows = list(backup.customers).map(partyIn).filter(c => {
    const key = c.name.toLowerCase();
    return key && !names.has(key) && names.add(key);
  });
  if (customerRows.length) work.push(prisma.customer.createMany({ data: customerRows.map(c => ({ ...c, userId })) }));

  const itemKeys = new Set(items.map(itemKey));
  const libraryRows = list(backup.items).map(libraryItemIn).filter(item => {
    const key = itemKey(item);
    return item.description && !itemKeys.has(key) && itemKeys.add(key);
  });
  if (libraryRows.length) work.push(prisma.libraryItem.createMany({ data: libraryRows.map(i => ({ ...i, userId })) }));

  const templateNames = new Set(templates.map(t => t.name));
  const templateRows = list(backup.templates)
    .map(t => ({ userId, name: text(t.name, 100), data: templateDataIn(t.data) }))
    .filter(t => t.name && !templateNames.has(t.name) && templateNames.add(t.name));
  if (templateRows.length) work.push(prisma.template.createMany({ data: templateRows }));

  // Only fill in business details that are still empty
  const incoming = backup.settings?.profile ?? {};
  const filled = Object.fromEntries(Object.entries(profileOut(profile)).map(([key, value]) => [key, value || incoming[key]]));
  const legacyLogo = backup.settings?.logo;
  work.push(prisma.profile.update({
    where: { userId },
    data: profileIn({ ...filled, logo: filled.logo || legacyLogo, showLogo: profile.showLogo }),
  }));

  await prisma.$transaction(work);
  return {
    invoices: invoiceRows.length,
    customers: customerRows.length,
    items: libraryRows.length,
    templates: templateRows.length,
    renumbered,
  };
};
