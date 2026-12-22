import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Pencil, XCircle } from 'lucide-react';
import { COLOR_TOKENS, ICON_MAP } from '../utils/categoryColors';
import { updateCategory, moveProductsToCategory } from '../api';
import useModalDismiss from '../hooks/useModalDismiss';

// Lets a category's icon/color be changed after creation, and its current members be removed
// (moved to Uncategorized) one at a time — the two things AddCategoryModal/MoveProductsModal
// don't cover, since those only handle creating a category and adding products *into* one.
export default function EditCategoryModal({ open, category, products, onClose, onSaved }) {
  const onBackdropMouseDown = useModalDismiss(onClose, open);
  const { t } = useTranslation('modals');
  const [icon, setIcon] = useState('tag');
  const [color, setColor] = useState('blue');
  const [hebrewName, setHebrewName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState(null);

  useEffect(() => {
    if (category) {
      setIcon(category.icon || 'tag');
      setColor(category.color || 'blue');
      setHebrewName(category.hebrewName || '');
      setError('');
    }
  }, [category]);

  if (!open || !category) return null;

  const members = products.filter((p) => p.category === category.name);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      await updateCategory(category.name, { icon, color, hebrewName: hebrewName.trim() });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (productId) => {
    setRemovingId(productId);
    setError('');
    try {
      await moveProductsToCategory('Uncategorized', [productId]);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div onMouseDown={onBackdropMouseDown} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <Pencil size={20} /> {t('editCategory.title', { name: category.name })}
          </h3>
          <button onClick={onClose} className="p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {/* Hebrew name field is hidden per instructor guidance (2026-07-13) — the app is
              English-only for now. `hebrewName` state/submit logic is untouched; uncomment to
              restore the field. */}
          {false && (
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('editCategory.hebrewNameLabel')}</label>
              <input
                type="text"
                dir="rtl"
                value={hebrewName}
                onChange={(e) => setHebrewName(e.target.value)}
                placeholder={t('editCategory.hebrewNamePlaceholder')}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
              />
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t('editCategory.hebrewNameHint')}</p>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('editCategory.iconLabel')}</label>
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
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('editCategory.colorLabel')}</label>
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
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {t('editCategory.productsInCategory', { count: members.length })}
              </label>
            </div>
            <div className="max-h-48 overflow-y-auto border border-slate-100 dark:border-slate-700 rounded-lg divide-y divide-slate-50 dark:divide-slate-700/50">
              {members.length === 0 && (
                <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-6">{t('editCategory.noProducts')}</p>
              )}
              {members.map((p) => (
                <div key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{p.name}</span>
                  <span className="text-slate-400 dark:text-slate-500 text-xs">{p.id}</span>
                  <button
                    onClick={() => handleRemove(p.id)}
                    disabled={removingId === p.id}
                    title={t('editCategory.removeTooltip')}
                    className="ms-auto p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <XCircle size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {t('editCategory.close')}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 bg-[#1e3a8a] text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-blue-900 disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
          >
            {saving ? t('editCategory.saving') : t('editCategory.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
