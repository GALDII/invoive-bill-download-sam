import React, { useState } from 'react';
import { request } from '../api';
import Button from '../components/ui/Button';
import Field from '../components/ui/Field';
import PartyFields from '../components/PartyFields';
import { blankParty } from '../hooks/useInvoiceEditor';

const AuthPage = ({ onSignedIn, themeButton }) => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [business, setBusiness] = useState(blankParty);
  const [error, setError] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const fields = error?.fields || {};

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsBusy(true);
    setError(null);
    try {
      await request('POST', isRegistering ? '/auth/register' : '/auth/login', { email, password, ...(isRegistering && { business }) });
      onSignedIn();
    } catch (err) {
      setError(err);
      setIsBusy(false);
    }
  };

  return (
    <main className="min-h-screen grid place-items-center p-4">
      <div className={`w-full ${isRegistering ? 'max-w-xl' : 'max-w-sm'}`}>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">{isRegistering ? 'Create your account' : 'Log in to your invoices'}</h1>
          {themeButton}
        </div>
        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6 rounded-xl bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700">
          <Field label="Email" type="email" autoComplete="email" required value={email} error={fields.email} onChange={(e) => setEmail(e.target.value)} />
          <Field
            label="Password"
            type="password"
            required
            autoComplete={isRegistering ? 'new-password' : 'current-password'}
            hint={isRegistering ? 'At least 8 characters' : undefined}
            error={fields.password}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {isRegistering && (
            <fieldset className="pt-4 border-t border-gray-200 dark:border-slate-700">
              <legend className="sr-only">Your business</legend>
              <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">Your business, as it should appear on invoices. You can change this later.</p>
              <PartyFields party={business} onChange={setBusiness} errors={fields} />
            </fieldset>
          )}
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error.message}</p>}
          <Button type="submit" className="w-full" disabled={isBusy}>
            {isBusy ? 'Please wait…' : isRegistering ? 'Create account' : 'Log in'}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
          {isRegistering ? 'Already have an account?' : 'New here?'}{' '}
          <button
            type="button"
            className="font-semibold text-orange-700 dark:text-orange-400 underline"
            onClick={() => { setIsRegistering(!isRegistering); setError(null); }}
          >
            {isRegistering ? 'Log in' : 'Create an account'}
          </button>
        </p>
      </div>
    </main>
  );
};

export default AuthPage;
