import { useCallback, useEffect, useRef, useState } from 'react';
import { useUndoRedo } from './useUndoRedo';
import { generateInvoiceNumber, getToday } from '../utils/invoice';
import { validateInvoice } from '../utils/validation';

export const blankItem = () => ({ description: '', hsn: '', quantity: 1, rate: '', gstRate: 5 });
export const blankParty = () => ({ name: '', address: '', gstin: '', state: '', stateCode: '' });

const pickParty = ({ name, address, gstin, state, stateCode }) => ({ name, address, gstin, state, stateCode });

const createBlankInvoice = ({ profile, invoices }) => ({
  status: 'Draft',
  amountPaid: 0,
  terms: profile.terms,
  sellerDetails: pickParty(profile),
  buyerDetails: blankParty(),
  invoiceDetails: { number: generateInvoiceNumber(invoices), date: getToday(), dueDate: '', reverseCharge: 'NO' },
  items: [blankItem()],
});

const draftKey = (account) => `invoiceDraft:${account.user.id}`;

/** What to show first: unsaved work from before a refresh, else a blank invoice. */
const createInitial = (account) => {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey(account)));
    const stored = draft?.id && account.invoices.find(inv => inv.id === draft.id);
    if (draft?.dirty && draft.invoice?.items) return { id: stored?.id ?? null, invoice: draft.invoice, saved: null };
    if (stored) return { id: stored.id, invoice: stored, saved: stored };
  } catch {
    // An unreadable draft is the same as no draft
  }
  const blank = createBlankInvoice(account);
  return { id: null, invoice: blank, saved: blank };
};

/** The invoice being edited: undo, validation, saving, auto-saving and drafts. */
export const useInvoiceEditor = (account, saveInvoice) => {
  const [initial] = useState(() => createInitial(account));
  const { state: invoice, setState: setInvoice, reset, undo, redo, canUndo, canRedo } = useUndoRedo(initial.invoice);
  // One object per opened invoice, so a slow save can't be applied to the invoice opened after it.
  // saved is the exact state last stored (or the untouched blank form).
  const docRef = useRef({ id: initial.id, saved: initial.saved });
  const queueRef = useRef(Promise.resolve());
  const [savesRunning, setSavesRunning] = useState(0);
  const [saveError, setSaveError] = useState(null);
  const [showErrors, setShowErrors] = useState(false);

  const { id } = docRef.current;
  const isDirty = invoice !== docRef.current.saved;
  const problems = validateInvoice(invoice);
  const isValid = Object.keys(problems).length === 0;
  const errors = { ...(showErrors ? problems : {}), ...(saveError?.invoice === invoice ? saveError.fields : {}) };

  const persist = useCallback((next) => {
    const doc = docRef.current;
    const run = queueRef.current.then(async () => {
      setSavesRunning(n => n + 1);
      try {
        const record = await saveInvoice({ ...next, id: doc.id });
        doc.id = record.id;
        doc.saved = next;
        setSaveError(null);
        return record;
      } catch (error) {
        setSaveError({ invoice: next, message: error.message, fields: error.fields });
        throw error;
      } finally {
        setSavesRunning(n => n - 1);
      }
    });
    queueRef.current = run.catch(() => {});
    return run;
  }, [saveInvoice]);

  const open = useCallback((next, { id: nextId = null, isUnsaved = false } = {}) => {
    docRef.current = { id: nextId, saved: isUnsaved ? null : next };
    setSaveError(null);
    setShowErrors(false);
    reset(next);
  }, [reset]);

  // An untouched blank form follows changes to the business details and the number series
  const invoiceRef = useRef(invoice);
  invoiceRef.current = invoice;
  const { profile, invoices } = account;
  useEffect(() => {
    const doc = docRef.current;
    if (!doc.id && doc.saved === invoiceRef.current) open(createBlankInvoice({ profile, invoices }));
  }, [profile, invoices, open]);

  // Keep a copy in this browser until it is stored, so a refresh never loses work
  useEffect(() => {
    if (id || isDirty) {
      localStorage.setItem(draftKey(account), JSON.stringify({ id, dirty: isDirty, invoice }));
    } else {
      localStorage.removeItem(draftKey(account));
    }
  }, [account, id, invoice, isDirty]);

  // Invoices that are already stored save themselves
  useEffect(() => {
    if (!id || !isDirty || !isValid) return undefined;
    const timer = setTimeout(() => persist(invoice).catch(() => {}), 2000);
    return () => clearTimeout(timer);
  }, [id, invoice, isDirty, isValid, persist]);

  /** Save now. Returns false, with the errors shown, when something needs fixing. */
  const save = async (next = invoice) => {
    setShowErrors(true);
    if (Object.keys(validateInvoice(next)).length) return false;
    if (next !== invoice) setInvoice(next);
    if (next === docRef.current.saved) return true;
    await persist(next);
    return true;
  };

  /** Call before opening something else. Returns false if the user wants to stay. */
  const leave = async () => {
    if (!isDirty) return true;
    if (id && isValid) {
      try {
        await persist(invoice);
        return true;
      } catch {
        // Ask below
      }
    }
    return window.confirm(id
      ? 'Your latest changes to this invoice are not saved. Discard them?'
      : 'This invoice has not been saved. Discard it?');
  };

  const openBlank = () => open(createBlankInvoice(account));

  /** Start a new invoice from a saved invoice or a template. */
  const openCopy = ({ buyerDetails, items, terms, sellerDetails }) => {
    const blank = createBlankInvoice(account);
    open({
      ...blank,
      sellerDetails: sellerDetails || blank.sellerDetails,
      buyerDetails: { ...blank.buyerDetails, ...buyerDetails },
      items: items?.length ? items : blank.items,
      terms: terms || blank.terms,
    }, { isUnsaved: true });
  };

  const discardDraft = () => localStorage.removeItem(draftKey(account));

  const saveState = savesRunning > 0 ? 'saving' : !isDirty ? (id ? 'saved' : 'new') : saveError ? 'failed' : 'unsaved';

  return {
    id, invoice, setInvoice, errors, saveState, saveMessage: saveError?.message,
    undo, redo, canUndo, canRedo,
    save, leave, openBlank, openCopy, discardDraft,
    openSaved: (record) => open(record, { id: record.id }),
  };
};
