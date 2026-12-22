import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, FolderPlus } from 'lucide-react';
import ProductMultiSelect from './ProductMultiSelect';
import { COLOR_TOKENS, ICON_MAP } from '../utils/categoryColors';
import { createCategory } from '../api';
import useModalDismiss from '../hooks/useModalDismiss';

export default function AddCategoryModal({ open, products, onClose, onCreated }) {
  const reset = () => {
    setName('');
    setHebrewName('');
    setIcon('tag');
    setColor('blue');
    setSelectedIds([]);
    setError('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };
  const onBackdropMouseDown = useModalDismiss(handleClose, open);
  const { t } = useTranslation('modals');
  const [name, setName] = useState('');
  const [hebrewName, setHebrewName] = useState('');
  const [icon, setIcon] = useState('tag');
  const [color, setColor] = useState('blue');
  const [selectedIds, setSelectedIds] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;


  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('addCategory.errorNameRequired'));
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await createCategory({ name: trimmed, hebrewName: hebrewName.trim(), icon, color, productIds: selectedIds });
      reset();
      onCreated();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div onMouseDown={onBackdropMouseDown} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <FolderPlus size={20} /> {t('addCategory.title')}
          </h3>
          <button onClick={handleClose} className="p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('addCategory.nameLabel')}</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('addCategory.namePlaceholder')}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
            />
          </div>

          {/* Hebrew name field is hidden per instructor guidance (2026-07-13) — the app is
              English-only for now. `hebrewName` state/submit logic is untouched, so this still
              round-trips as an empty string; uncomment to restore the field. */}
          {false && (
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('addCategory.hebrewNameLabel')}</label>
              <input
                type="text"
                dir="rtl"
                value={hebrewName}
                onChange={(e) => setHebrewName(e.target.value)}
                placeholder={t('addCategory.hebrewNamePlaceholder')}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
              />
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t('addCategory.hebrewNameHint')}</p>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('addCategory.iconLabel')}</label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(ICON_MAP).map(([key, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setIcon(key)}
                  className={`w-9 h-9 rounded-lg flex items-center justify-center border-2 transition-colors cursor-pointer ${icon === key ? 'border-[#1e3a8a] bg-blue-50 dark:bg-blue-900/30 text-[#1e3a8a] dark:text-blue-300' : 'border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-slate-300'}`}
                >
                  <Icon size={16} />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('addCategory.colorLabel')}</label>
            <div className="flex flex-wrap gap-2">
              {Object.keys(COLOR_TOKENS).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setColor(key)}
                  title={key}
                  className={`w-8 h-8 rounded-full ${COLOR_TOKENS[key].fill} transition-transform cursor-pointer ${color === key ? 'ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-800 scale-110' : ''}`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">
              {t('addCategory.assignProductsLabel')}
            </label>
            <ProductMultiSelect products={products} selectedIds={selectedIds} onChange={setSelectedIds} />
          </div>
        </div>

        <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex gap-3">
          <button
            onClick={handleClose}
            className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {t('addCategory.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="flex-1 bg-[#1e3a8a] text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-blue-900 disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
          >
            {submitting ? t('addCategory.creating') : t('addCategory.create')}
          </button>
        </div>
      </div>
    </div>
  );
}
