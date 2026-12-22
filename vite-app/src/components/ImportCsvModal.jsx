import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Upload, FileDown, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { importInventoryCsv } from '../api';
import useModalDismiss from '../hooks/useModalDismiss';

const TEMPLATE_CSV = [
  'sku,name,category,price,stock,threshold,hebrewName',
  'SKU-1001,Wireless Headphones,Electronics,349,25,5,אוזניות אלחוטיות',
  'SKU-1002,"Notebook, A5",Accessories,19.9,100,20,מחברת',
].join('\n');

// Import products from CSV: pick a file or paste text, send it to the backend, and show
// the per-row result (created / updated / errors). Valid rows are applied even when some
// rows fail — the error list tells the user exactly which rows to fix and re-import.
export default function ImportCsvModal({ open, onClose, onImported }) {
  const onBackdropMouseDown = useModalDismiss(onClose, open);
  const { t } = useTranslation('inventory');
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setCsvText('');
      setFileName('');
      setResult(null);
      setError('');
    }
  }, [open ]);

  if (!open) return null;

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    setError('');
    try {
      setCsvText(await file.text());
    } catch {
      setError(t('importCsv.readError'));
    }
  };

  const downloadTemplate = () => {
    // BOM so Excel opens the Hebrew column correctly.
    const blob = new Blob(['﻿' + TEMPLATE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SmartStock_Import_Template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (!csvText.trim()) return;
    setImporting(true);
    setError('');
    setResult(null);
    try {
      const res = await importInventoryCsv(csvText);
      setResult(res);
      if (res.created + res.updated > 0) onImported?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div onMouseDown={onBackdropMouseDown} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200 max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between px-6 pt-5">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <Upload size={20} className="text-[#1e3a8a] dark:text-blue-400" /> {t('importCsv.title')}
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" aria-label={t('importCsv.close')}>
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-4 space-y-4 overflow-y-auto">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('importCsv.description')}</p>
          <p dir="ltr" className="text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-600 dark:text-slate-300 text-start">
            sku,name,category,price,stock,threshold,hebrewName
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="bg-[#1e3a8a] hover:bg-[#162c66] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors inline-flex items-center gap-2"
            >
              <Upload size={16} /> {t('importCsv.chooseFile')}
            </button>
            <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
            {fileName && <span className="text-sm text-slate-500 dark:text-slate-400 truncate max-w-[180px]">{fileName}</span>}
            <button
              type="button"
              onClick={downloadTemplate}
              className="text-sm font-bold text-[#1e3a8a] dark:text-blue-400 inline-flex items-center gap-1.5 hover:underline"
            >
              <FileDown size={16} /> {t('importCsv.downloadTemplate')}
            </button>
          </div>

          <textarea
            dir="ltr"
            value={csvText}
            onChange={(e) => { setCsvText(e.target.value); setResult(null); }}
            placeholder={t('importCsv.pastePlaceholder')}
            rows={6}
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
          />

          {error && (
            <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 text-sm font-semibold rounded-lg px-3 py-2 flex items-start gap-2">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" /> <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="space-y-2">
              <div className="bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200 text-sm font-semibold rounded-lg px-3 py-2 flex items-start gap-2">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                <span>{t('importCsv.resultSummary', { created: result.created, updated: result.updated, failed: result.failed })}</span>
              </div>
              {result.errors.length > 0 && (
                <ul className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2 space-y-1 max-h-40 overflow-y-auto">
                  {result.errors.map((e) => (
                    <li key={e.row}>{t('importCsv.rowError', { row: e.row, sku: e.sku || '—', error: e.error })}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            {t('importCsv.close')}
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={importing || !csvText.trim()}
            className="bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors inline-flex items-center gap-2"
          >
            <Upload size={16} /> {importing ? t('importCsv.importing') : t('importCsv.import')}
          </button>
        </div>
      </div>
    </div>
  );
}
