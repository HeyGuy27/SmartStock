import React, { useState, useMemo } from 'react';
import {
  Search, Download, Bell,
  Calendar, Users, Zap,
  Monitor, ShieldCheck
} from 'lucide-react';
import Header from '../components/Header';

const ActivityLogs = ({ activityLogs }) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredLogs = useMemo(() => {
    if (!searchQuery) return activityLogs;
    const q = searchQuery.toLowerCase();
    return activityLogs.filter(log => 
      log.item.toLowerCase().includes(q) || 
      log.sku.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q)
    );
  }, [activityLogs, searchQuery]);

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#F3F4F6] dark:bg-slate-900 transition-colors duration-300">
      <Header />
      <div className="flex-1 overflow-auto p-8 font-sans pb-20 animate-in fade-in slide-in-from-bottom-2 duration-300">

        {/* Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight">Activity Logs</h1>
              <span className="bg-green-100 text-green-600 text-[10px] font-black px-3 py-1 rounded-full flex items-center gap-1 uppercase tracking-wider">
                <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
                Live Updates
              </span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              Tracking all inventory movements and system changes for security and transparency.
            </p>
          </div>
          <div className="flex items-center gap-4 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                placeholder="Search logs by keyword or SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 pl-10 pr-4 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500/20 outline-none transition-colors"
              />
            </div>
            <button className="bg-[#f97316] text-white px-6 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-orange-100 dark:shadow-none hover:bg-[#ea580c] transition-all whitespace-nowrap">
              <Download className="w-5 h-5" /> <span className="hidden sm:inline">Export</span>
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 mb-8 flex flex-wrap gap-4 transition-colors duration-300">
          <button className="flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
            <Calendar className="w-4 h-4" /> Last 24 Hours
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
            <Users className="w-4 h-4" /> All Users
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
            <Zap className="w-4 h-4" /> All Action Types
          </button>
        </div>

        {/* Logs Table */}
        <div className="bg-white dark:bg-slate-800 rounded-[32px] shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden transition-colors duration-300">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left min-w-[1000px]">
              <thead className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700">
                <tr>
                  {['Timestamp', 'User', 'Action', 'Item (SKU)', 'Change', 'Device ID'].map((head) => (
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
                        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-1">No activity logs found</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 max-w-sm">We couldn't find any logs matching "{searchQuery}" or the active filters.</p>
                        <button 
                          onClick={() => setSearchQuery('')}
                          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-6 py-2.5 rounded-xl transition-colors shadow-sm"
                        >
                          Clear Search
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
    </div>
  );
};

export default ActivityLogs;