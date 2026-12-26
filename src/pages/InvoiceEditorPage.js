import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, FileDown, FilePlus2, LayoutTemplate, Printer, Redo2, RefreshCw, Save, Undo2, User, Wallet } from 'lucide-react';
import InvoiceItems from '../components/InvoiceItems';
import PageHeader from '../components/PageHeader';
import PartyFields from '../components/PartyFields';
import PdfPreview from '../components/PdfPreview';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Field from '../components/ui/Field';
import Modal from '../components/ui/Modal';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { convertAmountToWords, formatCurrency } from '../utils/format';
import { calculateTotals, generateInvoiceNumber, getBalance } from '../utils/invoice';
import { downloadPDF, printPDF } from '../utils/pdfGenerator';

const SAVE_TEXT = {
  new: '',
  unsaved: 'Not saved yet',
  saving: 'Saving…',
  saved: 'All changes saved',
};

const InvoiceEditorPage = ({ account, actions, editor, attempt, onNew }) => {
  const { invoice, setInvoice, errors, undo, redo, canUndo, canRedo } = editor;
  const { sellerDetails, buyerDetails, invoiceDetails, items } = invoice;
  const [isBusy, setIsBusy] = useState(false);
  const [templateName, setTemplateName] = useState(null);
  const [showSeller, setShowSeller] = useState(false);
  const formRef = useRef(null);
  const hasPreview = useMediaQuery('(min-width: 1280px)');

  const totals = useMemo(() => calculateTotals(items, sellerDetails, buyerDetails), [items, sellerDetails, buyerDetails]);
  const change = (changes) => setInvoice({ ...invoice, ...changes });
  const changeDetails = (changes) => change({ invoiceDetails: { ...invoiceDetails, ...changes } });
  const sellerHasErrors = Object.keys(errors).some(key => key.startsWith('seller.'));

  const customerOptions = useMemo(() => account.customers.map(customer => ({
    key: customer.id,
    label: customer.name,
    detail: [customer.gstin, customer.state].filter(Boolean).join(' · '),
    value: customer,
  })), [account.customers]);
  const savedCustomer = account.customers.find(c => c.name.toLowerCase() === buyerDetails.name.trim().toLowerCase());
  const isCustomerCurrent = savedCustomer
    && ['address', 'gstin', 'stateCode'].every(key => savedCustomer[key] === buyerDetails[key].trim());

  const [failedSaves, setFailedSaves] = useState(0);
  useEffect(() => {
    if (failedSaves) formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [failedSaves]);

  /** Saves, then runs the next step. Shows field errors, or the server's message, when it can't. */
  const saveThen = async (next, success, action) => {
    setIsBusy(true);
    let saved = false;
    await attempt(async () => {
      saved = await editor.save(next);
      if (!saved) throw new Error('Please fix the highlighted fields');
      await action?.();
    }, success);
    if (!saved) setFailedSaves(n => n + 1);
    setIsBusy(false);
    return saved;
  };
  // Giving the invoice to a buyer is what issues it
  const issued = invoice.status === 'Draft' ? { ...invoice, status: 'Sent' } : invoice;

  const handleSave = () => saveThen(invoice, 'Invoice saved');
  const handleDownload = () => saveThen(issued, 'PDF downloaded', () => downloadPDF(issued, account.profile));
  const handlePrint = async () => {
    const printWindow = window.open('', '_blank');
    const printed = await saveThen(issued, '', () => {
      if (!printWindow) throw new Error('Allow pop-ups for this site to print');
      printPDF(issued, account.profile, printWindow);
    });
    if (!printed) printWindow?.close();
  };

  useKeyboardShortcuts([
    { key: 's', ctrl: true, action: handleSave },
    { key: 'p', ctrl: true, action: handlePrint },
    { key: 'z', ctrl: true, action: undo },
    { key: 'z', ctrl: true, shift: true, action: redo },
  ]);

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    const saved = await attempt(
      () => actions.templates.save({ name: templateName, data: { buyerDetails, items, terms: invoice.terms } }),
      'Template saved',
    );
    if (saved) setTemplateName(null);
  };

  return (
    <>
      <PageHeader title={editor.id ? `Invoice ${invoiceDetails.number}` : 'New invoice'}>
        <Button variant="secondary" onClick={() => setTemplateName(buyerDetails.name)}><LayoutTemplate size={16} /> Save as template</Button>
        {editor.saveState !== 'new' && <Button variant="secondary" onClick={onNew}><FilePlus2 size={16} /> Start new</Button>}
      </PageHeader>

      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_30rem] gap-6 items-start pb-24">
        <div ref={formRef} className="space-y-6">
          <Card>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="Invoice number" error={errors.number}>
                {(control) => (
                  <div className="flex gap-1">
                    <input {...control} className={`${control.className} font-mono`} maxLength={50} value={invoiceDetails.number} onChange={(e) => changeDetails({ number: e.target.value })} />
                    <Button variant="ghost" className="!px-3" label="Use the next number" onClick={() => changeDetails({ number: generateInvoiceNumber(account.invoices, invoiceDetails.date) })}>
                      <RefreshCw size={16} />
                    </Button>
                  </div>
                )}
              </Field>
              <Field label="Invoice date" type="date" error={errors.date} value={invoiceDetails.date} onChange={(e) => changeDetails({ date: e.target.value })} />
              <Field label="Due date (optional)" type="date" error={errors.dueDate} value={invoiceDetails.dueDate} onChange={(e) => changeDetails({ dueDate: e.target.value })} />
            </div>
          </Card>

          <Card
            title="Buyer"
            icon={User}
            action={buyerDetails.name.trim() && !isCustomerCurrent && (
              <Button
                variant="secondary"
                className="!py-1.5"
                onClick={() => attempt(() => actions.customers.save({ ...buyerDetails, id: savedCustomer?.id }), savedCustomer ? 'Customer updated' : 'Customer saved')}
              >
                {savedCustomer ? 'Update customer' : 'Save customer'}
              </Button>
            )}
          >
            <PartyFields
              party={buyerDetails}
              prefix="buyer."
              errors={errors}
              onChange={(party) => change({ buyerDetails: party })}
              suggestions={customerOptions}
              onSuggestion={({ name, address, gstin, state, stateCode }) => change({ buyerDetails: { name, address, gstin, state, stateCode } })}
            />
          </Card>

          <InvoiceItems items={items} errors={errors} library={account.items} invoices={account.invoices} onChange={(next) => change({ items: next })} />

          <Card title="Totals and payment" icon={Wallet}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="grid grid-cols-2 gap-4 content-start">
                <Field label="Status" as="select" value={invoice.status} onChange={(e) => change({ status: e.target.value })}>
                  {['Draft', 'Sent', 'Paid'].map(s => <option key={s}>{s}</option>)}
                </Field>
                <Field
                  label="Received (₹)"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  error={errors.amountPaid}
                  inputClassName="text-right"
                  value={invoice.amountPaid}
                  onChange={(e) => change({ amountPaid: e.target.value === '' ? '' : Number(e.target.value) })}
                />
                <p className="col-span-2 text-sm text-gray-600 dark:text-gray-400">{convertAmountToWords(totals.roundedGrandTotal)}</p>
              </div>
              <dl className="space-y-2 text-sm">
                {[
                  ['Subtotal', totals.subtotal],
                  ...(totals.isInterState ? [['IGST', totals.totalIgst]] : [['CGST', totals.totalCgst], ['SGST', totals.totalSgst]]),
                  ['Round off', totals.roundOffAmount],
                ].map(([label, amount]) => (
                  <div key={label} className="flex justify-between text-gray-600 dark:text-gray-400">
                    <dt>{label}</dt><dd className="tabular-nums">{formatCurrency(amount)}</dd>
                  </div>
                ))}
                <div className="flex justify-between pt-2 border-t border-gray-200 dark:border-slate-700 text-base font-bold">
                  <dt>Total</dt><dd className="tabular-nums">{formatCurrency(totals.roundedGrandTotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Balance due</dt><dd className="tabular-nums">{formatCurrency(getBalance({ ...invoice, totals }))}</dd>
                </div>
              </dl>
            </div>
          </Card>

          <Card
            title={`Seller: ${sellerDetails.name || 'not set'}`}
            icon={Building2}
            action={<Button variant="ghost" className="!py-1.5" aria-expanded={showSeller || sellerHasErrors} onClick={() => setShowSeller(!showSeller)}>{showSeller || sellerHasErrors ? 'Hide' : 'Edit for this invoice'}</Button>}
          >
            {showSeller || sellerHasErrors
              ? <PartyFields party={sellerDetails} prefix="seller." errors={errors} onChange={(party) => change({ sellerDetails: party })} />
              : <p className="text-sm text-gray-600 dark:text-gray-400">{[sellerDetails.address, sellerDetails.gstin && `GSTIN ${sellerDetails.gstin}`].filter(Boolean).join(' · ') || 'Add your business details in Settings.'}</p>}
          </Card>

          <Card>
            <Field label="Terms and conditions" as="textarea" rows={3} maxLength={2000} hint="Change the default for new invoices in Settings" value={invoice.terms} onChange={(e) => change({ terms: e.target.value })} />
          </Card>
        </div>

        {hasPreview && (
          <aside aria-label="Preview" className="sticky top-20 h-[calc(100vh-11rem)]">
            <PdfPreview invoice={invoice} profile={account.profile} />
          </aside>
        )}
      </div>

      <div role="region" aria-label="Invoice actions" className="fixed inset-x-0 bottom-16 lg:bottom-0 z-20 bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-700">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-lg sm:text-xl font-bold tabular-nums">{formatCurrency(totals.roundedGrandTotal)}</div>
            <div role="status" className={`text-xs truncate ${editor.saveState === 'failed' ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'}`}>
              {editor.saveState === 'failed' ? `Not saved: ${editor.saveMessage}` : SAVE_TEXT[editor.saveState]}
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <Button variant="ghost" className="!px-3 hidden sm:inline-flex" label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}><Undo2 size={18} /></Button>
            <Button variant="ghost" className="!px-3 hidden sm:inline-flex" label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo}><Redo2 size={18} /></Button>
            <Button variant="secondary" className="!px-3" label="Print (Ctrl+P)" disabled={isBusy} onClick={handlePrint}><Printer size={18} /></Button>
            <Button variant="secondary" disabled={isBusy} onClick={handleSave} title="Save (Ctrl+S)"><Save size={18} className="hidden sm:block" /> Save</Button>
            <Button disabled={isBusy} onClick={handleDownload} title="Download PDF"><FileDown size={18} /> PDF</Button>
          </div>
        </div>
      </div>

      {templateName !== null && (
        <Modal title="Save as template" size="sm" onClose={() => setTemplateName(null)}>
          <form onSubmit={handleSaveTemplate} className="space-y-4">
            <Field label="Template name" value={templateName} maxLength={100} onChange={(e) => setTemplateName(e.target.value)} hint="Keeps the buyer, items and terms. Each use gets a new number and date." />
            <Button type="submit" className="w-full">Save template</Button>
          </form>
        </Modal>
      )}
    </>
  );
};

export default InvoiceEditorPage;
