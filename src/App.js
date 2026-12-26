import React, { useState } from 'react';
import { FilePlus2, FileText, LayoutDashboard, LogOut, Moon, Package, Settings as SettingsIcon, Sun, Users } from 'lucide-react';
import AuthPage from './pages/AuthPage';
import CustomersPage from './pages/CustomersPage';
import DashboardPage from './pages/DashboardPage';
import InvoiceEditorPage from './pages/InvoiceEditorPage';
import InvoicesPage from './pages/InvoicesPage';
import ItemsPage from './pages/ItemsPage';
import SettingsPage from './pages/SettingsPage';
import Button from './components/ui/Button';
import { ToastProvider, useToast } from './components/ui/Toast';
import { useAccount } from './hooks/useAccount';
import { useInvoiceEditor } from './hooks/useInvoiceEditor';
import { useRoute } from './hooks/useRoute';
import { useTheme } from './hooks/useTheme';
import { markLegacyImported, readLegacyData } from './utils/legacyData';

const PAGES = [
  { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { route: 'invoices', label: 'Invoices', icon: FileText },
  { route: 'new', label: 'New Invoice', icon: FilePlus2 },
  { route: 'customers', label: 'Customers', icon: Users },
  { route: 'items', label: 'Items', icon: Package },
  { route: 'settings', label: 'Settings', icon: SettingsIcon },
];

const ThemeButton = ({ theme }) => (
  <Button variant="ghost" className="!px-3" label={theme.isDark ? 'Use light theme' : 'Use dark theme'} onClick={theme.toggle}>
    {theme.isDark ? <Sun size={18} /> : <Moon size={18} />}
  </Button>
);

const LegacyImport = ({ onImport }) => {
  const [data, setData] = useState(readLegacyData);
  const [isBusy, setIsBusy] = useState(false);
  if (!data) return null;

  const handleImport = async () => {
    setIsBusy(true);
    if (await onImport(data)) {
      markLegacyImported();
      setData(null);
    }
    setIsBusy(false);
  };
  return (
    <div role="region" aria-label="Import old data" className="mb-6 p-4 rounded-xl border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 flex flex-wrap items-center gap-3 justify-between">
      <p className="text-sm text-gray-800 dark:text-gray-200">
        This browser holds data from before you had an account: {data.invoices.length} invoices, {data.customers.length} customers,{' '}
        {data.items.length} items and {data.templates.length} templates. Import it if it belongs to this business.
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setData(null)} disabled={isBusy}>Not now</Button>
        <Button onClick={handleImport} disabled={isBusy}>{isBusy ? 'Importing…' : 'Import to my account'}</Button>
      </div>
    </div>
  );
};

