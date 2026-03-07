import React from 'react';
import { Search, ChevronDown, Bell } from 'lucide-react';

export default function Header({ pageTitleSearchPlaceholder = 'Search...' }) {
  return (
    <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-6 py-4 shrink-0 shadow-sm z-10 w-full transition-colors duration-300">
      <div className="flex items-center gap-6 flex-1">
        <div className="relative w-96 hidden lg:block">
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
        <div className="hidden md:flex items-center gap-2 border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-1.5 rounded-full shadow-inner mr-4">
          <div className="relative flex h-2 w-2 items-center justify-center">
             <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
             <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
          </div>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none mt-px">System Status: Online <span className="text-slate-300 dark:text-slate-600 mx-1">|</span> API Latency: 24ms</span>
        </div>

        <button className="relative p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
          <Bell size={20} />
          <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
        </button>
        
        <div className="h-8 w-[1px] bg-slate-200 dark:bg-slate-700 mx-1"></div>
        
        <div className="flex items-center gap-3 cursor-pointer pl-2">
          <div className="hidden sm:flex flex-col items-end right-align mr-1">
            <span className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-none">Guy Grinberg</span>
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mt-1">Inventory Manager</span>
          </div>
          <div className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 font-bold overflow-hidden shrink-0">
            <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Guy" alt="Profile" />
          </div>
          <ChevronDown size={14} className="text-slate-500 dark:text-slate-400" />
        </div>
      </div>
    </div>
  );
}
