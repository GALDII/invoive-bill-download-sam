import { useCallback, useEffect, useMemo, useState } from 'react';
import { request } from '../api';

const byName = (key) => (a, b) => a[key].localeCompare(b[key]);
const newestFirst = (a, b) => b.invoiceDetails.date.localeCompare(a.invoiceDetails.date)
  || b.invoiceDetails.number.localeCompare(a.invoiceDetails.number);

const upsert = (list, record, sort) => {
  const next = list.some(r => r.id === record.id)
    ? list.map(r => (r.id === record.id ? record : r))
    : [record, ...list];
  return sort ? next.sort(sort) : next;
};

/** The signed-in account and everything stored in it. account is null when signed out. */
export const useAccount = () => {
  const [status, setStatus] = useState('loading');
  const [account, setAccount] = useState(null);

  // Any request can find that the session has ended
  const send = useCallback(async (...args) => {
    try {
      return await request(...args);
    } catch (error) {
      if (error.status === 401) {
        setAccount(null);
        setStatus('signedOut');
      }
      throw error;
    }
  }, []);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setAccount(await send('GET', '/account'));
      setStatus('ready');
    } catch (error) {
      if (error.status !== 401) setStatus('failed');
    }
  }, [send]);

  useEffect(() => { load(); }, [load]);

  const actions = useMemo(() => {
    const collection = (key, sort) => ({
      save: async ({ id, ...record }) => {
        const saved = id
          ? await send('PUT', `/${key}/${id}`, record)
          : await send('POST', `/${key}`, record);
        setAccount(prev => prev && { ...prev, [key]: upsert(prev[key], saved, sort) });
        return saved;
      },
      remove: async (id) => {
        await send('DELETE', `/${key}/${id}`);
        setAccount(prev => prev && { ...prev, [key]: prev[key].filter(r => r.id !== id) });
      },
    });
    return {
      invoices: collection('invoices', newestFirst),
      customers: collection('customers', byName('name')),
      items: collection('items', byName('description')),
      templates: collection('templates'),
      saveProfile: async (profile) => {
        const saved = await send('PUT', '/profile', profile);
        setAccount(prev => prev && { ...prev, profile: saved });
      },
      importBackup: async (backup) => {
        const result = await send('POST', '/import', backup);
        setAccount(result.account);
        return result.added;
      },
      clearData: async () => setAccount(await send('DELETE', '/account/data')),
      signOut: async () => {
        await send('POST', '/auth/logout');
        setAccount(null);
        setStatus('signedOut');
      },
    };
  }, [send]);

  return { status, account, actions, reload: load };
};
