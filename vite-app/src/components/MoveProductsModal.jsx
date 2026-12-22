import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, PackageSearch } from 'lucide-react';
import ProductMultiSelect from './ProductMultiSelect';
import { moveProductsToCategory } from '../api';
import useModalDismiss from '../hooks/useModalDismiss';

// Bulk-assign existing products into an already-existing category — usable at any time, not just
// when a category is first created (that flow reuses the same underlying endpoint, just bundled
// into POST /categories instead of a separate call).
export default function MoveProductsModal({ open, targetCategory, products, onClose, onMoved }) {
  const handleClose = () => {
    setSelectedIds([]);
    setError('');
    onClose();
  };
  const onBackdropMouseDown = useModalDismiss(handleClose, open);
  const { t } = useTranslation('modals');
  const [selectedIds, setSelectedIds] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const eligibleProducts = useMemo(
    () => products.filter((p) => p.category !== targetCategory),
    [products, targetCategory]
  );

  if (!open) return null;


  const handleSubmit = async () => {
    if (selectedIds.length === 0) {
      setError(t('moveProducts.errorSelectAtLeastOne'));
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await moveProductsToCategory(targetCategory, selectedIds);
      setSelectedIds([]);
      onMoved();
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
            <PackageSearch size={20} /> {t('moveProducts.title', { category: targetCategory })}
          </h3>
          <button onClick={handleClose} className="p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm rounded-lg px-3 py-2">
              {error}
            </div>
          )}
          <ProductMultiSelect products={eligibleProducts} selectedIds={selectedIds} onChange={setSelectedIds} />
        </div>

        <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex gap-3">
          <button
            onClick={handleClose}
            className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {t('moveProducts.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="flex-1 bg-[#1e3a8a] text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-blue-900 disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
          >
            {submitting ? t('moveProducts.moving') : t('moveProducts.move')}
          </button>
        </div>
      </div>
    </div>
  );
}
