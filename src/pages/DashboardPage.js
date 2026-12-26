import React, { useMemo, useState } from 'react';
import { Download, FilePlus2, IndianRupee, Receipt, Users } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import Field from '../components/ui/Field';
import { useToast } from '../components/ui/Toast';
import { formatDate } from '../utils/date';
import { exportExcel } from '../utils/export';
import { formatCurrency } from '../utils/format';
import { getBalance } from '../utils/invoice';
import { buildGstr1, recentMonths, summarize } from '../utils/reports';

const Stat = ({ label, value, note }) => (
  <div className="p-4 rounded-xl bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700">
    <dt className="text-sm text-gray-600 dark:text-gray-400">{label}</dt>
    <dd className="mt-1 text-xl sm:text-2xl font-bold tabular-nums">{value}</dd>
    <dd className="mt-1 text-xs text-gray-500 dark:text-gray-400">{note}</dd>
  </div>
);

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const DashboardPage = ({ account, onNew, onOpen }) => {
  const { showToast } = useToast();
  const [months] = useState(() => recentMonths());
  const [month, setMonth] = useState(months[0].value);
  const report = useMemo(() => summarize(account.invoices, month), [account.invoices, month]);
  const monthLabel = months.find(m => m.value === month).label;

  const handleExport = async () => {
    try {
      await exportExcel(buildGstr1(account.invoices, month), `GSTR1-${month}`);
    } catch (error) {
      showToast(`Export failed: ${error.message}`, 'error');
    }
  };

  if (account.invoices.length === 0) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Card>
          <EmptyState title="No invoices yet">
            <p className="mb-4">Unpaid amounts, top customers and GST reports appear here after your first invoice.</p>
            <Button onClick={onNew}><FilePlus2 size={18} /> Create an invoice</Button>
          </EmptyState>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" />
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="Unpaid" value={formatCurrency(report.unpaidTotal)} note={plural(report.unpaid.length, 'invoice')} />
        <Stat label="Overdue" value={formatCurrency(report.overdueTotal)} note={plural(report.overdueCount, 'invoice')} />
        <Stat label="Sales" value={formatCurrency(report.month.sales)} note={`${plural(report.month.count, 'invoice')}, ${monthLabel}`} />
        <Stat label="GST charged" value={formatCurrency(report.month.tax)} note={monthLabel} />
      </dl>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <Card title="Unpaid invoices" icon={IndianRupee}>
          {report.unpaid.length === 0 ? <EmptyState title="Nothing is waiting to be paid" /> : (
            <ul className="divide-y divide-gray-200 dark:divide-slate-700 -my-3 max-h-96 overflow-y-auto">
              {report.unpaid.map(inv => (
                <li key={inv.id}>
                  <button type="button" onClick={() => onOpen(inv)} className="w-full py-3 px-1 flex items-center justify-between gap-3 text-left rounded hover:bg-gray-50 dark:hover:bg-slate-700/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500">
                    <span className="min-w-0">
                      <span className="block font-medium truncate">{inv.buyerDetails.name}</span>
                      <span className="block text-xs text-gray-500 dark:text-gray-400">
                        {inv.invoiceDetails.number} · {inv.invoiceDetails.dueDate ? `due ${formatDate(inv.invoiceDetails.dueDate)}` : `sent ${formatDate(inv.invoiceDetails.date)}`}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="font-semibold tabular-nums">{formatCurrency(getBalance(inv))}</span>
                      <StatusBadge invoice={inv} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Top customers" icon={Users}>
          {report.customers.length === 0 ? <EmptyState title="No sent or paid invoices yet" /> : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-600 dark:text-gray-400">
                  <th scope="col" className="pb-2 font-medium">Customer</th>
                  <th scope="col" className="pb-2 font-medium text-right">Billed</th>
                  <th scope="col" className="pb-2 font-medium text-right">Unpaid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
                {report.customers.slice(0, 5).map(c => (
                  <tr key={c.name}>
                    <th scope="row" className="py-3 pr-2 text-left font-medium">
                      {c.name}
                      <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{plural(c.count, 'invoice')}</span>
                    </th>
                    <td className="py-3 text-right tabular-nums">{formatCurrency(c.total)}</td>
                    <td className="py-3 pl-2 text-right tabular-nums">{formatCurrency(c.unpaid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card
          title="GST report"
          icon={Receipt}
          className="lg:col-span-2"
          action={<Button variant="secondary" onClick={handleExport} disabled={report.month.count === 0}><Download size={16} /> Export GSTR-1</Button>}
        >
          <Field label="Month" as="select" className="max-w-xs mb-6" value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </Field>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            {[['Taxable value', 'taxable'], ['CGST', 'cgst'], ['SGST', 'sgst'], ['IGST', 'igst']].map(([label, key]) => (
              <div key={key}>
                <dt className="text-gray-600 dark:text-gray-400">{label}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{formatCurrency(report.month[key])}</dd>
              </div>
            ))}
          </dl>
          {report.draftsInMonth > 0 && (
            <p className="mt-4 text-sm text-amber-800 dark:text-amber-300">
              {plural(report.draftsInMonth, 'draft')} in {monthLabel} {report.draftsInMonth === 1 ? 'is' : 'are'} not included.
              Mark invoices as Sent or Paid on the Invoices page to count them.
            </p>
          )}
        </Card>
      </div>
    </>
  );
};

export default DashboardPage;
