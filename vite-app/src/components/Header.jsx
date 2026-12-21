import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Bell, AlertTriangle, Clock, Settings, LogOut, CheckCircle2, Building2, TrendingUp, TrendingDown, ShieldAlert, ArrowRight, Trash2, Menu } from 'lucide-react';
import { useAuth } from '../AuthContext';
import ProductInsightModal from './ProductInsightModal';
import ConfirmModal from './ConfirmModal';
import { categoryBadgeClasses } from '../utils/categoryColors';

const ALERT_ICONS = {
  anomaly_spike: { Icon: TrendingUp, color: 'text-orange-500' },
  anomaly_drop: { Icon: TrendingDown, color: 'text-red-500' },
  shrinkage: { Icon: ShieldAlert, color: 'text-purple-600' },
};

export default function Header() {
  const { t } = useTranslation('common');
  const { currentUser, onLogout, inventoryData, setCurrentPage, deadStockDays = 90, serverAlerts = [], onMarkAlertRead, onClearAllAlerts, onToggleSidebar, language = 'en', setLanguage } = useAuth();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [insightSku, setInsightSku] = useState(null);
  const [insightAlertContext, setInsightAlertContext] = useState(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setIsNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setIsProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const lowStockItems = useMemo(
    () => (inventoryData || []).filter(item => item.stock < item.threshold),
    [inventoryData]
  );
  const deadStockItems = useMemo(
    () => (inventoryData || []).filter(item => item.daysUnsold > deadStockDays),
    [inventoryData, deadStockDays]
  );
  const alertCount = lowStockItems.length + deadStockItems.length + serverAlerts.length;

  const goTo = (page) => {
    setCurrentPage(page);
    setIsNotifOpen(false);
    setIsProfileOpen(false);
  };

  const openInsight = (sku, alertContext = null) => {
    setInsightSku(sku);
    setInsightAlertContext(alertContext);
    setIsNotifOpen(false);
  };

  return (
    <div className="relative bg-[#ECEEF5]/85 dark:bg-slate-900/85 backdrop-blur border-b border-[#dde0ee] dark:border-slate-800 flex items-center justify-between px-6 py-3.5 shrink-0 z-20 w-full transition-colors duration-300">
      <div className="flex items-center gap-6 flex-1">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-2 -ms-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer shrink-0"
        >
          <Menu size={20} />
        </button>
        <div
          className="flex items-center gap-2 px-2 py-1 rounded-md border border-transparent"
          title={t('header.branchTooltip')}
        >
          <Building2 size={16} className="text-slate-400 dark:text-slate-500" />
          <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{t('header.hqBranch')}</span>
        </div>
      </div>

      <div className="flex items-center gap-4">
        {/* Live System Status - High-stakes demo feature */}
        <div className="hidden 2xl:flex shrink-0 items-center gap-2 border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-1.5 rounded-full shadow-inner me-4 whitespace-nowrap">
          <div className="relative flex h-2 w-2 items-center justify-center shrink-0">
             <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
             <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
          </div>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none mt-px whitespace-nowrap">{t('header.systemStatusOnline')} <span className="text-slate-300 dark:text-slate-600 mx-1">|</span> {t('header.apiLatency')}</span>
        </div>

        {/* Language toggle — reachable from every page, not just Settings */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-full p-0.5 shrink-0" role="group" aria-label={t('header.languageLabel')}>
          <button
            onClick={() => setLanguage?.('en')}
            aria-pressed={language === 'en'}
            className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${language === 'en' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
          >
            EN
          </button>
          <button
            onClick={() => setLanguage?.('he')}
            aria-pressed={language === 'he'}
            className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${language === 'he' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
          >
            עב
          </button>
        </div>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setIsNotifOpen(v => !v)}
            className="relative p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
          >
            <Bell size={20} />
            {alertCount > 0 && (
              <span className="absolute top-1 end-1 min-w-[16px] h-4 px-1 bg-[#e5484d] rounded-full border-2 border-white dark:border-slate-900 text-[9px] font-black text-white flex items-center justify-center">
                {alertCount > 9 ? '9+' : alertCount}
              </span>
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute end-0 mt-2 w-80 max-w-[90vw] bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50 animate-in fade-in zoom-in duration-150">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">{t('header.notificationsTitle')}</h4>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">{t('header.activeCount', { count: alertCount })}</span>
                  {serverAlerts.length > 0 && (
                    <button
                      onClick={() => setIsClearConfirmOpen(true)}
                      title={t('header.clearAlertsTooltip')}
                      className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-700/50">
                {alertCount === 0 && (
                  <div className="p-6 flex flex-col items-center text-center gap-2">
                    <CheckCircle2 className="w-8 h-8 text-green-500" />
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{t('header.allCaughtUp')}</p>
                  </div>
                )}
                {lowStockItems.map(item => (
                  <button
                    key={`low-${item.id}`}
                    onClick={() => openInsight(item.id, { type: 'low_stock', detail: { stock: item.stock, threshold: item.threshold } })}
                    className="w-full text-start px-4 py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('header.lowStockAlert', { name: item.name })}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">{t('header.lowStockDetail', { stock: item.stock, threshold: item.threshold, id: item.id })}</p>
                    </div>
                  </button>
                ))}
                {deadStockItems.map(item => (
                  <button
                    key={`dead-${item.id}`}
                    onClick={() => openInsight(item.id, { type: 'dead_stock', detail: { daysUnsold: item.daysUnsold } })}
                    className="w-full text-start px-4 py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('header.deadStockAlert', { name: item.name })}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">{t('header.deadStockDetail', { days: item.daysUnsold, id: item.id })}</p>
                    </div>
                  </button>
                ))}
                {serverAlerts.map(alert => {
                  const { Icon, color } = ALERT_ICONS[alert.type] || { Icon: AlertTriangle, color: 'text-slate-500' };
                  return (
                    <button
                      key={`server-${alert.id}`}
                      onClick={() => { openInsight(alert.sku_id, alert); onMarkAlertRead?.(alert.id); }}
                      className="w-full text-start px-4 py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors cursor-pointer"
                    >
                      <Icon className={`w-4 h-4 ${color} shrink-0 mt-0.5`} />
                      <div>
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{alert.message}</p>
                        <p className="text-xs text-slate-400 dark:text-slate-500">{alert.sku_id} &middot; {alert.created_at}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {alertCount > 0 && (
                <button
                  onClick={() => goTo('alerts')}
                  className="w-full text-center px-4 py-2.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors cursor-pointer border-t border-slate-100 dark:border-slate-700 flex items-center justify-center gap-1.5"
                >
                  {t('header.viewAllAlerts')} <ArrowRight size={12} className="rtl:-scale-x-100" />
                </button>
              )}
            </div>
          )}
        </div>

        <ProductInsightModal
          sku={insightSku}
          alertContext={insightAlertContext}
          onClose={() => { setInsightSku(null); setInsightAlertContext(null); }}
        />

        <ConfirmModal
          open={isClearConfirmOpen}
          title={t('header.clearAlertsTitle')}
          message={t('header.clearAlertsMessage')}
          confirmLabel={t('header.clearAllLabel')}
          onCancel={() => setIsClearConfirmOpen(false)}
          onConfirm={() => { onClearAllAlerts?.(); setIsClearConfirmOpen(false); }}
        />

        <div className="h-8 w-[1px] bg-slate-200 dark:bg-slate-700 mx-1"></div>

        {/* Profile menu */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setIsProfileOpen(v => !v)}
            className="flex items-center gap-3 cursor-pointer ps-2"
          >
            <div className="hidden sm:flex flex-col items-end rtl:items-start me-1">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-none">{currentUser?.name || t('header.guest')}</span>
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border w-fit mt-1 ${categoryBadgeClasses('slate')}`}>
                {currentUser?.role || ''}
              </span>
            </div>
            <div className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 font-bold overflow-hidden shrink-0">
              <img src={currentUser?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser?.name || 'Guest'}`} alt={t('header.profileAlt')} />
            </div>
            <ChevronDown size={14} className="text-slate-500 dark:text-slate-400" />
          </button>

          {isProfileOpen && (
            <div className="absolute end-0 mt-2 w-56 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50 animate-in fade-in zoom-in duration-150">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">{currentUser?.name || t('header.guest')}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 truncate">{currentUser?.email || ''}</p>
              </div>
              <button
                onClick={() => goTo('settings')}
                className="w-full text-start px-4 py-3 flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" /> {t('header.accountSettings')}
              </button>
              <button
                onClick={() => { setIsProfileOpen(false); onLogout(); }}
                className="w-full text-start px-4 py-3 flex items-center gap-3 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 rtl:-scale-x-100" /> {t('header.logout')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
