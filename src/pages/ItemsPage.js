import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Field from '../components/ui/Field';
import Modal from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';
import { useForm } from '../hooks/useForm';
import { formatCurrency } from '../utils/format';

const blankLibraryItem = { description: '', hsn: '', quantity: 1, rate: '', gstRate: 5, category: '' };

const ItemForm = ({ item, categories, onSave, onClose }) => {
  const { showToast } = useToast();
  const form = useForm(item, async (values) => {
    await onSave(values);
    showToast('Item saved', 'success');
    onClose();
  });
  const props = (field) => ({
    value: form.values[field],
    error: form.errors[field],
    onChange: (e) => form.setValues({ ...form.values, [field]: e.target.value }),
  });
  const number = { type: 'number', inputMode: 'decimal', min: '0', step: 'any' };
  return (
    <Modal title={item.id ? 'Edit item' : 'New item'} onClose={onClose}>
      <form onSubmit={form.handleSubmit} noValidate className="grid grid-cols-2 gap-4">
        <Field label="Item name" className="col-span-2" {...props('description')} />
        <Field label="HSN/SAC" inputClassName="font-mono" {...props('hsn')} />
        <Field label="Category (optional)" list="item-categories" {...props('category')} />
        <datalist id="item-categories">{categories.map(c => <option key={c} value={c} />)}</datalist>
        <Field label="Rate (₹)" {...number} {...props('rate')} />
        <Field label="GST %" max="100" {...number} {...props('gstRate')} />
        {form.message && <p role="alert" className="col-span-2 text-sm text-red-600 dark:text-red-400">{form.message}</p>}
        <Button type="submit" className="col-span-2" disabled={form.isBusy}>Save item</Button>
      </form>
    </Modal>
  );
};

const ItemsPage = ({ account, actions, attempt }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState([]);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const categories = [...new Set(account.items.map(i => i.category).filter(Boolean))].sort();
  const shown = account.items.filter(item =>
    (!category || item.category === category)
    && `${item.description} ${item.hsn}`.toLowerCase().includes(query.trim().toLowerCase()));
  // Only what is on screen can be deleted
  const chosen = shown.filter(item => selected.includes(item.id));

  return (
    <>
      <PageHeader title="Items">
        {chosen.length > 0 && <Button variant="danger" onClick={() => setDeleting(chosen)}><Trash2 size={16} /> Delete {chosen.length} selected</Button>}
        <Button onClick={() => setEditing(blankLibraryItem)}><Plus size={16} /> New item</Button>
      </PageHeader>
      <Card>
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">Start typing one of these names on an invoice to fill in its HSN, rate and GST.</p>
        <div className="grid sm:grid-cols-2 gap-3 mb-6 max-w-2xl">
          <Field label="Search" type="search" placeholder="Name or HSN" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Field label="Category" as="select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map(c => <option key={c}>{c}</option>)}
          </Field>
        </div>
        {shown.length === 0 ? (
          <EmptyState title={account.items.length ? 'No items match' : 'No items yet'}>
            {!account.items.length && 'Add the products you sell most often.'}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-gray-200 dark:divide-slate-700 border-t border-gray-200 dark:border-slate-700">
            {shown.map(item => (
              <li key={item.id} className="py-3 flex items-center gap-3">
                <input
                  type="checkbox"
                  aria-label={`Select ${item.description}`}
                  className="h-5 w-5 accent-orange-600"
                  checked={selected.includes(item.id)}
                  onChange={(e) => setSelected(e.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id))}
                />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold break-words">{item.description}</div>
                  <div className="text-sm text-gray-600 dark:text-gray-400">
                    {[item.hsn && `HSN ${item.hsn}`, formatCurrency(item.rate), `GST ${item.gstRate}%`, item.category].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <Button variant="ghost" className="!px-3" label={`Edit ${item.description}`} onClick={() => setEditing(item)}><Pencil size={16} /></Button>
                <Button variant="ghost" className="!px-3" label={`Delete ${item.description}`} onClick={() => setDeleting([item])}><Trash2 size={16} /></Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {editing && <ItemForm item={editing} categories={categories} onSave={actions.items.save} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          title={deleting.length === 1 ? 'Delete item' : `Delete ${deleting.length} items`}
          message={`Delete ${deleting.length === 1 ? deleting[0].description : 'the selected items'}? Invoices that use ${deleting.length === 1 ? 'it' : 'them'} are kept.`}
          confirmText="Delete"
          onClose={() => setDeleting(null)}
          onConfirm={() => attempt(() => Promise.all(deleting.map(item => actions.items.remove(item.id))), 'Deleted')}
        />
      )}
    </>
  );
};

export default ItemsPage;
