import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Search, Download, Bell,
  Calendar, Users, Zap,
  Monitor, ShieldCheck, Trash2, AlertTriangle
} from 'lucide-react';
import Header from '../components/Header';
import useModalDismiss from '../hooks/useModalDismiss';

const ActivityLogs = ({ activityLogs, onClearLogs }) => {
  useModalDismiss(() => setIsClearConfirmOpen(false), true);
  const { t } = useTranslation('activityLogs');
  const [searchQuery, setSearchQuery] = useState('');
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [last24hOnly, setLast24hOnly] = useState(false);
  const [userFilter, setUserFilter] = useState('All Users');
  const [actionFilter, setActionFilter] = useState('All Action Types');

  const handleClearLogs = async () => {
    setIsClearing(true);
    try {
      await onClearLogs();
      setIsClearConfirmOpen(false);
    } finally {
      setIsClearing(false);
    }
  };

  const uniqueUsers = useMemo(
    () => [...new Set(activityLogs.map(l => l.user))].sort(),
    [activityLogs]
  );
  const uniqueActions = useMemo(
    () => [...new Set(activityLogs.map(l => l.action))].sort(),
    [activityLogs]
  );

  // "Last 24 Hours" is measured against the most recent log entry's own timestamp, not the
  // real-world clock — log timestamps mix real wall-clock time (manual UI actions) with the
  // store simulator's in-game date (which can be years away), so comparing to Date.now() would
  // silently hide almost everything.
  const latestTimestamp = useMemo(() => {
    if (activityLogs.length === 0) return null;
    return activityLogs.reduce((max, l) => (l.timestamp > max ? l.timestamp : max), activityLogs[0].timestamp);
  }, [activityLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.toLowerCase();
    const cutoff = latestTimestamp ? new Date(latestTimestamp).getTime() - 24 * 60 * 60 * 1000 : null;
    return activityLogs.filter(log => {
      const matchesSearch = !searchQuery
        || log.item.toLowerCase().includes(q)
        || log.sku.toLowerCase().includes(q)
        || log.action.toLowerCase().includes(q);
      const matchesUser = userFilter === 'All Users' || log.user === userFilter;
      const matchesAction = actionFilter === 'All Action Types' || log.action === actionFilter;
      const matchesTime = !last24hOnly || (cutoff !== null && new Date(log.timestamp).getTime() >= cutoff);
      return matchesSearch && matchesUser && matchesAction && matchesTime;
    });
  }, [activityLogs, searchQuery, userFilter, actionFilter, last24hOnly, latestTimestamp]);

  const handleExportCsv = () => {
    const headers = ['Timestamp', 'User', 'Emp ID', 'Action', 'Item', 'SKU', 'Change', 'Device ID'];
    const rows = filteredLogs.map(log => [
      `"${log.timestamp}"`, `"${log.user}"`, `"${log.empId}"`, `"${log.action}"`,
      `"${log.item}"`, `"${log.sku}"`, `"${log.change}"`, `"${log.deviceId}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SmartStock_Activity_Logs.csv';
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900 transition-colors duration-300">
      <Header />
      <div className="flex-1 overflow-auto p-8 font-sans pb-20 animate-in fade-in slide-in-from-bottom-2 duration-300">

        {/* Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight">{t('header.title')}</h1>
              <span className="bg-green-100 text-green-600 text-[10px] font-black px-3 py-1 rounded-full flex items-center gap-1 uppercase tracking-wider">
                <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
                {t('header.liveUpdates')}
              </span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              {t('header.subtitle')}
            </p>
          </div>
          <div className="flex items-center gap-4 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                placeholder={t('actions.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 ps-10 pe-4 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500/20 outline-none transition-colors"
              />
            </div>
            <button
              onClick={handleExportCsv}
              className="bg-[#f97316] text-white px-6 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-orange-100 dark:shadow-none hover:bg-[#ea580c] transition-all whitespace-nowrap cursor-pointer"
            >
              <Download className="w-5 h-5" /> <span className="hidden sm:inline">{t('actions.export')}</span>
            </button>
            <button
              onClick={() => setIsClearConfirmOpen(true)}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-900/20 hover:border-red-200 dark:hover:border-red-800 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 px-6 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-sm transition-all whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-5 h-5" /> <span className="hidden sm:inline">{t('actions.clearLogs')}</span>
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 mb-8 flex flex-wrap gap-4 transition-colors duration-300">
          <button
            onClick={() => setLast24hOnly(v => !v)}
            className={`flex items-center gap-2 px-4 py-2 border rounded-lg text-sm font-bold transition-colors ${last24hOnly
              ? 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800/40 text-orange-700 dark:text-orange-300'
              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
          >
            <Calendar className="w-4 h-4" /> {t('filters.last24Hours')}
          </button>
          <div className="relative">
            <Users className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 w-4 h-4 pointer-events-none" />
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="ps-9 pe-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors appearance-none focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
            >
              <option value="All Users">{t('filters.allUsers')}</option>
              {uniqueUsers.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
          <div className="relative">
            <Zap className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 w-4 h-4 pointer-events-none" />
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="ps-9 pe-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors appearance-none focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
            >
              <option value="All Action Types">{t('filters.allActionTypes')}</option>
              {uniqueActions.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        </div>

        {/* Logs Table */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden transition-colors duration-300">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start min-w-[1000px]">
              <thead className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700">
                <tr>
                  {[
                    t('table.timestamp'),
                    t('table.user'),
                    t('table.action'),
                    t('table.itemSku'),
                    t('table.change'),
                    t('table.deviceId'),
                  ].map((head) => (
                    <th key={head} className="px-8 py-5 text-[11px] font-black text-slate-400 uppercase tracking-[0.15em]">{head}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                {filteredLogs.length > 0 ? filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors group">
                    <td className="px-8 py-6 text-sm font-medium text-slate-500 dark:text-slate-400">{log.timestamp}</td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-600 dark:text-slate-300 shadow-inner group-hover:scale-110 transition-transform">
                          {log.user.charAt(0)}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-none mb-1">{log.user}</p>
                          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">{log.empId}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${log.actionColor}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-8 py-6">
                      <div>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-none mb-1">{log.item}</p>
                        <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500 uppercase">{log.sku}</p>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className={`px-3 py-1.5 rounded-lg text-sm font-black min-w-[40px] inline-block text-center ${log.changeColor}`}>
                        {log.change}
                      </span>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500">
                        <Monitor className="w-4 h-4" />
                        <span className="text-xs font-bold font-mono tracking-tighter">{log.deviceId}</span>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="6" className="px-8 py-16 text-center">
                      <div className="flex flex-col items-center justify-center">
                        <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800/50 rounded-2xl flex items-center justify-center text-slate-400 dark:text-slate-500 mb-4 shadow-inner border border-slate-100 dark:border-slate-700">
                          <Search className="w-8 h-8" />
                        </div>
                        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-1">{t('empty.title')}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 max-w-sm">{t('empty.message', { query: searchQuery })}</p>
                        <button
                          onClick={() => setSearchQuery('')}
                          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-6 py-2.5 rounded-xl transition-colors shadow-sm"
                        >
                          {t('empty.clearSearch')}
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Clear Logs Confirmation Modal */}
      {isClearConfirmOpen && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setIsClearConfirmOpen(false); }} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-sm shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-600 dark:text-red-400 mx-auto mb-4">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">{t('clearLogsModal.title')}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                {t('clearLogsModal.message')}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setIsClearConfirmOpen(false)}
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {t('clearLogsModal.cancel')}
                </button>
                <button
                  onClick={handleClearLogs}
                  disabled={isClearing}
                  className="flex-1 bg-red-600 text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-red-700 disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
                >
                  {isClearing ? t('clearLogsModal.clearing') : t('clearLogsModal.confirm')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActivityLogs;