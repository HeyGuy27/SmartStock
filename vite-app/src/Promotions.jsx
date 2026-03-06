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
  Sparkles,
  TicketPercent,
  TrendingDown,
  ShoppingCart,
  X,
  History,
} from 'lucide-react';
import { BarChart, Bar, ResponsiveContainer, Tooltip } from 'recharts';

export default function Promotions({ setCurrentPage }) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const aiRecommendations = [
    { id: 1, product: 'Classic Sunglasses', daysUnsold: 120, suggestDiscount: '20%', clearUnits: 50 },
    { id: 2, product: 'Leather Wallet', daysUnsold: 95, suggestDiscount: '15%', clearUnits: 30 },
    { id: 3, product: 'Desk Organizer', daysUnsold: 110, suggestDiscount: '25%', clearUnits: 15 },
  ];

  const promotionsData = [
    {
      id: 'PRM-001', name: 'Winter Clearance', category: 'All Apparel',
      discount: '15%', start: 'Oct 01, 2023', end: 'Nov 01, 2023',
      syncStatus: 'Synced', uses: 120, performance: [{ value: 45 }, { value: 60 }, { value: 80 }, { value: 120 }]
    },
    {
      id: 'PRM-002', name: 'Dead Stock Sale', category: 'Accessories',
      discount: '25%', start: 'Oct 15, 2023', end: 'Nov 15, 2023',
      syncStatus: 'Synced', uses: 50, performance: [{ value: 20 }, { value: 30 }, { value: 35 }, { value: 50 }]
    },
    {
      id: 'PRM-003', name: 'Weekend Flash', category: 'Electronics',
      discount: '$20 off', start: 'Oct 20, 2023', end: 'Oct 22, 2023',
      syncStatus: 'Pending', uses: 0, performance: [{ value: 0 }, { value: 0 }, { value: 0 }, { value: 0 }]
    },
  ];

  return (
    <div className="flex bg-[#F3F4F6] min-h-screen text-slate-800 font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col justify-between hidden md:flex shrink-0 shadow-sm z-20 relative">
        <div>
          <div className="h-16 flex items-center px-6 border-b border-slate-200 mb-4">
            <h1 className="text-2xl font-bold flex items-center gap-2 text-slate-900 tracking-tight cursor-pointer" onClick={() => setCurrentPage('dashboard')}>
              <Box className="text-[#f97316]" /> SmartStock
            </h1>
          </div>

          <nav className="flex flex-col gap-1 px-4">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-4 px-2">Main</div>
            <button onClick={() => setCurrentPage('dashboard')} className="w-full flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer text-left">
              <LayoutDashboard size={20} /> Dashboard
            </button>
            <button className="w-full flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer text-left">
              <User size={20} /> Admin
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Inventory</div>
            <button onClick={() => setCurrentPage?.('inventory')} className="w-full flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer text-left">
              <Box size={20} /> Products
            </button>
            <button className="w-full flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer text-left">
              <Tags size={20} /> Categories
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Marketing</div>
            <button onClick={() => setCurrentPage('promotions')} className="w-full flex items-center gap-3 px-3 py-2.5 bg-slate-100 text-[#1e3a8a] rounded-lg font-medium transition-colors cursor-pointer text-left">
              <TicketPercent size={20} /> Promotions
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Reports</div>
            <button onClick={() => setCurrentPage?.('auditlogs')} className="w-full flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer text-left">
              <History size={20} /> Activity Logs
            </button>
            <button className="w-full flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer text-left">
              <FileText size={20} /> Sales Report
            </button>
          </nav>
        </div>

        <div className="p-4">
          <button className="w-full flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors cursor-pointer text-left">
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
                placeholder="Search..."
                className="w-full bg-slate-100 border-none rounded-md py-2 pl-10 pr-12 text-sm focus:ring-2 focus:ring-[#1e3a8a]/20 outline-none"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <kbd className="hidden sm:inline-block border border-slate-300 rounded px-1.5 text-[10px] font-sans font-medium text-slate-500 bg-white">⌘</kbd>
                <kbd className="hidden sm:inline-block border border-slate-300 rounded px-1.5 text-[10px] font-sans font-medium text-slate-500 bg-white">K</kbd>
              </div>
            </div>

            <div className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 px-2 py-1 rounded-md transition-colors border border-transparent hover:border-slate-200">
              <span className="text-sm font-medium text-slate-700">HQ Branch</span>
              <ChevronDown size={16} className="text-slate-500" />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-[#f97316] hover:bg-[#ea580c] text-white px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-sm inline-flex items-center gap-2"
            >
              <TicketPercent size={18} /> Create Promotion
            </button>

            <div className="h-8 w-[1px] bg-slate-200 mx-2"></div>

            <button className="relative p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors">
              <Bell size={20} />
            </button>

            <div className="flex items-center gap-3 cursor-pointer pl-2">
              <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 font-bold overflow-hidden">
                <img src="https://i.pravatar.cc/150?u=a042581f4e29026024d" alt="Profile" />
              </div>
              <ChevronDown size={14} className="text-slate-500" />
            </div>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-auto p-6 space-y-8">

          {/* Page Title */}
          <div>
            <h1 className="text-2xl font-bold text-[#1e3a8a]">Promotions Management</h1>
            <p className="text-slate-500 mt-1">Manage discounts and automated campaigns.</p>
          </div>

          {/* Summary Metrics (Top Row) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-[20px] p-6 shadow-sm border border-slate-100 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center text-[#1e3a8a]">
                <TicketPercent size={24} />
              </div>
              <div>
                <p className="text-slate-500 text-sm font-medium">Active Promotions</p>
                <h3 className="text-2xl font-bold text-slate-800">12</h3>
              </div>
            </div>

            <div className="bg-white rounded-[20px] p-6 shadow-sm border border-slate-100 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-green-50 flex items-center justify-center text-green-600">
                <ShoppingCart size={24} />
              </div>
              <div>
                <p className="text-slate-500 text-sm font-medium">Promotion Revenue</p>
                <h3 className="text-2xl font-bold text-slate-800">$4,250</h3>
              </div>
            </div>

            <div className="bg-white rounded-[20px] p-6 shadow-sm border border-slate-100 flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-red-500">
                <TrendingDown size={24} />
              </div>
              <div>
                <p className="text-slate-500 text-sm font-medium">Dead Stock Risk</p>
                <h3 className="text-2xl font-bold text-slate-800">$1,840</h3>
              </div>
            </div>
          </div>

          {/* AI Recommendations Section */}
          <div className="bg-[#1e3a8a]/5 border border-[#1e3a8a]/10 rounded-xl p-6 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-[#f97316]"></div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-lg bg-white shadow-sm flex items-center justify-center text-[#f97316]">
                <Sparkles size={20} className="fill-[#f97316]/20" />
              </div>
              <h2 className="text-lg font-bold text-[#1e3a8a]">AI-Suggested Campaigns</h2>
            </div>

            <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
              {aiRecommendations.map((rec) => (
                <div key={rec.id} className="min-w-[320px] max-w-[350px] bg-white rounded-xl p-5 shadow-sm border border-slate-200 shrink-0 snap-start flex flex-col justify-between">
                  <div>
                    <span className="inline-block px-2.5 py-1 bg-red-50 text-red-600 text-xs font-bold rounded-md mb-3 border border-red-100">
                      Unsold for {rec.daysUnsold}s
                    </span>
                    <p className="text-slate-700 text-sm leading-relaxed font-medium">
                      We detected that <span className="font-bold text-slate-900">{rec.product}</span> hasn't sold for {rec.daysUnsold} days. Suggesting a <span className="font-bold text-[#f97316]">{rec.suggestDiscount} discount</span> to clear {rec.clearUnits} units.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 mt-5">
                    <button className="flex-1 bg-[#f97316] hover:bg-[#ea580c] text-white px-3 py-2 rounded-lg text-sm font-semibold transition-colors shadow-sm">
                      Approve & Sync
                    </button>
                    <button className="flex-1 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 px-3 py-2 rounded-lg text-sm font-semibold transition-colors">
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Promotions Table */}
          <div className="bg-white rounded-xl p-0 shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <h2 className="text-lg font-bold text-slate-800">Active Campaigns</h2>
              <div className="flex gap-2">
                <select className="bg-white border border-slate-200 text-slate-600 text-sm rounded-lg py-1.5 px-3 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20">
                  <option>All Systems</option>
                  <option>Shopify</option>
                  <option>POS</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-semibold text-xs uppercase tracking-wider">
                    <th className="py-4 px-6">Campaign Name</th>
                    <th className="py-4 px-6">Product/Category</th>
                    <th className="py-4 px-6">Discount</th>
                    <th className="py-4 px-6">Duration</th>
                    <th className="py-4 px-6">Sync Status</th>
                    <th className="py-4 px-6">Performance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {promotionsData.map((prm) => (
                    <tr key={prm.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-4 px-6">
                        <p className="font-semibold text-slate-800">{prm.name}</p>
                        <p className="text-xs text-slate-400 font-mono mt-0.5">{prm.id}</p>
                      </td>
                      <td className="py-4 px-6 font-medium text-slate-600">{prm.category}</td>
                      <td className="py-4 px-6">
                        <span className="bg-orange-50 text-[#ea580c] px-2.5 py-1 rounded-md text-sm font-bold border border-orange-100">
                          {prm.discount}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-sm text-slate-500">
                        {prm.start} - <br />{prm.end}
                      </td>
                      <td className="py-4 px-6">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${prm.syncStatus === 'Synced' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                          {prm.syncStatus === 'Synced' && <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>}
                          {prm.syncStatus === 'Pending' && <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>}
                          {prm.syncStatus}
                        </span>
                      </td>
                      <td className="py-4 px-6 w-48">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold text-slate-600">{prm.uses} uses</span>
                        </div>
                        <div className="h-8 w-full bg-slate-50 rounded-md overflow-hidden p-1 border border-slate-100">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={prm.performance}>
                              <Tooltip contentStyle={{ display: 'none' }} cursor={{ fill: 'transparent' }} />
                              <Bar dataKey="value" fill={prm.uses > 0 ? '#1e3a8a' : '#cbd5e1'} radius={[2, 2, 2, 2]} />
                            </BarChart>
                          </ResponsiveContainer>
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

      {/* Create Promotion Modal overlay */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">Create Promotion</h3>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Select Product / Category</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input 
                    type="text" 
                    placeholder="Search by SKU or Name..." 
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2.5 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Discount Type</label>
                  <select className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20">
                    <option>Percentage (%)</option>
                    <option>Fixed Amount ($)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Value</label>
                  <input 
                    type="number" 
                    placeholder="e.g. 15"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Expiry Date</label>
                <input 
                  type="date" 
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 text-slate-600"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2.5">Target System</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                    <input type="checkbox" defaultChecked className="w-4 h-4 rounded text-[#f97316] border-slate-300 focus:ring-[#f97316]" />
                    In-store POS
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                    <input type="checkbox" defaultChecked className="w-4 h-4 rounded text-[#f97316] border-slate-300 focus:ring-[#f97316]" />
                    Online Store
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 rounded text-[#f97316] border-slate-300 focus:ring-[#f97316]" />
                    Mobile App
                  </label>
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50">
              <button 
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button className="bg-[#f97316] hover:bg-[#ea580c] text-white px-5 py-2 rounded-lg text-sm font-bold transition-colors shadow-sm">
                Create Campaign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
