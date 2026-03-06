import React, { useState } from 'react';
import {
  Search,
  Bell,
  User,
  LayoutDashboard,
  Box,
  Tags,
  FileText,
  Settings,
  ChevronDown,
  TicketPercent,
  Download,
  Filter,
  History,
  Shield,
  Calendar,
  MonitorSmartphone,
  X,
  ArrowRight
} from 'lucide-react';

export default function AuditLogs({ setCurrentPage }) {
  const [selectedLog, setSelectedLog] = useState(null);

  // Dummy Initial Data mapped to StockMovement
  const auditData = [
    {
      id: 'LOG-8901',
      timestamp: '2023-10-24 14:32:05',
      user: { name: 'Sarah Chen', id: 'EMP-042', role: 'Warehouse Mgr' },
      action: 'Inventory Update',
      type: 'manual_adjustment',
      item: { name: 'Bluetooth Speaker', sku: 'SKU-104' },
      change: '+50',
      deviceId: 'DEV-WIN-992',
      details: {
        before: 45,
        after: 95,
        notes: 'Received new shipment from supplier. Verified against PO# 99210.'
      }
    },
    {
      id: 'LOG-8902',
      timestamp: '2023-10-24 13:15:22',
      user: { name: 'System API', id: 'SYS-001', role: 'Automated' },
      action: 'New Sale',
      type: 'stock_out',
      item: { name: 'Fitness Band', sku: 'SKU-209' },
      change: '-2',
      deviceId: 'API-SHOPIFY',
      details: {
        before: 10,
        after: 8,
        notes: 'Automated sync from Shopify Order #44921.'
      }
    },
    {
      id: 'LOG-8903',
      timestamp: '2023-10-24 10:05:11',
      user: { name: 'Mike Ross', id: 'EMP-015', role: 'Store Clerk' },
      action: 'New Sale',
      type: 'stock_out',
      item: { name: 'Classic Sunglasses', sku: 'SKU-099' },
      change: '-1',
      deviceId: 'POS-TERM-03',
      details: {
        before: 121,
        after: 120,
        notes: 'In-store purchase.'
      }
    },
    {
      id: 'LOG-8904',
      timestamp: '2023-10-23 16:45:00',
      user: { name: 'Jessica Pearson', id: 'EMP-001', role: 'Owner' },
      action: 'Promotion Created',
      type: 'promotion',
      item: { name: 'Leather Wallet', sku: 'SKU-112' },
      change: '0',
      deviceId: 'DEV-MAC-105',
      details: {
        before: 12,
        after: 12,
        notes: 'Created "Clearance Sale" promotion. Discount set to 20%.'
      }
    },
    {
      id: 'LOG-8905',
      timestamp: '2023-10-23 09:30:15',
      user: { name: 'Sarah Chen', id: 'EMP-042', role: 'Warehouse Mgr' },
      action: 'Threshold Changed',
      type: 'system_change',
      item: { name: 'Water Bottle', sku: 'SKU-311' },
      change: '0',
      deviceId: 'DEV-WIN-992',
      details: {
        before: 'Min: 10',
        after: 'Min: 20',
        notes: 'Increased minimum threshold for upcoming summer season.'
      }
    },
  ];

  const getChangeStyle = (change, type) => {
    if (change.startsWith('+')) return 'text-green-600 bg-green-50 border-green-200';
    if (change.startsWith('-')) return 'text-red-600 bg-red-50 border-red-200';
    if (type === 'promotion' || type === 'system_change') return 'text-blue-600 bg-blue-50 border-blue-200';
    return 'text-slate-600 bg-slate-50 border-slate-200';
  };

  const getActionBadge = (action) => {
    switch (action) {
      case 'Inventory Update': return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-purple-100 text-purple-700">{action}</span>;
      case 'New Sale': return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-green-100 text-green-700">{action}</span>;
      case 'Promotion Created': return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-orange-100 text-orange-700">{action}</span>;
      case 'Threshold Changed': return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-700">{action}</span>;
      default: return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700">{action}</span>;
    }
  };

  return (
    <div className="flex bg-[#F3F4F6] min-h-screen text-slate-800 font-sans relative overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col justify-between hidden md:flex shrink-0 shadow-sm z-20 relative">
        <div>
          <div className="h-16 flex items-center px-6 border-b border-slate-200 mb-4">
            <h1 className="text-2xl font-bold flex items-center gap-2 text-slate-900 tracking-tight cursor-pointer" onClick={() => setCurrentPage?.('dashboard')}>
              <Box className="text-[#f97316]" /> SmartStock
            </h1>
          </div>

          <nav className="flex flex-col gap-1 px-4">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-4 px-2">Main</div>
            <button onClick={() => setCurrentPage?.('dashboard')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <LayoutDashboard size={20} /> Dashboard
            </button>
            <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <User size={20} /> Admin
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Inventory</div>
            <button onClick={() => setCurrentPage?.('inventory')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <Box size={20} /> Products
            </button>
            <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <Tags size={20} /> Categories
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Marketing</div>
            <button onClick={() => setCurrentPage?.('promotions')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <TicketPercent size={20} /> Promotions
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Reports</div>
            <button onClick={() => setCurrentPage?.('auditlogs')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 bg-slate-100 text-[#1e3a8a] rounded-lg font-medium transition-colors cursor-pointer">
              <History size={20} /> Activity Logs
            </button>
            <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
              <FileText size={20} /> Sales Report
            </button>
          </nav>
        </div>

        <div className="p-4">
          <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer">
            <Settings size={20} /> Settings
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Header */}
        <header className="bg-white h-16 border-b border-slate-200 flex items-center justify-between px-6 shrink-0 shadow-sm z-10 relative">
          <div className="flex items-center gap-6 flex-1">
            <div className="relative w-96 hidden lg:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                placeholder="Search logs by keyword or SKU..."
                className="w-full bg-slate-100 border-none rounded-md py-2 pl-10 pr-12 text-sm focus:ring-2 focus:ring-[#1e3a8a]/20 outline-none"
              />
            </div>

            <div className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 px-2 py-1 rounded-md transition-colors border border-transparent hover:border-slate-200">
              <span className="text-sm font-medium text-slate-700">HQ Branch</span>
              <ChevronDown size={16} className="text-slate-500" />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button className="relative p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors">
              <Bell size={20} />
            </button>
            <div className="h-8 w-[1px] bg-slate-200 mx-1"></div>
            <div className="flex items-center gap-3 cursor-pointer pl-2">
              <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 font-bold overflow-hidden">
                <img src="https://i.pravatar.cc/150?u=a042581f4e29026024d" alt="Profile" />
              </div>
              <ChevronDown size={14} className="text-slate-500" />
            </div>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-auto p-6 space-y-6">

          {/* Page Identity & Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#1e3a8a] flex items-center gap-3 mb-1.5">
                Activity Logs 
                <span className="bg-green-100 border border-green-200 text-green-700 text-xs px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span> Live Updates
                </span>
              </h1>
              <p className="text-slate-500 text-sm flex items-center gap-1.5">
                <Shield size={14} className="text-slate-400" />
                Tracking all inventory movements and system changes for security and transparency.
              </p>
            </div>
            
            <button className="bg-[#f97316] hover:bg-[#ea580c] text-white px-4 py-2.5 rounded-lg text-sm font-bold transition-colors shadow-sm inline-flex items-center gap-2 whitespace-nowrap">
              <Download size={16} /> Download Audit Report
            </button>
          </div>

          {/* Search & Filtration (Audit Criteria) */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4 items-center">
            
            <div className="flex items-center gap-3 w-full overflow-x-auto pb-1 md:pb-0">
              <div className="flex items-center gap-2 text-sm text-slate-500 font-medium whitespace-nowrap">
                <Filter size={16} /> Filters:
              </div>
              
              <div className="relative min-w-[200px]">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <select className="w-full appearance-none bg-slate-50 border border-slate-200 text-slate-600 text-sm rounded-lg py-2 pl-9 pr-8 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 font-medium">
                  <option>Last 24 Hours</option>
                  <option>Last 7 Days</option>
                  <option>This Month</option>
                  <option>Custom Date Range...</option>
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>

              <div className="relative min-w-[180px]">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <select className="w-full appearance-none bg-slate-50 border border-slate-200 text-slate-600 text-sm rounded-lg py-2 pl-9 pr-8 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 font-medium">
                  <option>All Users</option>
                  <option>Sarah Chen (EMP-042)</option>
                  <option>Mike Ross (EMP-015)</option>
                  <option>System API (SYS-001)</option>
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>

              <div className="relative min-w-[180px]">
                <History className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <select className="w-full appearance-none bg-slate-50 border border-slate-200 text-slate-600 text-sm rounded-lg py-2 pl-9 pr-8 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 font-medium">
                  <option>All Action Types</option>
                  <option>Stock In</option>
                  <option>Stock Out (Sale)</option>
                  <option>Manual Adjustment</option>
                  <option>Promotion Created</option>
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* The Movement Table */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden relative z-0">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse min-w-[1000px]">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold text-[11px] uppercase tracking-wider">
                    <th className="py-3.5 px-6">Timestamp</th>
                    <th className="py-3.5 px-6">User</th>
                    <th className="py-3.5 px-6">Action</th>
                    <th className="py-3.5 px-6">Item (SKU)</th>
                    <th className="py-3.5 px-6 text-center">Change</th>
                    <th className="py-3.5 px-6">Device ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditData.map((log) => (
                    <tr 
                      key={log.id} 
                      onClick={() => setSelectedLog(log)}
                      className={`hover:bg-blue-50/50 cursor-pointer transition-colors group ${selectedLog?.id === log.id ? 'bg-blue-50/50 relative' : ''}`}
                    >
                      {/* Selection Indicator Line */}
                      {selectedLog?.id === log.id && (
                        <td className="absolute left-0 top-0 bottom-0 w-1 bg-[#1e3a8a] z-10 p-0 m-0"></td>
                      )}
                      
                      <td className="py-4 px-6 text-sm">
                        <span className="font-semibold text-slate-700 block">{log.timestamp.split(' ')[0]}</span>
                        <span className="text-slate-500">{log.timestamp.split(' ')[1]}</span>
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${log.user.id.startsWith('SYS') ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600'}`}>
                            {log.user.name.charAt(0)}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 text-sm leading-tight">{log.user.name}</p>
                            <p className="text-[11px] text-slate-500 font-mono mt-0.5">{log.user.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6">
                        {getActionBadge(log.action)}
                      </td>
                      <td className="py-4 px-6">
                        <p className="font-semibold text-slate-800 text-sm leading-tight">{log.item.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono mt-0.5">{log.item.sku}</p>
                      </td>
                      <td className="py-4 px-6 text-center">
                        <span className={`inline-block px-2.5 py-1 rounded border font-bold text-sm min-w-[48px] ${getChangeStyle(log.change, log.type)}`}>
                          {log.change}
                        </span>
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-2 text-slate-500">
                          <MonitorSmartphone size={14} />
                          <span className="font-mono text-xs">{log.deviceId}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      {/* Detail View (Side Panel) */}
      {/* Backdrop */}
      {selectedLog && (
        <div className="fixed inset-0 bg-slate-900/20 backdrop-blur-[1px] z-40 transition-opacity" onClick={() => setSelectedLog(null)}></div>
      )}
      
      {/* Slide-out Panel */}
      <div className={`fixed top-0 right-0 h-full w-[400px] bg-white shadow-2xl z-50 transform transition-transform duration-300 ease-in-out border-l border-slate-200 flex flex-col ${selectedLog ? 'translate-x-0' : 'translate-x-full'}`}>
        
        {selectedLog && (
          <>
            <div className="flex items-center justify-between p-6 border-b border-slate-100 bg-slate-50/50">
              <div>
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <History size={18} className="text-[#1e3a8a]" /> Log Details
                </h3>
                <p className="text-xs text-slate-500 font-mono mt-1">{selectedLog.id}</p>
              </div>
              <button 
                onClick={() => setSelectedLog(null)}
                className="p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 rounded-lg transition-colors bg-white shadow-sm border border-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              
              {/* Event Overview */}
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">Event Overview</h4>
                <div className="space-y-4">
                  <div>
                    <span className="block text-xs text-slate-500 mb-1">Timestamp</span>
                    <span className="font-medium text-slate-800">{selectedLog.timestamp}</span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-500 mb-1">Action</span>
                    {getActionBadge(selectedLog.action)}
                  </div>
                  <div>
                    <span className="block text-xs text-slate-500 mb-1">Affected Item</span>
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 mt-1">
                      <span className="block font-bold text-slate-800">{selectedLog.item.name}</span>
                      <span className="block font-mono text-xs text-slate-500">{selectedLog.item.sku}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* State Change */}
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">State Change</h4>
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-500">Before</span>
                    <span className="text-xs font-semibold text-[#1e3a8a]">Net Change</span>
                    <span className="text-xs font-semibold text-slate-500">After</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-bold text-slate-700">{selectedLog.details.before}</span>
                    <div className="flex items-center gap-2">
                      <ArrowRight size={16} className="text-slate-400" />
                      <span className={`px-2 py-0.5 rounded border font-bold text-sm ${getChangeStyle(selectedLog.change, selectedLog.type)}`}>
                        {selectedLog.change}
                      </span>
                      <ArrowRight size={16} className="text-slate-400" />
                    </div>
                    <span className="text-xl font-bold text-slate-900">{selectedLog.details.after}</span>
                  </div>
                </div>
              </div>

              {/* User & Device Details */}
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">Security Data</h4>
                <div className="space-y-4">
                  <div>
                    <span className="block text-xs text-slate-500 mb-1">Performed By</span>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center font-bold text-xs text-slate-600">
                        {selectedLog.user.name.charAt(0)}
                      </div>
                      <div>
                        <p className="font-bold text-slate-800 text-sm">{selectedLog.user.name}</p>
                        <p className="text-xs text-slate-500">{selectedLog.user.role} &bull; <span className="font-mono">{selectedLog.user.id}</span></p>
                      </div>
                    </div>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-500 mb-1">Source Device</span>
                    <div className="flex items-center gap-2 text-slate-700 font-mono text-sm">
                      <MonitorSmartphone size={16} className="text-slate-400" /> {selectedLog.deviceId}
                    </div>
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 border-b border-slate-100 pb-2">System Notes</h4>
                <div className="bg-orange-50/50 p-4 rounded-lg border border-orange-100 text-sm text-slate-700 leading-relaxed italic">
                  "{selectedLog.details.notes}"
                </div>
              </div>

            </div>
          </>
        )}
      </div>

    </div>
  );
}
