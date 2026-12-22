import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ClipboardCheck, ShieldAlert } from 'lucide-react';
import useModalDismiss from '../hooks/useModalDismiss';

export default function StockDecreaseReasonModal({ open, itemName, quantity, onConfirm, onCancel, loading }) {
  const onBackdropMouseDown = useModalDismiss(onCancel, open);
  const { t } = useTranslation('modals');
  const [reason, setReason] = useState('correction');
  const [note, setNote] = useState('');

  // This component stays mounted across separate decreases (only `open` toggles), so without this
  // reset each new prompt would silently inherit the previous item's reason/note.
  useEffect(() => {
    if (open) {
      setReason('correction');
      setNote('');
    }
  }, [open]);

  if (!open) return null;

  const handleConfirm = () => onConfirm(reason, note.trim());

  return (
    <div onMouseDown={onBackdropMouseDown} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-sm shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="p-6">
          <div className="w-16 h-16 rounded-full bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center text-orange-600 dark:text-orange-400 mx-auto mb-4">
            <AlertTriangle size={32} />
          </div>
          <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-1 text-center">{t('stockDecrease.question')}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 text-center">
            {t('stockDecrease.summary', { item: itemName, count: quantity })}
          </p>

          <div className="space-y-2 mb-4">
            <button
              type="button"
              onClick={() => setReason('correction')}
              className={`w-full flex items-center gap-3 p-3 rounded-lg border-2 text-start transition-colors ${reason === 'correction' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-slate-200 dark:border-slate-700'}`}
            >
              <ClipboardCheck size={20} className="text-blue-600 dark:text-blue-400 shrink-0" />
              <div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{t('stockDecrease.correctionTitle')}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('stockDecrease.correctionDesc')}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setReason('missing')}
              className={`w-full flex items-center gap-3 p-3 rounded-lg border-2 text-start transition-colors ${reason === 'missing' ? 'border-red-500 bg-red-50 dark:bg-red-900/20' : 'border-slate-200 dark:border-slate-700'}`}
            >
              <ShieldAlert size={20} className="text-red-600 dark:text-red-400 shrink-0" />
              <div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{t('stockDecrease.missingTitle')}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('stockDecrease.missingDesc')}</p>
              </div>
            </button>
          </div>

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('stockDecrease.notePlaceholder')}
            rows={2}
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-sm text-slate-800 dark:text-slate-200 mb-5 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />

          <div className="flex gap-3">
            <button onClick={onCancel} className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer">
              {t('stockDecrease.cancel')}
            </button>
            <button onClick={handleConfirm} disabled={loading} className="flex-1 bg-orange-600 text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-orange-700 disabled:opacity-60 transition-colors shadow-sm cursor-pointer">
              {loading ? t('stockDecrease.saving') : t('stockDecrease.confirm')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
