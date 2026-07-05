import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ChevronDown, Bell, AlertTriangle, Clock, Settings, LogOut, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../AuthContext';

export default function Header({ pageTitleSearchPlaceholder = 'Search...' }) {
  const { currentUser, onLogout, inventoryData, setCurrentPage } = useAuth();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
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
    () => (inventoryData || []).filter(item => item.daysUnsold > 90),
    [inventoryData]
  );
  const alertCount = lowStockItems.length + deadStockItems.length;

  const goTo = (page) => {
    setCurrentPage(page);
    setIsNotifOpen(false);
    setIsProfileOpen(false);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-6 py-4 shrink-0 shadow-sm z-10 w-full transition-colors duration-300">
      <div className="flex items-center gap-6 flex-1">
        <div className="relative w-72 hidden xl:block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={18} />
          <input
            type="text"
            placeholder={pageTitleSearchPlaceholder}
            className="w-full bg-slate-100 dark:bg-slate-800 border-none rounded-md py-2 pl-10 pr-12 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-colors"
          />
        </div>

        <div className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 px-2 py-1 rounded-md transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">HQ Branch</span>
          <ChevronDown size={16} className="text-slate-500 dark:text-slate-400" />
        </div>
      </div>

      <div className="flex items-center gap-4">
        {/* Live System Status - High-stakes demo feature */}
        <div className="hidden 2xl:flex shrink-0 items-center gap-2 border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-1.5 rounded-full shadow-inner mr-4 whitespace-nowrap">
          <div className="relative flex h-2 w-2 items-center justify-center shrink-0">
             <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
             <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
          </div>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none mt-px whitespace-nowrap">System Status: Online <span className="text-slate-300 dark:text-slate-600 mx-1">|</span> API Latency: 24ms</span>
        </div>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setIsNotifOpen(v => !v)}
            className="relative p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
          >
            <Bell size={20} />
            {alertCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-red-500 rounded-full border-2 border-white dark:border-slate-900 text-[9px] font-black text-white flex items-center justify-center">
                {alertCount > 9 ? '9+' : alertCount}
              </span>
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50 animate-in fade-in zoom-in duration-150">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">Notifications</h4>
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">{alertCount} active</span>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-700/50">
                {alertCount === 0 && (
                  <div className="p-6 flex flex-col items-center text-center gap-2">
                    <CheckCircle2 className="w-8 h-8 text-green-500" />
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">You're all caught up! No active alerts.</p>
                  </div>
                )}
                {lowStockItems.map(item => (
                  <button
                    key={`low-${item.id}`}
                    onClick={() => goTo('products')}
                    className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{item.name} is low on stock</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">{item.stock} left (threshold {item.threshold}) &middot; {item.id}</p>
                    </div>
                  </button>
                ))}
                {deadStockItems.map(item => (
                  <button
                    key={`dead-${item.id}`}
                    onClick={() => goTo('products')}
                    className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{item.name} is at dead-stock risk</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">{item.daysUnsold} days unsold &middot; {item.id}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="h-8 w-[1px] bg-slate-200 dark:bg-slate-700 mx-1"></div>

        {/* Profile menu */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setIsProfileOpen(v => !v)}
            className="flex items-center gap-3 cursor-pointer pl-2"
          >
            <div className="hidden sm:flex flex-col items-end right-align mr-1">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-none">{currentUser?.name || 'Guest'}</span>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mt-1">{currentUser?.role || ''}</span>
            </div>
            <div className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 font-bold overflow-hidden shrink-0">
              <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser?.name || 'Guest'}`} alt="Profile" />
            </div>
            <ChevronDown size={14} className="text-slate-500 dark:text-slate-400" />
          </button>

          {isProfileOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50 animate-in fade-in zoom-in duration-150">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">{currentUser?.name || 'Guest'}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 truncate">{currentUser?.email || ''}</p>
              </div>
              <button
                onClick={() => goTo('settings')}
                className="w-full text-left px-4 py-3 flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" /> Account Settings
              </button>
              <button
                onClick={() => { setIsProfileOpen(false); onLogout(); }}
                className="w-full text-left px-4 py-3 flex items-center gap-3 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
