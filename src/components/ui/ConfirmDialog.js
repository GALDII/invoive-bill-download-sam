import React from 'react';
import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';

const ConfirmDialog = ({ onClose, onConfirm, title, message, confirmText }) => (
  <Modal onClose={onClose} title={title} size="sm">
    <div className="flex items-start gap-3 mb-6">
      <AlertTriangle className="text-amber-500 flex-shrink-0" size={24} aria-hidden="true" />
      <p className="text-gray-700 dark:text-gray-300">{message}</p>
    </div>
    <div className="flex gap-3 justify-end">
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant="dangerSolid" onClick={() => { onClose(); onConfirm(); }}>{confirmText}</Button>
    </div>
  </Modal>
);

export default ConfirmDialog;
