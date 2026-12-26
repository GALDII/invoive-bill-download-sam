import React from 'react';
import { getDisplayStatus } from '../utils/invoice';

const colors = {
  Draft: 'bg-gray-200 text-gray-800 dark:bg-slate-700 dark:text-gray-200',
  Sent: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  Paid: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200',
  Overdue: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
};

const StatusBadge = ({ invoice }) => {
  const status = getDisplayStatus(invoice);
  return <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${colors[status]}`}>{status}</span>;
};

export default StatusBadge;
