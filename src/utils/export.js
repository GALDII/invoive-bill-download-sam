const download = (content, type, filename) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

const INVOICE_COLUMNS = [
  ['Invoice Number', inv => inv.invoiceDetails.number],
  ['Date', inv => inv.invoiceDetails.date],
  ['Due Date', inv => inv.invoiceDetails.dueDate],
  ['Buyer Name', inv => inv.buyerDetails.name],
  ['Buyer GSTIN', inv => inv.buyerDetails.gstin],
  ['Buyer State', inv => inv.buyerDetails.state],
  ['Seller Name', inv => inv.sellerDetails.name],
  ['Subtotal', inv => inv.totals.subtotal],
  ['CGST', inv => inv.totals.totalCgst],
  ['SGST', inv => inv.totals.totalSgst],
  ['IGST', inv => inv.totals.totalIgst],
  ['Grand Total', inv => inv.totals.roundedGrandTotal],
  ['Amount Received', inv => inv.amountPaid],
  ['Status', inv => inv.status],
];

export const invoiceTable = (invoices) => [
  INVOICE_COLUMNS.map(([header]) => header),
  ...invoices.map(inv => INVOICE_COLUMNS.map(([, read]) => read(inv))),
];

const csvCell = (value) => {
  const cell = String(value ?? '');
  return /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
};

export const exportCSV = (rows, name) =>
  // The leading BOM makes Excel read the file as UTF-8
  download(`\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8', `${name}.csv`);

/** sheets: { sheetName: rows } where the first row holds the headers */
export const exportExcel = async (sheets, name) => {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  Object.entries(sheets).forEach(([sheetName, rows]) =>
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), sheetName));
  XLSX.writeFile(workbook, `${name}.xlsx`);
};

export const exportBackup = ({ invoices, customers, items, templates, profile }) =>
  download(
    JSON.stringify({ invoices, customers, items, templates, settings: { profile }, exportedAt: new Date().toISOString() }, null, 2),
    'application/json',
    `invoice-backup-${new Date().toISOString().slice(0, 10)}.json`,
  );
