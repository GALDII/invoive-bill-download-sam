// Shared by the browser and the API server, so both apply the same rules
import { getGSTINError } from './gstin.js';
import { calculateTotals } from './invoice.js';

const isBlank = (value) => !String(value ?? '').trim();
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value));

export const validateParty = (party, prefix = '') => {
  const errors = {};
  if (isBlank(party?.name)) errors[`${prefix}name`] = 'Enter the business name';
  if (!isBlank(party?.gstin)) {
    const gstinError = getGSTINError(party.gstin);
    if (gstinError) errors[`${prefix}gstin`] = gstinError;
    else if (party.stateCode && Number(party.stateCode) !== Number(party.gstin.slice(0, 2))) {
      errors[`${prefix}state`] = `This GSTIN belongs to state ${party.gstin.slice(0, 2)}`;
    }
  }
  return errors;
};

/** Returns { fieldKey: message }; empty when the invoice is valid. */
export const validateInvoice = (invoice) => {
  const { sellerDetails, buyerDetails, invoiceDetails, items = [] } = invoice;
  const errors = {
    ...validateParty(sellerDetails, 'seller.'),
    ...validateParty(buyerDetails, 'buyer.'),
  };

  if (isBlank(sellerDetails?.gstin)) errors['seller.gstin'] = 'Enter your GSTIN';
  if (isBlank(buyerDetails?.address)) errors['buyer.address'] = 'Enter the buyer address';
  if (isBlank(buyerDetails?.stateCode)) errors['buyer.state'] = 'Choose the state; it decides IGST or CGST + SGST';

  if (isBlank(invoiceDetails?.number)) errors.number = 'Enter the invoice number';
  if (!isDate(invoiceDetails?.date)) errors.date = 'Enter the invoice date';
  if (invoiceDetails?.dueDate) {
    if (!isDate(invoiceDetails.dueDate)) errors.dueDate = 'Enter a valid date';
    else if (invoiceDetails.dueDate < invoiceDetails.date) errors.dueDate = 'Due date is before the invoice date';
  }

  if (items.length === 0) errors.items = 'Add at least one item';
  items.forEach((item, i) => {
    if (isBlank(item.description)) errors[`items.${i}.description`] = 'Enter the item name';
    if (!(Number(item.quantity) > 0)) errors[`items.${i}.quantity`] = 'Must be above 0';
    if (!(Number(item.rate) > 0)) errors[`items.${i}.rate`] = 'Must be above 0';
    if (!(Number(item.gstRate) >= 0 && Number(item.gstRate) <= 100)) errors[`items.${i}.gstRate`] = '0 to 100';
  });

  const paid = Number(invoice.amountPaid || 0);
  if (!(paid >= 0)) errors.amountPaid = 'Must be 0 or more';
  else if (paid > calculateTotals(items, sellerDetails, buyerDetails).roundedGrandTotal) {
    errors.amountPaid = 'More than the invoice total';
  }
  return errors;
};
