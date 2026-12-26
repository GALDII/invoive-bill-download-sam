import React, { useMemo } from 'react';
import { Package, Plus, Trash2 } from 'lucide-react';
import Autocomplete from './Autocomplete';
import Button from './ui/Button';
import Card from './ui/Card';
import Field from './ui/Field';
import { blankItem } from '../hooks/useInvoiceEditor';
import { formatCurrency } from '../utils/format';

/** Items from the library first, then anything used on earlier invoices. */
const buildSuggestions = (library, invoices) => {
  const seen = new Set();
  return [...library, ...invoices.flatMap(inv => inv.items)].filter(item => {
    const key = item.description.trim().toLowerCase();
    return key && !seen.has(key) && seen.add(key);
  }).map(item => ({
    key: item.description.toLowerCase(),
    label: item.description,
    detail: [item.hsn && `HSN ${item.hsn}`, formatCurrency(item.rate), `GST ${item.gstRate}%`].filter(Boolean).join(' · '),
    value: { description: item.description, hsn: item.hsn, rate: item.rate, gstRate: item.gstRate },
  }));
};

const InvoiceItems = ({ items, errors, library, invoices, onChange }) => {
  const suggestions = useMemo(() => buildSuggestions(library, invoices), [library, invoices]);
  const update = (index, changes) => onChange(items.map((item, i) => (i === index ? { ...item, ...changes } : item)));

  return (
    <Card title="Items" icon={Package}>
      {/* The name has its own line, so it stays readable beside the preview and on tablets */}
      <ul className="space-y-4">
        {items.map((item, index) => {
          const total = (Number(item.quantity) || 0) * (Number(item.rate) || 0) * (1 + (Number(item.gstRate) || 0) / 100);
          const error = (field) => errors[`items.${index}.${field}`];
          const numberField = (field, label) => (
            <Field
              label={label}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              error={error(field)}
              inputClassName="text-right"
              value={item[field]}
              onChange={(e) => update(index, { [field]: e.target.value === '' ? '' : Number(e.target.value) })}
            />
          );
          return (
            <li
              // eslint-disable-next-line react/no-array-index-key -- items have no id and are never reordered
              key={index}
              aria-label={`Item ${index + 1}`}
              className="grid grid-cols-6 md:grid-cols-[1fr_1fr_1fr_1fr_8rem_2.75rem] gap-3 items-start p-4 rounded-lg border border-gray-200 dark:border-slate-700"
            >
              <Field label="Item" error={error('description')} className="col-span-6">
                {(control) => (
                  <Autocomplete
                    {...control}
                    value={item.description}
                    onChange={(description) => update(index, { description })}
                    options={suggestions}
                    onSelect={(picked) => update(index, picked)}
                  />
                )}
              </Field>
              <Field
                label="HSN/SAC"
                className="col-span-3 md:col-span-1"
                inputClassName="font-mono"
                value={item.hsn}
                onChange={(e) => update(index, { hsn: e.target.value })}
              />
              <div className="col-span-3 md:col-span-1">{numberField('quantity', 'Qty')}</div>
              <div className="col-span-3 md:col-span-1">{numberField('rate', 'Rate (₹)')}</div>
              <div className="col-span-3 md:col-span-1">{numberField('gstRate', 'GST %')}</div>
              <div className="col-span-4 md:col-span-1 md:text-right">
                <div className="mb-1 text-sm font-medium text-gray-700 dark:text-gray-300">Total</div>
                <div className="py-2.5 text-sm font-bold text-gray-900 dark:text-white tabular-nums">{formatCurrency(total)}</div>
              </div>
              <Button
                variant="ghost"
                label={`Remove item ${index + 1}`}
                className="col-span-2 md:col-span-1 justify-self-end self-end md:self-start md:mt-6 !px-3"
                onClick={() => onChange(items.filter((_, i) => i !== index))}
              >
                <Trash2 size={18} />
              </Button>
            </li>
          );
        })}
      </ul>
      {errors.items && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{errors.items}</p>}
      <Button variant="secondary" className="mt-4 w-full sm:w-auto" onClick={() => onChange([...items, blankItem()])}>
        <Plus size={18} /> Add item
      </Button>
    </Card>
  );
};

export default InvoiceItems;
