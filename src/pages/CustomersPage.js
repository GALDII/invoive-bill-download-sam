import React, { useMemo, useState } from 'react';
import { Pencil, Trash2, UserPlus } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PartyFields from '../components/PartyFields';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Field from '../components/ui/Field';
import Modal from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';
import { useForm } from '../hooks/useForm';
import { blankParty } from '../hooks/useInvoiceEditor';
import { formatCurrency } from '../utils/format';
import { summarize } from '../utils/reports';

const CustomerForm = ({ customer, onSave, onClose }) => {
  const { showToast } = useToast();
  const form = useForm(customer, async (values) => {
    await onSave(values);
    showToast('Customer saved', 'success');
    onClose();
  });
  return (
    <Modal title={customer.id ? 'Edit customer' : 'New customer'} onClose={onClose}>
      <form onSubmit={form.handleSubmit} noValidate className="space-y-6">
        <PartyFields party={form.values} onChange={form.setValues} errors={form.errors} />
        {form.message && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{form.message}</p>}
        <Button type="submit" className="w-full" disabled={form.isBusy}>Save customer</Button>
      </form>
    </Modal>
  );
};

const CustomersPage = ({ account, actions, attempt }) => {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const billing = useMemo(
    () => new Map(summarize(account.invoices, '').customers.map(c => [c.name.toLowerCase(), c])),
    [account.invoices],
  );
  const shown = account.customers.filter(c =>
    `${c.name} ${c.gstin} ${c.address} ${c.state}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <>
      <PageHeader title="Customers">
        <Button onClick={() => setEditing(blankParty())}><UserPlus size={16} /> New customer</Button>
      </PageHeader>
      <Card>
        <Field label="Search" type="search" className="mb-6 max-w-md" placeholder="Name, GSTIN or place" value={query} onChange={(e) => setQuery(e.target.value)} />
        {shown.length === 0 ? (
          <EmptyState title={query ? 'No customers match this search' : 'No customers yet'}>
            {query ? <Button variant="secondary" onClick={() => setQuery('')}>Clear search</Button> : 'Add one here, or save a buyer while making an invoice.'}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-gray-200 dark:divide-slate-700 border-t border-gray-200 dark:border-slate-700">
            {shown.map(customer => {
              const billed = billing.get(customer.name.toLowerCase());
              return (
                <li key={customer.id} className="py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 basis-60">
                    <div className="font-semibold">{customer.name}</div>
                    <div className="text-sm text-gray-600 dark:text-gray-400">
                      {customer.gstin && <span className="font-mono">{customer.gstin}</span>}{customer.gstin && customer.state && ' · '}{customer.state}
                    </div>
                    <div className="text-sm text-gray-500 dark:text-gray-400 break-words">{customer.address}</div>
                  </div>
                  <div className="text-sm text-right tabular-nums">
                    {billed ? (
                      <>
                        <span className="font-semibold">{formatCurrency(billed.total)}</span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400">{billed.count} billed · {formatCurrency(billed.unpaid)} unpaid</span>
                      </>
                    ) : <span className="text-gray-500 dark:text-gray-400">Not billed yet</span>}
                  </div>
                  <div className="flex">
                    <Button variant="ghost" className="!px-3" label={`Edit ${customer.name}`} onClick={() => setEditing(customer)}><Pencil size={16} /></Button>
                    <Button variant="ghost" className="!px-3" label={`Delete ${customer.name}`} onClick={() => setDeleting(customer)}><Trash2 size={16} /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {editing && <CustomerForm customer={editing} onSave={actions.customers.save} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          title="Delete customer"
          message={`Delete ${deleting.name}? Their invoices are kept.`}
          confirmText="Delete customer"
          onClose={() => setDeleting(null)}
          onConfirm={() => attempt(() => actions.customers.remove(deleting.id), 'Customer deleted')}
        />
      )}
    </>
  );
};

export default CustomersPage;