const Workspace = ({ account, actions, theme }) => {
  const { showToast } = useToast();
  const [route, navigate] = useRoute();
  const editor = useInvoiceEditor(account, actions.invoices.save);
  const page = PAGES.some(p => p.route === route) ? route : 'dashboard';

  /** Runs an action and reports a failure. Resolves to true when it worked. */
  const attempt = async (action, success) => {
    try {
      await action();
      if (success) showToast(success, 'success');
      return true;
    } catch (error) {
      showToast(error.message, 'error');
      return false;
    }
  };

  const importBackup = (data) => attempt(async () => {
    const added = await actions.importBackup(data);
    showToast(
      `Imported ${added.invoices} invoices, ${added.customers} customers, ${added.items} items and ${added.templates} templates.`
      + (added.renumbered ? ` ${added.renumbered} shared a number with another invoice and now end in -COPY.` : ''),
      'success', 9000,
    );
  });

  const openInEditor = async (open) => {
    if (!(await editor.leave())) return;
    open();
    navigate('new');
  };
  const invoiceActions = {
    onNew: () => openInEditor(editor.openBlank),
    onOpen: (invoice) => openInEditor(() => editor.openSaved(invoice)),
    onDuplicate: (invoice) => openInEditor(() => editor.openCopy(invoice)),
    onUseTemplate: (template) => openInEditor(() => editor.openCopy(template.data)),
    onDelete: (invoice) => attempt(async () => {
      await actions.invoices.remove(invoice.id);
      if (editor.id === invoice.id) editor.openBlank();
    }, 'Invoice deleted'),
    onStatusChange: (invoice, status) => attempt(async () => {
      if (editor.id !== invoice.id) await actions.invoices.save({ ...invoice, status });
      else if (!(await editor.save({ ...editor.invoice, status }))) throw new Error('This invoice is open with errors. Fix those first.');
    }, `Marked as ${status.toLowerCase()}`),
  };

  const handleSignOut = async () => {
    if (!(await editor.leave())) return;
    if (await attempt(actions.signOut)) {
      editor.discardDraft();
      navigate('');
    }
  };

  return (
    <div className="min-h-screen pb-20 lg:pb-0">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main').focus(); }} className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:p-3 focus:bg-white focus:text-gray-900">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-4 justify-between">
          <span className="font-bold truncate max-w-[14rem]">{account.profile.name}</span>
          <nav aria-label="Main" className="fixed lg:static bottom-0 inset-x-0 z-30 flex lg:gap-1 bg-white dark:bg-slate-900 border-t lg:border-0 border-gray-200 dark:border-slate-700">
            {PAGES.map(({ route: target, label, icon: Icon }) => (
              <a
                key={target}
                href={`#/${target}`}
                aria-current={page === target ? 'page' : undefined}
                className={`flex-1 min-w-0 lg:flex-none flex flex-col lg:flex-row items-center justify-center gap-1 lg:gap-2 h-16 lg:h-10 lg:px-3 rounded-lg text-[10px] sm:text-xs leading-none lg:text-sm font-medium text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500 ${page === target ? 'text-orange-700 dark:text-orange-400 lg:bg-orange-50 lg:dark:bg-slate-800' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'}`}
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center">
            <ThemeButton theme={theme} />
            <Button variant="ghost" className="!px-3" label={`Log out ${account.user.email}`} onClick={handleSignOut}><LogOut size={18} /></Button>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="max-w-screen-2xl mx-auto px-4 sm:px-6 py-6 focus:outline-none">
        <LegacyImport onImport={importBackup} />
        {page === 'dashboard' && <DashboardPage account={account} {...invoiceActions} />}
        {page === 'invoices' && (
          <InvoicesPage
            account={account}
            {...invoiceActions}
            onDeleteTemplate={(template) => attempt(() => actions.templates.remove(template.id), 'Template deleted')}
          />
        )}
        {page === 'new' && (
          <InvoiceEditorPage account={account} actions={actions} editor={editor} attempt={attempt} onNew={invoiceActions.onNew} />
        )}
        {page === 'customers' && <CustomersPage account={account} actions={actions} attempt={attempt} />}
        {page === 'items' && <ItemsPage account={account} actions={actions} attempt={attempt} />}
        {page === 'settings' && (
          <SettingsPage
            account={account}
            actions={actions}
            attempt={attempt}
            onImport={importBackup}
            onClear={() => attempt(async () => {
              await actions.clearData();
              editor.openBlank();
            }, 'All data cleared')}
          />
        )}
      </main>
    </div>
  );
};

const AppContent = () => {
  const theme = useTheme();
  const { status, account, actions, reload } = useAccount();

  if (status === 'signedOut') return <AuthPage onSignedIn={reload} themeButton={<ThemeButton theme={theme} />} />;
  if (status === 'failed') {
    return (
      <div role="alert" className="min-h-screen grid place-content-center gap-4 text-center p-6">
        <p>Your invoices could not be loaded. Check your connection.</p>
        <Button onClick={reload}>Try again</Button>
      </div>
    );
  }
  if (!account) return <div role="status" className="min-h-screen grid place-items-center text-gray-500 dark:text-gray-400">Loading your invoices…</div>;
  // The key gives each account its own editor
  return <Workspace key={account.user.id} account={account} actions={actions} theme={theme} />;
};

const App = () => (
  <ToastProvider>
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900 text-gray-900 dark:text-slate-100">
      <AppContent />
    </div>
  </ToastProvider>
);

export default App;
