import React from 'react';

const base = 'px-4 py-2.5 rounded-lg font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 disabled:opacity-50 disabled:cursor-not-allowed';

const variants = {
  primary: 'bg-orange-700 hover:bg-orange-800 text-white',
  secondary: 'bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 border border-gray-300 dark:border-slate-600 hover:border-orange-500 hover:text-orange-700 dark:hover:text-orange-400',
  danger: 'text-red-700 dark:text-red-400 border border-red-300 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950',
  dangerSolid: 'bg-red-600 hover:bg-red-700 text-white',
  ghost: 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-slate-700',
};

/** Icon-only buttons need a label: it is read aloud and shown on hover. */
const Button = ({ children, variant = 'primary', className = '', label, type = 'button', ...props }) => (
  <button type={type} aria-label={label} title={label} className={`${base} ${variants[variant]} ${className}`} {...props}>
    {children}
  </button>
);

export default Button;
