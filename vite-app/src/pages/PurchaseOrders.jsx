import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardList, Plus, Trash2, PackageCheck, XCircle, AlertTriangle, Loader2 } from 'lucide-react';
import Header from '../components/Header';
import ConfirmModal from '../components/ConfirmModal';
import {
  getPurchaseOrders, createPurchaseOrder, receivePurchaseOrder, cancelPurchaseOrder,
} from '../api';
import { formatMoney as sharedFormatMoney } from '../utils/formatMoney';

// Purchase orders page: manual creation (product picker + qty per line), status
// filter, receive/cancel. Restock buttons elsewhere (Dashboard, Products) also land
// here as real orders — stock only moves when an order is received, which the
// backend logs as an explained 'Restock' movement (see backend/lib/purchaseOrders.js).
const STATUS_FILTERS = ['all', 'ordered', 'received', 'cancelled'];
const STATUS_PILL = {
  ordered: 'bg-[#eef0ff] dark:bg-indigo-900/40 text-[#4f5bff] dark:text-indigo-300',
  received: 'bg-[#e5f6ee] dark:bg-emerald-900/30 text-[#1e9e6a] dark:text-emerald-400',
  cancelled: 'bg-slate-100 dark:bg-slate-700/60 text-slate-500 dark:text-slate-400',
};

export default function PurchaseOrders({ inventoryData = [], currency, exchangeRateUsdToIls, onMutated }) {
  const { t, i18n } = useTranslation('purchaseOrders');
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState(null); // array of SKUs
  const [pendingId, setPendingId] = useState(null);
  const [cancelTargetId, setCancelTargetId] = useState(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [lines, setLines] = useState([{ sku: '', qty: '' }]);
  const [note, setNote] = useState('');
  const [isPlacing, setIsPlacing] = useState(false);

  const formatMoney = (value) => sharedFormatMoney(value, currency, exchangeRateUsdToIls);
  const productName = (item) => (
    i18n.language === 'he' && item.hebrew_name ? item.hebrew_name : (item.name || item.sku)
  );
  const formatDate = (value) => (value ? value.slice(0, 10) : '');

  const loadOrders = useCallback(() => {
    setIsLoading(true);
    getPurchaseOrders(statusFilter === 'all' ? null : statusFilter)
      .then(setOrders)
      .catch((err) => setActionError(err.message))
      .finally(() => setIsLoading(false));
  }, [statusFilter]);

  useEffect(() => { loadOrders(); }, [loadOrders]);

  const resetCreateForm = () => {
    setLines([{ sku: '', qty: '' }]);
    setNote('');
  };

  const canSubmit = lines.length > 0
    && lines.every((l) => l.sku && Number.isInteger(Number(l.qty)) && Number(l.qty) >= 1);

  const handleCreate = async () => {
    if (!canSubmit || isPlacing) return;
    setActionError('');
    setNotice('');
    setDuplicateWarning(null);
    setIsPlacing(true);
    try {
      const created = await createPurchaseOrder({
        items: lines.map((l) => ({ sku: l.sku, qty: Number(l.qty) })),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setNotice(t('notice.created', { id: created.id }));
      if (created.warning?.duplicateOpenSkus?.length > 0) {
        setDuplicateWarning(created.warning.duplicateOpenSkus);
      }
      resetCreateForm();
      setIsCreateOpen(false);
      if (statusFilter !== 'all' && statusFilter !== 'ordered') setStatusFilter('ordered');
      else loadOrders();
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setIsPlacing(false);
    }
  };

  const handleReceive = async (id) => {
    setActionError('');
    setNotice('');
    setPendingId(id);
    try {
      await receivePurchaseOrder(id);
      setNotice(t('notice.received', { id }));
      loadOrders();
      onMutated?.(); // stock + activity logs changed
    } catch (err) {
      setActionError(err.message);
    } finally {
      setPendingId(null);
    }
  };

  const handleCancel = async () => {
    const id = cancelTargetId;
    if (id === null) return;
    setActionError('');
    setNotice('');
    setPendingId(id);
    try {
      await cancelPurchaseOrder(id);
      setNotice(t('notice.cancelled', { id }));
      setCancelTargetId(null);
      loadOrders();
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
      setCancelTargetId(null);
    } finally {
      setPendingId(null);
    }
  };

  const updateLine = (index, patch) => {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  };

  return (
    <div className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900 transition-colors">
      <Header />
      {actionError && (
        <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 text-sm font-semibold px-6 py-2 text-center flex items-center justify-between">
          <span>{actionError}</span>
          <button onClick={() => setActionError('')} className="text-red-400 hover:text-red-600 font-bold px-2 cursor-pointer">×</button>
        </div>
      )}
      {notice && (
        <div className="bg-[#e5f6ee] dark:bg-emerald-900/30 text-[#146c43] dark:text-emerald-200 text-sm font-semibold px-6 py-2 text-center flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="font-bold px-2 cursor-pointer">×</button>
        </div>
      )}
      {duplicateWarning && (
        <div className="bg-[#fdf6e3] dark:bg-amber-900/20 text-[#8a6d1a] dark:text-amber-200 border-b border-[#f0e3bb] dark:border-amber-800/40 text-sm font-semibold px-6 py-2 text-center flex items-center justify-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{t('create.duplicateWarning', { skus: duplicateWarning.join(', ') })}</span>
          <button onClick={() => setDuplicateWarning(null)} className="font-bold px-2 cursor-pointer">×</button>
        </div>
      )}

      <div className="flex-1 overflow-auto p-6 sm:p-8 pb-20 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#232633] dark:text-slate-100 flex items-center gap-3">
              <ClipboardList className="text-[#4f5bff] dark:text-indigo-300" />
              {t('title')}
            </h1>
            <p className="text-[#6f7494] dark:text-slate-400 mt-1 text-sm">{t('subtitle')}</p>
          </div>
          <button
            onClick={() => setIsCreateOpen((v) => !v)}
            className="ss-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
          >
            <Plus size={16} /> {t('newOrder')}
          </button>
        </div>

        {isCreateOpen && (
          <div className="ss-card p-5 space-y-4">
            <h2 className="ss-heading">{t('create.title')}</h2>
            <div className="space-y-3">
              {lines.map((line, index) => {
                const product = inventoryData.find((p) => p.id === line.sku);
                return (
                  <div key={index} className="flex flex-col sm:flex-row gap-3 sm:items-end">
                    <label className="flex-1 block">
                      <span className="ss-eyebrow block mb-1.5">{t('create.product')}</span>
                      <select
                        value={line.sku}
                        onChange={(e) => updateLine(index, { sku: e.target.value })}
                        className="ss-input px-3 py-2.5"
                      >
                        <option value="">{t('create.selectProduct')}</option>
                        {inventoryData.map((p) => (
                          <option key={p.id} value={p.id}>
                            {(i18n.language === 'he' && p.hebrewName ? p.hebrewName : p.name)} ({p.id})
                          </option>
                        ))}
                      </select>
                      {product && (
                        <span className="text-xs text-[#8b90b3] dark:text-slate-500 mt-1 block">
                          {t('create.stockHint', { stock: product.stock, threshold: product.threshold })}
                        </span>
                      )}
                    </label>
                    <label className="block sm:w-32">
                      <span className="ss-eyebrow block mb-1.5">{t('create.quantity')}</span>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={line.qty}
                        onChange={(e) => updateLine(index, { qty: e.target.value })}
                        className="ss-input px-3 py-2.5"
                      />
                    </label>
                    {lines.length > 1 && (
                      <button
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                        title={t('create.removeLine')}
                        className="p-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-[9px] transition-colors cursor-pointer self-start sm:self-auto"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              onClick={() => setLines((prev) => [...prev, { sku: '', qty: '' }])}
              className="ss-btn-ghost px-4 py-2 text-sm inline-flex items-center gap-2"
            >
              <Plus size={14} /> {t('create.addLine')}
            </button>
            <label className="block">
              <span className="ss-eyebrow block mb-1.5">{t('create.note')}</span>
              <input
                type="text"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('create.notePlaceholder')}
                className="ss-input px-3 py-2.5"
              />
            </label>
            <div className="flex flex-wrap gap-3 justify-end">
              <button
                onClick={() => { setIsCreateOpen(false); resetCreateForm(); }}
                className="ss-btn-ghost px-5 py-2.5 text-sm"
              >
                {t('create.cancel')}
              </button>
              <button
                onClick={handleCreate}
                disabled={!canSubmit || isPlacing}
                className="ss-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2"
              >
                {isPlacing && <Loader2 size={14} className="animate-spin" />}
                {isPlacing ? t('create.placing') : t('create.submit')}
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-[#232633] dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-800 border border-[#d9dcef] dark:border-slate-600 text-[#555a75] dark:text-slate-300 hover:bg-[#f5f6fa] dark:hover:bg-slate-700'
              }`}
            >
              {t(`filter.${status}`)}
            </button>
          ))}
        </div>

        {isLoading ? (
          <p className="text-sm text-[#6f7494] dark:text-slate-400 py-10 text-center">{t('list.loading')}</p>
        ) : orders.length === 0 ? (
          <div className="ss-card p-10 text-center text-sm text-[#6f7494] dark:text-slate-400">
            {statusFilter === 'all'
              ? t('list.empty')
              : t('list.emptyFiltered', { status: t(`status.${statusFilter}`) })}
          </div>
        ) : (
          <div className="space-y-3.5">
            {orders.map((order) => (
              <div key={order.id} className="ss-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="ss-heading flex items-center gap-2.5">
                      {t('list.orderNumber', { id: order.id })}
                      <span className={`ss-pill ${STATUS_PILL[order.status] || STATUS_PILL.cancelled}`}>
                        {t(`status.${order.status}`)}
                      </span>
                    </h3>
                    <p className="text-xs text-[#8b90b3] dark:text-slate-500 mt-1">
                      {t('list.createdBy', { name: order.created_by_name || '—', date: formatDate(order.created_at) })}
                      {order.received_at && <> · {t('list.receivedAt', { date: formatDate(order.received_at) })}</>}
                    </p>
                    {order.note && (
                      <p className="text-sm text-[#555a75] dark:text-slate-400 mt-1">{order.note}</p>
                    )}
                  </div>
                  <div className="text-end">
                    <p className="text-sm font-semibold text-[#232633] dark:text-slate-100">
                      {t('list.totalUnits', { count: order.total_units })}
                    </p>
                    <p className="text-xs text-[#8b90b3] dark:text-slate-500">
                      {t('list.totalCost', { amount: formatMoney(order.total_cost) })}
                    </p>
                  </div>
                </div>

                <ul className="mt-4 divide-y divide-[#eef0f7] dark:divide-slate-700/60">
                  {order.items.map((item) => (
                    <li key={item.sku} className="py-2 flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="shrink-0">{item.img || '📦'}</span>
                        <span className="font-medium text-[#33365a] dark:text-slate-200 truncate">{productName(item)}</span>
                        <span className="text-xs text-[#8b90b3] dark:text-slate-500 shrink-0" dir="ltr">{item.sku}</span>
                      </span>
                      <span className="font-semibold text-[#555a75] dark:text-slate-300 shrink-0">
                        {t('list.lineQty', { qty: item.qty })}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.status === 'ordered' && (
                  <div className="mt-4 flex flex-wrap gap-3 justify-end">
                    <button
                      onClick={() => setCancelTargetId(order.id)}
                      disabled={pendingId === order.id}
                      className="ss-btn-ghost px-4 py-2 text-sm inline-flex items-center gap-2 disabled:opacity-60"
                    >
                      <XCircle size={15} />
                      {pendingId === order.id ? t('actions.cancelling') : t('actions.cancelOrder')}
                    </button>
                    <button
                      onClick={() => handleReceive(order.id)}
                      disabled={pendingId === order.id}
                      className="ss-btn-primary px-4 py-2 text-sm inline-flex items-center gap-2"
                    >
                      {pendingId === order.id
                        ? <Loader2 size={15} className="animate-spin" />
                        : <PackageCheck size={15} />}
                      {pendingId === order.id ? t('actions.receiving') : t('actions.receive')}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={cancelTargetId !== null}
        title={t('confirmCancel.title', { id: cancelTargetId ?? '' })}
        message={t('confirmCancel.message')}
        confirmLabel={t('confirmCancel.confirm')}
        loading={pendingId !== null && pendingId === cancelTargetId}
        onCancel={() => setCancelTargetId(null)}
        onConfirm={handleCancel}
      />
    </div>
  );
}
