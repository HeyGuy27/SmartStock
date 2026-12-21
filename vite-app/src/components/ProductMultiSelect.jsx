import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';

// Reusable searchable checkbox list of products, shared by AddCategoryModal (optional immediate
// assignment while creating a category) and MoveProductsModal (bulk-assigning existing products
// into an already-existing category) so the list/search/select logic isn't duplicated.
export default function ProductMultiSelect({ products, selectedIds, onChange }) {
  const { t } = useTranslation('modals');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q));
  }, [products, query]);

  const toggle = (id) => {
    onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  };

  return (
    <div>
      <div className="relative mb-3">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('productMultiSelect.searchPlaceholder')}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm rounded-lg ps-9 pe-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
        />
      </div>
      <div className="max-h-56 overflow-y-auto border border-slate-100 dark:border-slate-700 rounded-lg divide-y divide-slate-50 dark:divide-slate-700/50">
        {filtered.length === 0 && (
          <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-6">{t('productMultiSelect.noMatches')}</p>
        )}
        {filtered.map((p) => (
          <label
            key={p.id}
            className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700/40 cursor-pointer text-sm"
          >
            <input
              type="checkbox"
              checked={selectedIds.includes(p.id)}
              onChange={() => toggle(p.id)}
              className="accent-[#1e3a8a]"
            />
            <span className="font-semibold text-slate-700 dark:text-slate-200">{p.name}</span>
            <span className="text-slate-400 dark:text-slate-500 text-xs">{p.id}</span>
            <span className="text-slate-400 dark:text-slate-500 text-xs ms-auto">{p.category}</span>
          </label>
        ))}
      </div>
      {selectedIds.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">{t('productMultiSelect.selectedCount', { count: selectedIds.length })}</p>
      )}
    </div>
  );
}
