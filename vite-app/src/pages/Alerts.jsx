import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bell, AlertTriangle, Clock, TrendingUp, TrendingDown, ShieldAlert,
  Search, CheckCircle2, Trash2, CheckCheck,
} from 'lucide-react';
import Header from '../components/Header';
import ProductInsightModal from '../components/ProductInsightModal';
import ConfirmModal from '../components/ConfirmModal';
import SortableTh from '../components/SortableTh';
import { getAlerts, updateAlertStatus, getAlertHistory } from '../api';
import { useAuth } from '../AuthContext';
import useModalDismiss from '../hooks/useModalDismiss';

const TYPE_META = {
  low_stock: { labelKey: 'types.lowStock', Icon: AlertTriangle, badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
  dead_stock: { labelKey: 'types.deadStock', Icon: Clock, badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' },
  anomaly_spike: { labelKey: 'types.salesSpike', Icon: TrendingUp, badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
  anomaly_drop: { labelKey: 'types.salesDrop', Icon: TrendingDown, badge: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' },
  shrinkage: { labelKey: 'types.shrinkage', Icon: ShieldAlert, badge: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400' },
};

const SEVERITY_BADGE = {
  low: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  medium: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  high: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
};

const SEVERITY_RANK = { low: 1, medium: 2, high: 3 };

const HANDLING_BADGE = {
  open: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  acknowledged: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  investigating: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  resolved: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
};

const RESOLUTION_REASONS = ['damaged', 'theft_suspected', 'counting_error', 'supplier_shortfall', 'other'];
const STATUS_RANK = (row) => (row.isClientOnly ? 2 : row.is_read ? 1 : 0);

export default function Alerts({ inventoryData = [], deadStockDays = 90 }) {
  useModalDismiss(() => setResolveTarget(null), true);
  const { t } = useTranslation('alerts');
  const { onMarkAlertRead, onClearAllAlerts, onMarkAllAlertsRead } = useAuth();
  const [serverRows, setServerRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [readFilter, setReadFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [insightSku, setInsightSku] = useState(null);
  const [insightAlertContext, setInsightAlertContext] = useState(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [sortBy, setSortBy] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [tab, setTab] = useState('active');
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolveReason, setResolveReason] = useState('damaged');
  const [resolveNote, setResolveNote] = useState('');
  const [resolveError, setResolveError] = useState('');

  const loadActive = () => getAlerts(false, 300).then(setServerRows);

  useEffect(() => {
    setLoading(true);
    loadActive()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const loadHistory = () => {
    setHistoryLoading(true);
    return getAlertHistory(200)
      .then(setHistoryRows)
      .catch((err) => setActionError(t('handling.errors.historyFailed', { error: err.message })))
      .finally(() => setHistoryLoading(false));
  };

  useEffect(() => {
    if (tab === 'history') loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const productBySku = useMemo(
    () => new Map(inventoryData.map((item) => [item.id, item])),
    [inventoryData]
  );

  const rows = useMemo(() => {
    const lowStock = inventoryData
      .filter((item) => item.stock < item.threshold)
      .map((item) => ({
        id: `low-${item.id}`,
        type: 'low_stock',
        severity: 'low',
        sku_id: item.id,
        message: t('messages.lowStock', { name: item.name }),
        detail: { stock: item.stock, threshold: item.threshold },
        created_at: '—',
        is_read: null,
        isClientOnly: true,
      }));
    const deadStock = inventoryData
      .filter((item) => item.daysUnsold > deadStockDays)
      .map((item) => ({
        id: `dead-${item.id}`,
        type: 'dead_stock',
        severity: 'medium',
        sku_id: item.id,
        message: t('messages.deadStock', { name: item.name }),
        detail: { daysUnsold: item.daysUnsold },
        created_at: '—',
        is_read: null,
        isClientOnly: true,
      }));
    const server = serverRows.map((row) => ({ ...row, isClientOnly: false }));
    return [...server, ...lowStock, ...deadStock];
  }, [inventoryData, deadStockDays, serverRows, t]);

  const summary = useMemo(() => ({
    total: rows.length,
    unread: serverRows.filter((r) => !r.is_read).length,
    shrinkage: rows.filter((r) => r.type === 'shrinkage').length,
    anomalies: rows.filter((r) => r.type === 'anomaly_spike' || r.type === 'anomaly_drop').length,
  }), [rows, serverRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return rows
      .filter((row) => typeFilter === 'all' || row.type === typeFilter)
      .filter((row) => {
        if (readFilter === 'all' || row.isClientOnly) return true;
        return readFilter === 'unread' ? !row.is_read : !!row.is_read;
      })
      .filter((row) => !searchQuery
        || row.message.toLowerCase().includes(q)
        || row.sku_id.toLowerCase().includes(q));
  }, [rows, typeFilter, readFilter, searchQuery]);

  const sortedRows = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    const productNameFor = (row) => (productBySku.get(row.sku_id)?.name || row.sku_id).toLowerCase();
    const compare = (a, b) => {
      switch (sortBy) {
        case 'product':
          return productNameFor(a).localeCompare(productNameFor(b)) * dir;
        case 'type': {
          const labelFor = (row) => (TYPE_META[row.type] ? t(TYPE_META[row.type].labelKey) : row.type);
          return labelFor(a).localeCompare(labelFor(b)) * dir;
        }
        case 'message':
          return a.message.localeCompare(b.message) * dir;
        case 'severity':
          return ((SEVERITY_RANK[a.severity] || 0) - (SEVERITY_RANK[b.severity] || 0)) * dir;
        case 'status':
          return (STATUS_RANK(a) - STATUS_RANK(b)) * dir;
        case 'date':
        default:
          return a.created_at.localeCompare(b.created_at) * dir;
      }
    };
    return [...filteredRows].sort(compare);
  }, [filteredRows, sortBy, sortDir, productBySku, t]);

  const handleSort = (key) => {
    if (sortBy === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else { setSortBy(key); setSortDir('desc'); }
  };

  const handleRowClick = (row) => {
    setInsightSku(row.sku_id);
    setInsightAlertContext(row);
    if (!row.isClientOnly && !row.is_read) {
      onMarkAlertRead?.(row.id);
      setServerRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, is_read: 1 } : r)));
    }
  };

  const handleReadAll = () => {
    setServerRows((prev) => prev.map((r) => ({ ...r, is_read: 1 })));
    onMarkAllAlertsRead?.();
  };

  const handleClearAll = () => {
    setServerRows([]);
    onClearAllAlerts?.();
    setIsClearConfirmOpen(false);
  };

  // Handling workflow (server alerts only — low/dead-stock rows are client-only).
  const applyStatus = async (row, payload) => {
    setBusyId(row.id);
    setActionError('');
    try {
      const updated = await updateAlertStatus(row.id, payload);
      if (updated.handling_status === 'resolved') {
        setServerRows((prev) => prev.filter((r) => r.id !== row.id));
      } else {
        setServerRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, ...updated } : r)));
        setHistoryRows((prev) => prev.filter((r) => r.id !== row.id));
      }
      return { updated };
    } catch (err) {
      const message = t('handling.errors.updateFailed', { error: err.message });
      setActionError(message);
      return { error: message };
    } finally {
      setBusyId(null);
    }
  };

  const openResolve = (row) => {
    setResolveTarget(row);
    setResolveReason('damaged');
    setResolveNote('');
    setResolveError('');
  };

  const submitResolve = async () => {
    if (resolveReason === 'other' && !resolveNote.trim()) {
      setResolveError(t('handling.noteRequiredForOther'));
      return;
    }
    const { updated, error } = await applyStatus(resolveTarget, {
      status: 'resolved',
      reason: resolveReason,
      note: resolveNote.trim() || undefined,
    });
    if (updated) setResolveTarget(null);
    else setResolveError(error);
  };

  const cards = [
    { label: t('cards.totalAlerts'), value: summary.total, color: 'bg-slate-800', icon: Bell },
    { label: t('cards.unread'), value: summary.unread, color: 'bg-blue-600', icon: Bell },
    { label: t('cards.shrinkage'), value: summary.shrinkage, color: 'bg-purple-600', icon: ShieldAlert },
    { label: t('cards.anomalies'), value: summary.anomalies, color: 'bg-orange-500', icon: TrendingUp },
  ];

  const hasServerRows = serverRows.length > 0;

  return (
    <div className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900 transition-colors duration-300">
      <Header />
      <div className="flex-1 overflow-auto p-8 font-sans pb-20 animate-in fade-in slide-in-from-bottom-2 duration-300">

        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight">{t('header.title')}</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">
              {t('header.subtitle')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleReadAll}
              disabled={!hasServerRows || summary.unread === 0}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4" /> {t('header.readAll')}
            </button>
            <button
              onClick={() => setIsClearConfirmOpen(true)}
              disabled={!hasServerRows}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-900/20 hover:border-red-200 dark:hover:border-red-800 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" /> {t('header.clearAll')}
            </button>
          </div>
        </div>

        {/* Summary cards, Shrinkage placed first to prioritize "unaccounted items" */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          {[cards[2], cards[0], cards[1], cards[3]].map((card) => (
            <div key={card.label} className={`${card.color} rounded-2xl p-6 text-white shadow-xl relative overflow-hidden`}>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-wider opacity-80">{card.label}</p>
                <card.icon className="w-5 h-5 opacity-70" />
              </div>
              <p className="text-3xl font-black">{card.value}</p>
            </div>
          ))}
        </div>

        {/* Active / resolved-history tabs */}
        <div className="flex gap-2 mb-6">
          {['active', 'history'].map((key) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${tab === key
                ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
            >
              {t(`tabs.${key}`)}
            </button>
          ))}
        </div>

        {actionError && (
          <p className="text-sm text-red-600 dark:text-red-400 mb-4">{actionError}</p>
        )}

        {tab === 'history' ? (
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left min-w-[900px]">
                <thead className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700 text-[11px] font-black text-slate-400 uppercase tracking-[0.15em]">
                  <tr>
                    <th className="px-6 py-4">{t('table.product')}</th>
                    <th className="px-6 py-4">{t('table.message')}</th>
                    <th className="px-6 py-4">{t('handling.historyTable.reason')}</th>
                    <th className="px-6 py-4">{t('handling.historyTable.note')}</th>
                    <th className="px-6 py-4">{t('handling.historyTable.resolvedBy')}</th>
                    <th className="px-6 py-4">{t('handling.historyTable.resolvedAt')}</th>
                    <th className="px-6 py-4">{t('handling.actions.handling')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                  {historyLoading && (
                    <tr><td colSpan="7" className="px-6 py-16 text-center text-sm text-slate-400 dark:text-slate-500">{t('table.loading')}</td></tr>
                  )}
                  {!historyLoading && historyRows.length === 0 && (
                    <tr>
                      <td colSpan="7" className="px-6 py-16 text-center">
                        <div className="flex flex-col items-center justify-center">
                          <CheckCircle2 className="w-10 h-10 text-green-500 mb-3" />
                          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-1">{t('handling.historyEmptyTitle')}</h3>
                          <p className="text-sm text-slate-500 dark:text-slate-400">{t('handling.historyEmptySubtitle')}</p>
                        </div>
                      </td>
                    </tr>
                  )}
                  {!historyLoading && historyRows.map((row) => {
                    const product = productBySku.get(row.sku_id);
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors">
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-3">
                            <span className="text-xl">{product?.img || '📦'}</span>
                            <div>
                              <p className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-none mb-1">{product?.name || row.sku_id}</p>
                              <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500 uppercase">{row.sku_id}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5 text-sm text-slate-600 dark:text-slate-300 max-w-md">{row.message}</td>
                        <td className="px-6 py-5">
                          <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider ${HANDLING_BADGE.resolved}`}>
                            {t(`handling.reasons.${row.resolution_reason}`, { defaultValue: row.resolution_reason || '—' })}
                          </span>
                        </td>
                        <td className="px-6 py-5 text-sm text-slate-600 dark:text-slate-300 max-w-xs">{row.resolution_note || '—'}</td>
                        <td className="px-6 py-5 text-sm text-slate-600 dark:text-slate-300">{row.resolved_by_name || '—'}</td>
                        <td className="px-6 py-5 text-sm text-slate-500 dark:text-slate-400">{row.resolved_at || '—'}</td>
                        <td className="px-6 py-5">
                          <button
                            disabled={busyId === row.id}
                            onClick={async () => { const { updated } = await applyStatus(row, { status: 'open' }); if (updated) loadActive().catch(() => {}); }}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors whitespace-nowrap"
                          >
                            {t('handling.actions.reopen')}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
        <>
        {/* Filters */}
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 mb-8 flex flex-wrap gap-4">
          <div className="relative flex-1 md:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder={t('filters.searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 pl-10 pr-4 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500/20 outline-none"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <option value="all">{t('filters.allTypes')}</option>
            {Object.entries(TYPE_META).map(([key, meta]) => (
              <option key={key} value={key}>{t(meta.labelKey)}</option>
            ))}
          </select>
          <select
            value={readFilter}
            onChange={(e) => setReadFilter(e.target.value)}
            className="px-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <option value="all">{t('filters.read.all')}</option>
            <option value="unread">{t('filters.read.unread')}</option>
            <option value="read">{t('filters.read.read')}</option>
          </select>
        </div>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400 mb-4">{t('errors.loadFailed', { error })}</p>
        )}

        {/* Table */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left min-w-[900px]">
              <thead className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700 text-[11px] font-black text-slate-400 uppercase tracking-[0.15em]">
                <tr>
                  <SortableTh label={t('table.product')} sortKey="product" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="px-6 py-4" />
                  <SortableTh label={t('table.type')} sortKey="type" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="px-6 py-4" />
                  <SortableTh label={t('table.message')} sortKey="message" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="px-6 py-4" />
                  <SortableTh label={t('table.severity')} sortKey="severity" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="px-6 py-4" />
                  <SortableTh label={t('table.date')} sortKey="date" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="px-6 py-4" />
                  <SortableTh label={t('table.status')} sortKey="status" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="px-6 py-4" />
                  <th className="px-6 py-4">{t('handling.actions.handling')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                {loading && (
                  <tr><td colSpan="7" className="px-6 py-16 text-center text-sm text-slate-400 dark:text-slate-500">{t('table.loading')}</td></tr>
                )}
                {!loading && sortedRows.length === 0 && (
                  <tr>
                    <td colSpan="7" className="px-6 py-16 text-center">
                      <div className="flex flex-col items-center justify-center">
                        <CheckCircle2 className="w-10 h-10 text-green-500 mb-3" />
                        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-1">{t('table.emptyTitle')}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{t('table.emptySubtitle')}</p>
                      </div>
                    </td>
                  </tr>
                )}
                {!loading && sortedRows.map((row) => {
                  const typeMeta = TYPE_META[row.type];
                  const meta = typeMeta
                    ? { label: t(typeMeta.labelKey), Icon: typeMeta.Icon, badge: typeMeta.badge }
                    : { label: row.type, Icon: Bell, badge: 'bg-slate-100 text-slate-600' };
                  const product = productBySku.get(row.sku_id);
                  return (
                    <tr
                      key={row.id}
                      onClick={() => handleRowClick(row)}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors cursor-pointer"
                    >
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-3">
                          <span className="text-xl">{product?.img || '📦'}</span>
                          <div>
                            <p className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-none mb-1">{product?.name || row.sku_id}</p>
                            <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500 uppercase">{row.sku_id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${meta.badge}`}>
                          <meta.Icon size={12} /> {meta.label}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-sm text-slate-600 dark:text-slate-300 max-w-md">{row.message}</td>
                      <td className="px-6 py-5">
                        <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider ${SEVERITY_BADGE[row.severity] || SEVERITY_BADGE.low}`}>
                          {t(`severityLevels.${row.severity}`, { defaultValue: row.severity })}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-sm text-slate-500 dark:text-slate-400">{row.created_at}</td>
                      <td className="px-6 py-5">
                        {row.isClientOnly ? (
                          <span className="text-xs font-bold text-slate-400 dark:text-slate-500">—</span>
                        ) : (
                          <div className="flex flex-col items-start gap-1">
                            <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider ${HANDLING_BADGE[row.handling_status] || HANDLING_BADGE.open}`}>
                              {t(`handling.statuses.${row.handling_status || 'open'}`)}
                            </span>
                            {!row.is_read && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-black text-blue-600 dark:text-blue-400">
                                <span className="w-1.5 h-1.5 bg-blue-500 rounded-full"></span> {t('table.statusNew')}
                              </span>
                            )}
                            {row.status_updated_by_name && (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                {t('handling.updatedBy', {
                                  status: t(`handling.statuses.${row.handling_status || 'open'}`),
                                  name: row.status_updated_by_name,
                                  at: row.status_updated_at || '',
                                })}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-5" onClick={(e) => e.stopPropagation()}>
                        {row.isClientOnly ? (
                          <span className="text-xs font-bold text-slate-400 dark:text-slate-500">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {row.handling_status !== 'acknowledged' && (
                              <button
                                disabled={busyId === row.id}
                                onClick={() => applyStatus(row, { status: 'acknowledged' })}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 hover:bg-amber-200 dark:hover:bg-amber-900/50 disabled:opacity-50 transition-colors whitespace-nowrap"
                              >
                                {t('handling.actions.acknowledge')}
                              </button>
                            )}
                            {row.handling_status !== 'investigating' && (
                              <button
                                disabled={busyId === row.id}
                                onClick={() => applyStatus(row, { status: 'investigating' })}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 hover:bg-orange-200 dark:hover:bg-orange-900/50 disabled:opacity-50 transition-colors whitespace-nowrap"
                              >
                                {t('handling.actions.investigate')}
                              </button>
                            )}
                            <button
                              disabled={busyId === row.id}
                              onClick={() => openResolve(row)}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 hover:bg-green-200 dark:hover:bg-green-900/50 disabled:opacity-50 transition-colors whitespace-nowrap"
                            >
                              {t('handling.actions.resolve')}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </>
        )}
      </div>

      {resolveTarget && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setResolveTarget(null); }} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-sm shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6">
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">{t('handling.resolveTitle')}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{resolveTarget.message}</p>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-400 mb-1.5">
                {t('handling.reasonLabel')}
              </label>
              <select
                value={resolveReason}
                onChange={(e) => setResolveReason(e.target.value)}
                className="w-full px-4 py-2.5 mb-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold text-slate-700 dark:text-slate-300"
              >
                {RESOLUTION_REASONS.map((reason) => (
                  <option key={reason} value={reason}>{t(`handling.reasons.${reason}`)}</option>
                ))}
              </select>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-400 mb-1.5">
                {t('handling.noteLabel')}{resolveReason === 'other' ? ' *' : ''}
              </label>
              <textarea
                value={resolveNote}
                onChange={(e) => setResolveNote(e.target.value)}
                placeholder={t('handling.notePlaceholder')}
                maxLength={500}
                rows={3}
                className="w-full px-4 py-2.5 mb-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500/20 outline-none"
              />
              {resolveError && <p className="text-sm text-red-600 dark:text-red-400 mb-2">{resolveError}</p>}
              <div className="flex gap-3 mt-4">
                <button
                  onClick={() => setResolveTarget(null)}
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {t('handling.actions.cancel')}
                </button>
                <button
                  onClick={submitResolve}
                  disabled={busyId === resolveTarget.id}
                  className="flex-1 bg-green-600 text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-green-700 disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
                >
                  {t('handling.actions.confirmResolve')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ProductInsightModal
        sku={insightSku}
        alertContext={insightAlertContext}
        onClose={() => { setInsightSku(null); setInsightAlertContext(null); }}
      />

      <ConfirmModal
        open={isClearConfirmOpen}
        title={t('clearConfirm.title')}
        message={t('clearConfirm.message')}
        confirmLabel={t('clearConfirm.confirmLabel')}
        onCancel={() => setIsClearConfirmOpen(false)}
        onConfirm={handleClearAll}
      />
    </div>
  );
}
