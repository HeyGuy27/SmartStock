import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardList, Filter, CheckCircle2, AlertTriangle, TrendingUp, ScanLine, Info, QrCode } from 'lucide-react';
import Header from '../components/Header';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import ProductQrModal from '../components/ProductQrModal';
import { submitStockCount, getCategories } from '../api';
import { categoryBadgeClasses } from '../utils/categoryColors';

export default function InventoryCounting({ inventoryData, onMutated }) {
  const { t } = useTranslation('inventoryCounting');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    getCategories().then(setCategories).catch(() => {});
  }, []);

  const categoryBadgeFor = (categoryName) => {
    const cat = categories.find((c) => c.name === categoryName);
    return categoryBadgeClasses(cat?.color);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [countedValues, setCountedValues] = useState({}); // sku -> raw input string
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [results, setResults] = useState(null); // { verified, shortages, overages }
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanFeedback, setScanFeedback] = useState('');
  const [scanFeedbackIsError, setScanFeedbackIsError] = useState(false);
  const [qrModalItem, setQrModalItem] = useState(null);

  const filteredData = inventoryData.filter(item => {
    const matchesCategory = categoryFilter === 'All Categories' || item.category === categoryFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch = !searchQuery || item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  const enteredCount = Object.values(countedValues).filter(v => v !== '' && v !== undefined).length;

  const handleCountChange = (sku, value) => {
    setCountedValues(prev => ({ ...prev, [sku]: value }));
  };

  // Scan-to-tally: each scan of a product's QR code represents physically counting one more
  // unit, matching how a real handheld scanner is used during a cycle count — not a single
  // lookup-then-type-a-number flow.
  const handleScan = (decodedSku) => {
    const product = inventoryData.find(item => item.id === decodedSku);
    if (!product) {
      setScanFeedbackIsError(true);
      setScanFeedback(t('scan.unrecognized', { code: decodedSku }));
      return;
    }
    const newTally = (Number(countedValues[decodedSku]) || 0) + 1;
    setCountedValues(prev => ({ ...prev, [decodedSku]: String(newTally) }));
    setScanFeedbackIsError(false);
    setScanFeedback(t('scan.scanned', { name: product.name, tally: newTally }));
  };

  const discrepancyFor = (item) => {
    const raw = countedValues[item.id];
    if (raw === undefined || raw === '') return null;
    const counted = Number(raw);
    if (!Number.isFinite(counted)) return null;
    return counted - item.stock; // negative = shortage, positive = overage, 0 = match
  };

  const handleSubmit = async () => {
    const counts = Object.entries(countedValues)
      .filter(([, v]) => v !== '' && v !== undefined && Number.isFinite(Number(v)))
      .map(([sku, v]) => ({ sku, countedStock: Number(v) }));
    if (counts.length === 0) return;

    setIsSubmitting(true);
    setActionError('');
    try {
      const response = await submitStockCount({ counts, note: note.trim() || undefined });
      setResults(response);
      setCountedValues({});
      setNote('');
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex-1 flex flex-col h-dvh overflow-hidden bg-white dark:bg-slate-900 transition-colors duration-300">
      <Header pageTitleSearchPlaceholder={t('header.searchPlaceholder')} />

      <div className="flex-1 overflow-auto p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1e3a8a] dark:text-white flex items-center gap-2">
            <ClipboardList size={24} /> {t('header.title')}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            {t('header.subtitle')}
          </p>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300">
          <Info size={18} className="mt-0.5 shrink-0 text-slate-400" />
          <p>
            {t('info.pre')}{' '}
            <strong>{t('info.scanToCount')}</strong> {t('info.post')}
          </p>
        </div>

        {actionError && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm rounded-lg px-4 py-3">
            {actionError}
          </div>
        )}

        {results && (
          <div className="bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/30 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#1e3a8a] dark:text-blue-300 uppercase tracking-wider">{t('results.title')}</h2>
            <div className="flex flex-wrap gap-4 text-sm">
              <span className="inline-flex items-center gap-1.5 text-green-700 dark:text-green-400 font-semibold">
                <CheckCircle2 size={16} /> {t('results.verified', { count: results.verified.length })}
              </span>
              <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400 font-semibold">
                <AlertTriangle size={16} /> {t('results.shortagesFound', { count: results.shortages.length })}
                {results.shortages.length > 0 && t('results.unitsSuffix', { units: results.shortages.reduce((s, r) => s + r.gap, 0) })}
              </span>
              <span className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400 font-semibold">
                <TrendingUp size={16} /> {t('results.overagesFound', { count: results.overages.length })}
                {results.overages.length > 0 && t('results.unitsSuffix', { units: results.overages.reduce((s, r) => s + r.gap, 0) })}
              </span>
            </div>
            {(results.shortages.length > 0 || results.overages.length > 0) && (
              <ul className="text-sm text-slate-600 dark:text-slate-300 space-y-1">
                {results.shortages.map(r => (
                  <li key={`s-${r.sku}`}>
                    <span className="font-semibold text-red-600 dark:text-red-400">−{r.gap}</span> {r.name} ({r.sku}) — {t('results.shortageDetail', { severity: r.severity })}
                  </li>
                ))}
                {results.overages.map(r => (
                  <li key={`o-${r.sku}`}>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">+{r.gap}</span> {r.name} ({r.sku}) — {t('results.overageDetail')}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
            <Filter size={16} /> {t('filters.label')}
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 min-w-[140px] transition-colors"
          >
            <option value="All Categories">{t('filters.allCategories')}</option>
            {categories.map((c) => <option key={c.name}>{c.name}</option>)}
          </select>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('filters.searchPlaceholder')}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 min-w-[220px] transition-colors"
          />
          <button
            onClick={() => { setScanFeedback(''); setScannerOpen(true); }}
            className="ml-auto bg-[#1e3a8a] hover:bg-[#1e3a8a]/90 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors shadow-sm inline-flex items-center gap-2"
          >
            <ScanLine size={16} /> {t('scanButton')}
          </button>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden transition-colors duration-300">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-semibold text-xs uppercase tracking-wider">
                  <th className="py-4 px-6 w-[35%]">{t('table.productInfo')}</th>
                  <th className="py-4 px-6">{t('table.category')}</th>
                  <th className="py-4 px-6">{t('table.systemStock')}</th>
                  <th className="py-4 px-6">{t('table.countedQty')}</th>
                  <th className="py-4 px-6">{t('table.discrepancy')}</th>
                  <th className="py-4 px-6 text-right">{t('table.code')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {filteredData.map((item) => {
                  const discrepancy = discrepancyFor(item);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-xl shadow-sm border border-slate-200/50 dark:border-slate-600 shrink-0">
                            {item.img}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">{item.name}</p>
                            <p className="text-xs font-mono text-slate-400 dark:text-slate-500 mt-0.5">{item.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6">
                        <span className={`inline-flex items-center justify-center px-2.5 py-1 text-xs font-semibold rounded-md border whitespace-nowrap ${categoryBadgeFor(item.category)}`}>
                          {item.category}
                        </span>
                      </td>
                      <td className="py-4 px-6 font-bold text-slate-800 dark:text-slate-200">{item.stock}</td>
                      <td className="py-4 px-6">
                        <input
                          type="number"
                          min="0"
                          value={countedValues[item.id] ?? ''}
                          onChange={(e) => handleCountChange(item.id, e.target.value)}
                          placeholder={String(item.stock)}
                          className="w-24 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-1.5 px-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                        />
                      </td>
                      <td className="py-4 px-6">
                        {discrepancy === null ? (
                          <span className="text-slate-300 dark:text-slate-600">—</span>
                        ) : discrepancy === 0 ? (
                          <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400 text-sm font-semibold">
                            <CheckCircle2 size={14} /> {t('table.matches')}
                          </span>
                        ) : discrepancy < 0 ? (
                          <span className="text-red-600 dark:text-red-400 text-sm font-bold">{discrepancy} {t('table.missing')}</span>
                        ) : (
                          <span className="text-blue-600 dark:text-blue-400 text-sm font-bold">+{discrepancy} {t('table.found')}</span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <button
                          onClick={() => setQrModalItem(item)}
                          className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-600 shadow-sm"
                          title={t('table.viewCode')}
                        >
                          <QrCode size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 p-5 space-y-3">
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">{t('note.label')}</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('note.placeholder')}
            rows={2}
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          <button
            onClick={handleSubmit}
            disabled={enteredCount === 0 || isSubmitting}
            className="bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2.5 rounded-lg text-sm font-bold transition-colors shadow-sm"
          >
            {isSubmitting ? t('note.submitting') : t('note.submitCount', { count: enteredCount })}
          </button>
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onScan={handleScan}
        onClose={() => setScannerOpen(false)}
        feedback={scanFeedback}
        feedbackIsError={scanFeedbackIsError}
      />

      <ProductQrModal
        open={!!qrModalItem}
        product={qrModalItem}
        onClose={() => setQrModalItem(null)}
      />
    </main>
  );
}
