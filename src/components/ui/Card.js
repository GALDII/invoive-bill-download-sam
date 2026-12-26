import React from 'react';

const Card = ({ children, title, icon: Icon, action, className = '' }) => (
  <section className={`bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 ${className}`}>
    {title && (
      <div className="px-4 sm:px-6 py-3 border-b border-gray-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-2 min-h-[3.5rem]">
        <h2 className="flex items-center gap-2 font-bold text-gray-900 dark:text-gray-100">
          {Icon && <Icon size={18} className="text-gray-500 dark:text-gray-400" aria-hidden="true" />}
          {title}
        </h2>
        {action}
      </div>
    )}
    <div className="p-4 sm:p-6">{children}</div>
  </section>
);

export default Card;
