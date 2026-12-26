import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

const sizeClasses = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' };

// The native dialog closes on Escape, keeps focus inside and returns it afterwards
const Modal = ({ onClose, title, children, size = 'md' }) => {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      className={`m-auto p-0 w-[calc(100%-2rem)] ${sizeClasses[size]} max-h-[90vh] rounded-xl shadow-xl bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 backdrop:bg-black/50`}
    >
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-slate-700">
        <h2 id={titleId} className="text-lg font-bold">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          aria-label="Close"
        >
          <X size={20} />
        </button>
      </div>
      <div className="p-6">{children}</div>
    </dialog>
  );
};

export default Modal;
