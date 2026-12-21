import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ShoppingCart, RotateCcw, Search, CheckCircle2, PackageX, Undo2, ScanLine } from 'lucide-react';
import Header from '../components/Header';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import { recordSale, recordReturn } from '../api';

export default function SalesDesk({ inventoryData, activityLogs = [], onMutated }) {
  const { t } = useTranslation('salesDesk');
  const [mode, setMode] = useState('sell'); // 'sell' | 'return'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSku, setSelectedSku] = useState(null);
  const [quantity, setQuantity] = useState('');
  const [unitPriceOverride, setUnitPriceOverride] = useState('');
  const [isBroken, setIsBroken] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanFeedback, setScanFeedback] = useState('');
  const [scanFeedbackIsError, setScanFeedbackIsError] = useState(false);

  const selectedProduct = inventoryData.find((p) => p.id === selectedSku) || null;

  const searchResults = useMemo(() => {
    if (!searchQuery || selectedSku) return [];
    const q = searchQuery.toLowerCase();
    return inventoryData
      .filter((p) => p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q))
      .slice(0, 8);
  }, [searchQuery, selectedSku, inventoryData]);

  const recentTransactions = activityLogs
    .filter((log) => ['New Sale', 'Return', 'Refund Requested'].includes(log.action))
    .slice(0, 15);

  const resetForm = () => {
    setSelectedSku(null);
    setSearchQuery('');
    setQuantity('');
    setUnitPriceOverride('');
    setIsBroken(false);
  };

  const switchMode = (next) => {
    setMode(next);
    resetForm();
    setActionError('');
    setSuccessMessage('');
  };

  const handleSelectProduct = (product) => {
    setSelectedSku(product.id);
    setSearchQuery(product.name);
  };

  // The scannable payload is the SKU itself (see ProductQrModal.jsx) — a successful scan selects
  // the product directly and closes the scanner, unlike Stock Counts' repeated-scan tally flow,
  // since here there's only ever one product to pick per transaction.
  const handleScan = (decodedSku) => {
    const product = inventoryData.find((p) => p.id === decodedSku);
    if (!product) {
      setScanFeedbackIsError(true);
      setScanFeedback(t('scan.unrecognized', { code: decodedSku }));
      return;
    }
    handleSelectProduct(product);
    setScanFeedbackIsError(false);
    setScanFeedback('');
    setScannerOpen(false);
  };

  const handleSubmit = async () => {
    if (!selectedProduct) return;
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      setActionError(t('errors.quantityRequired'));
      return;
    }
    if (mode === 'sell' && qty > selectedProduct.stock) {
      setActionError(t('errors.insufficientStock', { stock: selectedProduct.stock }));
      return;
    }

    setIsSubmitting(true);
    setActionError('');
    setSuccessMessage('');
    try {
      if (mode === 'sell') {
        const payload = { skuId: selectedProduct.id, quantity: qty };
        if (unitPriceOverride) payload.unitPrice = Number(unitPriceOverride);
        await recordSale(payload);
        setSuccessMessage(t('success.sale', { count: qty, name: selectedProduct.name }));
      } else {
        await recordReturn({ skuId: selectedProduct.id, quantity: qty, isBroken });
        setSuccessMessage(t('success.return', { count: qty, name: selectedProduct.name }));
      }
      resetForm();
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900 transition-colors duration-300">
      <Header pageTitleSearchPlaceholder={t('header.searchPlaceholder')} />

      <div className="flex-1 overflow-auto p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1e3a8a] dark:text-white flex items-center gap-2">
            <ShoppingCart size={24} /> {t('header.title')}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">{t('header.subtitle')}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Form */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-6 space-y-5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => switchMode('sell')}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 text-sm font-bold transition-colors cursor-pointer ${mode === 'sell' ? 'border-[#1e3a8a] bg-blue-50 dark:bg-blue-900/30 text-[#1e3a8a] dark:text-blue-300' : 'border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-slate-300'}`}
              >
                <ShoppingCart size={16} /> {t('mode.sell')}
              </button>
              <button
                type="button"
                onClick={() => switchMode('return')}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 text-sm font-bold transition-colors cursor-pointer ${mode === 'return' ? 'border-[#1e3a8a] bg-blue-50 dark:bg-blue-900/30 text-[#1e3a8a] dark:text-blue-300' : 'border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-slate-300'}`}
              >
                <RotateCcw size={16} /> {t('mode.return')}
              </button>
            </div>

            {actionError && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm rounded-lg px-4 py-3">
                {actionError}
              </div>
            )}
            {successMessage && (
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/40 text-green-700 dark:text-green-300 text-sm rounded-lg px-4 py-3 flex items-center gap-2">
                <CheckCircle2 size={16} /> {successMessage}
              </div>
            )}

            <div className="relative">
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('form.productLabel')}</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={16} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setSelectedSku(null); }}
                    placeholder={t('form.productPlaceholder')}
                    className="w-full ps-9 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm rounded-lg py-2.5 px-3 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => { setScanFeedback(''); setScannerOpen(true); }}
                  title={t('form.scanQr')}
                  className="shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-bold transition-colors cursor-pointer"
                >
                  <ScanLine size={16} /> {t('form.scanQr')}
                </button>
              </div>
              {searchResults.length > 0 && (
                <div className="absolute z-10 mt-1 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                  {searchResults.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectProduct(p)}
                      className="w-full flex items-center gap-3 p-2.5 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-start cursor-pointer"
                    >
                      <span className="text-xl">{p.img}</span>
                      <div className="flex-1">
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{p.name}</p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{p.id} · {t('form.stockLabel', { count: p.stock })}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedProduct && (
              <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex items-center gap-4">
                <span className="text-3xl">{selectedProduct.img}</span>
                <div className="flex-1">
                  <p className="font-bold text-slate-800 dark:text-slate-200">{selectedProduct.name}</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{selectedProduct.id}</p>
                </div>
                <div className="text-end">
                  <p className="text-xs text-slate-400 dark:text-slate-500 uppercase font-bold">{t('form.currentStock')}</p>
                  <p className="text-lg font-black text-slate-800 dark:text-slate-200">{selectedProduct.stock}</p>
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('form.quantityLabel')}</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="1"
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm rounded-lg py-2.5 px-3 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
              />
            </div>

            {mode === 'sell' && (
              <div>
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('form.priceOverrideLabel')}</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={unitPriceOverride}
                  onChange={(e) => setUnitPriceOverride(e.target.value)}
                  placeholder={selectedProduct ? Number(selectedProduct.price).toFixed(2) : '0.00'}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm rounded-lg py-2.5 px-3 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                />
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t('form.priceOverrideHint')}</p>
              </div>
            )}

            {mode === 'return' && (
              <div>
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('form.conditionLabel')}</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBroken(false)}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 text-sm font-bold transition-colors cursor-pointer ${!isBroken ? 'border-green-500 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400' : 'border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-slate-300'}`}
                  >
                    <Undo2 size={16} /> {t('form.resellable')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBroken(true)}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 text-sm font-bold transition-colors cursor-pointer ${isBroken ? 'border-red-500 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400' : 'border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-slate-300'}`}
                  >
                    <PackageX size={16} /> {t('form.broken')}
                  </button>
                </div>
                {isBroken && <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">{t('form.brokenHint')}</p>}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={!selectedProduct || isSubmitting}
              className="w-full bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-3 rounded-lg text-sm font-bold transition-colors shadow-sm cursor-pointer"
            >
              {isSubmitting ? t('form.submitting') : mode === 'sell' ? t('form.recordSale') : t('form.recordReturn')}
            </button>
          </div>

          {/* Recent Transactions */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5">
            <h3 className="font-bold text-slate-800 dark:text-slate-200 mb-1">{t('recent.title')}</h3>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mb-4">{t('recent.description')}</p>
            <div className="space-y-1 max-h-[520px] overflow-y-auto">
              {recentTransactions.length > 0 ? recentTransactions.map((log) => (
                <div key={log.id} className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors">
                  <div>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{log.item}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{log.sku} · {log.timestamp}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{log.user}</p>
                  </div>
                  <span className={`text-sm font-black ${String(log.change).trim().startsWith('-') ? 'text-red-500 dark:text-red-400' : 'text-teal-600 dark:text-teal-400'}`}>
                    {log.change}
                  </span>
                </div>
              )) : (
                <p className="text-sm text-slate-400 dark:text-slate-500 italic text-center py-8">{t('recent.empty')}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onScan={handleScan}
        onClose={() => setScannerOpen(false)}
        feedback={scanFeedback}
        feedbackIsError={scanFeedbackIsError}
        title={t('scan.modalTitle')}
        hint={t('scan.modalHint')}
      />
    </main>
  );
}
