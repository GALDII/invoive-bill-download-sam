import React, { useState } from 'react';
import { AlertTriangle, Building2, Database, Download, Upload } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import PartyFields from '../components/PartyFields';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Field, { inputClass } from '../components/ui/Field';
import { useToast } from '../components/ui/Toast';
import { useForm } from '../hooks/useForm';
import { exportBackup } from '../utils/export';
import { readLogo } from '../utils/imageUtils';

const SettingsPage = ({ account, actions, attempt, onImport, onClear }) => {
  const { showToast } = useToast();
  const [isClearing, setIsClearing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const form = useForm(account.profile, async (values) => {
    await actions.saveProfile(values);
    showToast('Settings saved', 'success');
  });
  const { values, setValues } = form;
  const set = (field) => (e) => setValues({ ...values, [field]: e.target.value });

  const handleLogo = (e) => {
    const file = e.target.files[0];
    if (file) attempt(async () => { const logo = await readLogo(file); setValues(v => ({ ...v, logo, showLogo: true })); });
    e.target.value = '';
  };
  const handleImport = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setIsImporting(true);
    let backup;
    const isReadable = await attempt(async () => {
      try {
        backup = JSON.parse(await file.text());
      } catch {
        throw new Error('This is not a backup file');
      }
      // The old "Export" on the history page saved a plain list of invoices
      if (Array.isArray(backup)) backup = { invoices: backup };
    });
    if (isReadable) await onImport(backup);
    setIsImporting(false);
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" />
      <div className="space-y-6">
        <Card title="Business and PDF" icon={Building2}>
          <form onSubmit={form.handleSubmit} noValidate className="space-y-6">
            <PartyFields party={values} onChange={setValues} errors={form.errors} />
            <Field
              label="Terms and conditions"
              as="textarea"
              rows={4}
              maxLength={2000}
              hint="Printed on new invoices. Each invoice can still have its own."
              value={values.terms}
              onChange={set('terms')}
            />
            <div className="space-y-3">
              {values.logo && <img src={values.logo} alt="Your logo" className="max-h-16 max-w-[8rem] bg-white rounded p-1" />}
              <Field label={values.logo ? 'Replace logo' : 'Logo'} hint="PNG or JPEG, up to 1 MB">
                {(control) => <input {...control} type="file" accept="image/png,image/jpeg" onChange={handleLogo} />}
              </Field>
              {values.logo && (
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="h-5 w-5 accent-orange-600" checked={values.showLogo} onChange={(e) => setValues({ ...values, showLogo: e.target.checked })} />
                    Show the logo on invoices
                  </label>
                  <Button variant="secondary" onClick={() => setValues({ ...values, logo: null })}>Remove logo</Button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="PDF margin (mm)" type="number" min="5" max="30" hint="5 to 30" value={values.pdfMargin} onChange={set('pdfMargin')} />
              <Field label="PDF font size" type="number" min="6" max="12" hint="6 to 12" value={values.pdfFontSize} onChange={set('pdfFontSize')} />
            </div>
            {form.message && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{form.message}</p>}
            <Button type="submit" disabled={form.isBusy}>Save settings</Button>
          </form>
        </Card>

        <Card title="Backup" icon={Database}>
          <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
            Your data is stored in your account ({account.user.email}). You can also keep a copy as a file. Importing adds to what you have and removes nothing.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => exportBackup(account)}><Download size={16} /> Download backup</Button>
            <label className={`${inputClass(false)} !w-auto inline-flex items-center gap-2 font-semibold cursor-pointer focus-within:ring-2 focus-within:ring-orange-500`}>
              <Upload size={16} aria-hidden="true" /> {isImporting ? 'Importing…' : 'Import backup'}
              <input type="file" accept=".json,application/json" className="sr-only" disabled={isImporting} onChange={handleImport} />
            </label>
          </div>
        </Card>

        <Card title="Clear all data" icon={AlertTriangle}>
          <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
            Deletes every invoice, customer, item and template. Your login and business details stay. Download a backup first.
          </p>
          <Button variant="danger" onClick={() => setIsClearing(true)}>Clear all data</Button>
        </Card>
      </div>
      {isClearing && (
        <ConfirmDialog
          title="Clear all data"
          message={`Delete ${account.invoices.length} invoices, ${account.customers.length} customers, ${account.items.length} items and ${account.templates.length} templates for good?`}
          confirmText="Delete everything"
          onClose={() => setIsClearing(false)}
          onConfirm={onClear}
        />
      )}
    </div>
  );
};

export default SettingsPage;
