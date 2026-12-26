// Before accounts existed, everything was kept in this browser. This finds it so it can be imported.
const DONE_KEY = 'legacyImportDone';

const read = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

export const readLegacyData = () => {
  if (localStorage.getItem(DONE_KEY)) return null;
  const invoices = read('invoiceHistory');
  const data = {
    invoices,
    customers: read('invoiceAppCustomers'),
    items: read('itemLibrary'),
    templates: read('invoiceTemplates'),
    settings: { logo: localStorage.getItem('companyLogo'), profile: invoices[0]?.sellerDetails },
  };
  const count = data.invoices.length + data.customers.length + data.items.length + data.templates.length;
  return count ? data : null;
};

/** The old copy stays in the browser as a backup; it just isn't offered again. */
export const markLegacyImported = () => localStorage.setItem(DONE_KEY, new Date().toISOString());
