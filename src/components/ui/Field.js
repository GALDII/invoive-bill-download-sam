import React, { useId } from 'react';

export const inputClass = (error, className = '') => `w-full px-3 py-2.5 bg-white dark:bg-slate-900 border rounded-lg text-base sm:text-sm text-gray-900 dark:text-white placeholder:text-gray-400 placeholder:italic dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 ${error ? 'border-red-500 dark:border-red-400' : 'border-gray-300 dark:border-slate-600'} ${className}`;

/**
 * A labelled input with its error or hint underneath.
 * Pass as="textarea" or as="select", or a render function as children to supply the control.
 */
const Field = ({ label, error, hint, as: Control = 'input', className = '', inputClassName, children, ...props }) => {
  const id = useId();
  const messageId = `${id}-message`;
  const control = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || hint ? messageId : undefined,
    className: inputClass(error, inputClassName),
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="block mb-1 text-sm font-medium text-gray-700 dark:text-gray-300">{label}</label>
      {typeof children === 'function' ? children(control) : <Control {...control} {...props}>{children}</Control>}
      {(error || hint) && (
        <p id={messageId} className={`mt-1 text-xs ${error ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
};

export default Field;
