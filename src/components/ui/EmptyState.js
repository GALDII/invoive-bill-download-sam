import React from 'react';

const EmptyState = ({ title, children }) => (
  <div className="text-center py-10">
    <p className="font-medium text-gray-700 dark:text-gray-300">{title}</p>
    {children && <div className="mt-3 text-sm text-gray-500 dark:text-gray-400">{children}</div>}
  </div>
);

export default EmptyState;
