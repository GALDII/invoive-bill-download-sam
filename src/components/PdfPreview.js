import React, { useEffect, useState } from 'react';
import { buildPDF } from '../utils/pdfGenerator';

/** The real PDF, rebuilt shortly after typing stops. */
const PdfPreview = ({ invoice, profile }) => {
  const [url, setUrl] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        setUrl(URL.createObjectURL(buildPDF(invoice, profile).output('blob')));
      } catch (error) {
        console.error('The preview could not be built', error);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [invoice, profile]);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return url
    ? <iframe title="PDF preview" src={`${url}#toolbar=0&navpanes=0&view=FitH`} className="w-full h-full rounded-xl border border-gray-200 dark:border-slate-700 bg-white" />
    : <div className="w-full h-full rounded-xl border border-gray-200 dark:border-slate-700 grid place-items-center text-sm text-gray-500 dark:text-gray-400">Preparing preview…</div>;
};

export default PdfPreview;
