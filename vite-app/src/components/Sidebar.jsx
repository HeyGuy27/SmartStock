import React from 'react';
import { LayoutDashboard, User, Package, Tag, Percent, History, FileText, Settings, LogOut, Bell, ClipboardList, Bot } from 'lucide-react';

const Sidebar = ({ currentPage, setCurrentPage, currentUser, onLogout }) => {
  const menu = [
    { group: 'MAIN', items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }, { id: 'atlas', label: 'Atlas', icon: Bot }, { id: 'admin', label: 'Admin', icon: User }] },
    { group: 'INVENTORY', items: [{ id: 'products', label: 'Products', icon: Package }, { id: 'categories', label: 'Categories', icon: Tag }, { id: 'counting', label: 'Stock Counts', icon: ClipboardList }] },
    { group: 'MARKETING', items: [{ id: 'promotions', label: 'Promotions', icon: Percent }] },
    { group: 'REPORTS', items: [{ id: 'alerts', label: 'Alerts', icon: Bell }, { id: 'logs', label: 'Activity Logs', icon: History }, { id: 'reports', label: 'Sales Report', icon: FileText }, { id: 'settings', label: 'Settings', icon: Settings }] },
  ];

  return (
    <div className="w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full flex flex-col p-6 transition-colors duration-300">
      <button
        onClick={() => setCurrentPage('dashboard')}
        className="flex items-center gap-2 mb-10 text-left hover:opacity-80 transition-opacity cursor-pointer"
      >
        <div className="bg-orange-500 p-1.5 rounded-lg"><Package className="text-white w-5 h-5" /></div>
        <span className="text-xl font-bold text-slate-800 dark:text-white">SmartStock</span>
      </button>
      <div className="flex-1 space-y-8 overflow-y-auto">
        {menu.map(g => (
          <div key={g.group}>
            <p className="text-[10px] font-bold text-slate-400 tracking-widest mb-4 uppercase">{g.group}</p>
            <div className="space-y-2">
              {g.items.map(item => (
                <button
                  key={item.id}
                  onClick={() => setCurrentPage(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all cursor-pointer ${currentPage === item.id ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                >
                  <item.icon className="w-5 h-5" /> <span className="text-sm font-medium">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      
      {/* Persistent User Profile */}
      <div className="mt-auto pt-6 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0">
          <img src={currentUser?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser?.name || 'Guest'}`} alt="Profile" className="w-full h-full object-cover" />
        </div>
        <div className="flex flex-col overflow-hidden flex-1">
          <span className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">{currentUser?.name || 'Guest'}</span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate capitalize">{currentUser?.role || ''}</span>
        </div>
        <button
          onClick={onLogout}
          title="Log out"
          className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default Sidebar;