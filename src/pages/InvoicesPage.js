import React, { useState } from 'react';
import { Copy, Download, FilePlus2, LayoutTemplate, Pencil, Trash2 } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Field, { inputClass } from '../components/ui/Field';
import Modal from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';
import { formatDate } from '../utils/date';
import { exportCSV, exportExcel, invoiceTable } from '../utils/export';
import { formatCurrency } from '../utils/format';
import { getBalance, getDisplayStatus } from '../utils/invoice';

const NO_FILTERS = { query: '', status: '', from: '', to: '' };

const matches = (inv, { query, status, from, to }) => {
  const text = `${inv.invoiceDetails.number} ${inv.buyerDetails.name} ${inv.buyerDetails.gstin}`.toLowerCase();
  return text.includes(query.trim().toLowerCase())
    && (!status || getDisplayStatus(inv) === status)
    && (!from || inv.invoiceDetails.date >= from)
    && (!to || inv.invoiceDetails.date <= to);
};

const InvoicesPage = ({ account, onNew, onOpen, onDuplicate, onDelete, onStatusChange, onUseTemplate, onDeleteTemplate }) => {
  const { showToast } = useToast();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [deleting, setDeleting] = useState(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const { invoices, templates } = account;
  const shown = invoices.filter(inv => matches(inv, filters));
  const isFiltered = Object.values(filters).some(Boolean);
  const setFilter = (key) => (e) => setFilters({ ...filters, [key]: e.target.value });

  const handleExcel = async () => {
    try {
      await exportExcel({ Invoices: invoiceTable(shown) }, 'invoices');
    } catch (error) {
      showToast(`Export failed: ${error.message}`, 'error');
    }
  };

  return (
    <>
      <PageHeader title="Invoices">
        <Button variant="secondary" onClick={() => setShowTemplates(true)}><LayoutTemplate size={16} /> Templates</Button>
        <Button variant="secondary" disabled={!shown.length} onClick={() => exportCSV(invoiceTable(shown), 'invoices')}><Download size={16} /> CSV</Button>
        <Button variant="secondary" disabled={!shown.length} onClick={handleExcel}><Download size={16} /> Excel</Button>
        <Button onClick={onNew}><FilePlus2 size={16} /> New invoice</Button>
      </PageHeader>

      <Card>
        <div className="grid grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr] gap-3 mb-6">
          <Field label="Search" type="search" className="col-span-2 lg:col-span-1" placeholder="Number, customer or GSTIN" value={filters.query} onChange={setFilter('query')} />
          <Field label="Status" as="select" className="col-span-2 lg:col-span-1" value={filters.status} onChange={setFilter('status')}>
            <option value="">All</option>
            {['Draft', 'Sent', 'Overdue', 'Paid'].map(s => <option key={s}>{s}</option>)}
          </Field>
          <Field label="From" type="date" value={filters.from} onChange={setFilter('from')} />
          <Field label="To" type="date" value={filters.to} onChange={setFilter('to')} />
        </div>

        {shown.length === 0 ? (
          <EmptyState title={isFiltered ? 'No invoices match these filters' : 'No invoices yet'}>
            {isFiltered
              ? <Button variant="secondary" onClick={() => setFilters(NO_FILTERS)}>Clear filters</Button>
              : <Button onClick={onNew}><FilePlus2 size={16} /> Create an invoice</Button>}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-gray-200 dark:divide-slate-700 border-t border-gray-200 dark:border-slate-700">
            {shown.map(inv => {
              const { number, date, dueDate } = inv.invoiceDetails;
              const balance = getBalance(inv);
              return (
                <li key={inv.id} className="py-4 grid grid-cols-2 lg:grid-cols-[minmax(0,2fr)_1fr_1fr_8rem_auto] gap-x-4 gap-y-3 items-center">
                  <div className="col-span-2 lg:col-span-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold font-mono text-sm">{number}</span>
                      <StatusBadge invoice={inv} />
                    </div>
                    <div className="truncate text-sm text-gray-600 dark:text-gray-400">{inv.buyerDetails.name || 'No buyer name'}</div>
                  </div>
                  <div className="text-sm">
                    {formatDate(date)}
                    {dueDate && <span className="block text-xs text-gray-500 dark:text-gray-400">Due {formatDate(dueDate)}</span>}
                  </div>
                  <div className="text-right text-sm font-semibold tabular-nums">
                    {formatCurrency(inv.totals.roundedGrandTotal)}
                    {inv.status === 'Sent' && balance < inv.totals.roundedGrandTotal && (
                      <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{formatCurrency(balance)} left</span>
                    )}
                  </div>
                  <select
                    aria-label={`Status of ${number}`}
                    value={inv.status}
                    onChange={(e) => onStatusChange(inv, e.target.value)}
                    className={inputClass(false, '!py-2')}
                  >
                    {['Draft', 'Sent', 'Paid'].map(s => <option key={s}>{s}</option>)}
                  </select>
                  <div className="flex justify-end">
                    <Button variant="ghost" className="!px-3" label={`Edit ${number}`} onClick={() => onOpen(inv)}><Pencil size={16} /></Button>
                    <Button variant="ghost" className="!px-3" label={`Duplicate ${number}`} onClick={() => onDuplicate(inv)}><Copy size={16} /></Button>
                    <Button variant="ghost" className="!px-3" label={`Delete ${number}`} onClick={() => setDeleting(inv)}><Trash2 size={16} /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {showTemplates && (
        <Modal title="Templates" onClose={() => setShowTemplates(false)}>
          {templates.length === 0 ? (
            <EmptyState title="No templates yet">Open an invoice and choose “Save as template” to reuse its buyer, items and terms.</EmptyState>
          ) : (
            <ul className="divide-y divide-gray-200 dark:divide-slate-700">
              {templates.map(template => (
                <li key={template.id} className="py-3 flex items-center justify-between gap-3">
                  <span className="font-medium min-w-0 truncate">{template.name}</span>
                  <span className="flex gap-1">
                    <Button variant="secondary" onClick={() => { setShowTemplates(false); onUseTemplate(template); }}>Use</Button>
                    <Button variant="ghost" className="!px-3" label={`Delete template ${template.name}`} onClick={() => onDeleteTemplate(template)}><Trash2 size={16} /></Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete invoice"
          message={`Delete ${deleting.invoiceDetails.number} for ${deleting.buyerDetails.name}? This cannot be undone.`}
          confirmText="Delete invoice"
          onClose={() => setDeleting(null)}
          onConfirm={() => onDelete(deleting)}
        />
      )}
    </>
  );
};

export default InvoicesPage;
