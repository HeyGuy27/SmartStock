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
  ArrowUpRight,
  TrendingDown,
  ShoppingBag,
  RotateCcw,
  DollarSign,
  TriangleAlert,
  MoreVertical,
  Clock,
  TicketPercent,
  History,
} from 'lucide-react';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  LineChart, Line, XAxis, YAxis, CartesianGrid, Legend
} from 'recharts';

// Specific Brand Colors
const COLORS = {
  orange: '#f97316',
  darkBlue: '#1e3a8a',
  teal: '#14b8a6',
  brightBlue: '#3b82f6',
};

// Dummy Data
const categoryData = [
  { name: 'Electronics', value: 450, color: COLORS.orange },
  { name: 'Sports', value: 300, color: COLORS.darkBlue },
  { name: 'Lifestyles', value: 250, color: COLORS.teal },
];

const topSellingData = [
  { id: 1, name: 'Wireless Headphones', price: '$120.00', sales: 450, growth: '+25%', img: '🎧' },
  { id: 2, name: 'Yoga Mat', price: '$35.00', sales: 320, growth: '+15%', img: '🧘' },
  { id: 3, name: 'Smart Watch', price: '$199.00', sales: 210, growth: '+10%', img: '⌚' },
  { id: 4, name: 'Running Shoes', price: '$85.00', sales: 180, growth: '+5%', img: '👟' },
];

const lowStockData = [
  { id: 'SKU-104', name: 'Bluetooth Speaker', stock: 3, img: '🔊' },
  { id: 'SKU-209', name: 'Fitness Band', stock: 8, img: '⌚' },
  { id: 'SKU-311', name: 'Water Bottle', stock: 5, img: '💧' },
];

const deadStockData = [
  { id: 'SKU-099', name: 'Classic Sunglasses', daysUnsold: 120, stock: 45, img: '🕶️' },
  { id: 'SKU-112', name: 'Leather Wallet', daysUnsold: 95, stock: 30, img: '👛' },
  { id: 'SKU-045', name: 'Desk Organizer', daysUnsold: 110, stock: 15, img: '🗄️' },
];

const salesDemandData = [
  { name: '1', actual: 20, predicted: 15 },
  { name: '5', actual: 48, predicted: 38 },
  { name: '10', actual: 40, predicted: 35 },
  { name: '15', actual: 45, predicted: 60 },
  { name: '20', actual: 62, predicted: 65 },
  { name: '25', actual: 58, predicted: 70 },
  { name: '30', actual: 80, predicted: 68 },
  { name: '31', actual: 70, predicted: 85 },
];

export default function Dashboard({ setCurrentPage }) {
  return (
    <div className="flex bg-[#F3F4F6] min-h-screen text-slate-800 font-sans">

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
            <button onClick={() => setCurrentPage?.('dashboard')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 bg-slate-100 text-[#1e3a8a] rounded-lg font-medium transition-colors">
              <LayoutDashboard size={20} /> Dashboard
            </button>
            <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors">
              <User size={20} /> Admin
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Inventory</div>
            <button onClick={() => setCurrentPage?.('inventory')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors">
              <Box size={20} /> Products
            </button>
            <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors">
              <Tags size={20} /> Categories
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Marketing</div>
            <button onClick={() => setCurrentPage?.('promotions')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors">
              <TicketPercent size={20} /> Promotions
            </button>

            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2 mt-6 px-2">Reports</div>
            <button onClick={() => setCurrentPage?.('auditlogs')} className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors">
              <History size={20} /> Activity Logs
            </button>
            <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors">
              <FileText size={20} /> Sales Report
            </button>
          </nav>
        </div>

        <div className="p-4">
          <button className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg font-medium transition-colors">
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
            <button className="bg-[#f97316] hover:bg-[#ea580c] text-white px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-sm inline-flex items-center gap-2">
              Add New
            </button>
            <button className="bg-[#1e3a8a] hover:bg-[#1e40af] text-white px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-sm">
              POS
            </button>

            <div className="h-8 w-[1px] bg-slate-200 mx-2"></div>

            <button className="relative p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors">
              <Bell size={20} />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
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
        <div className="flex-1 overflow-auto p-6 space-y-6">

          {/* Alert Banner */}
          <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-[#f97316]">
                <TriangleAlert size={20} />
              </div>
              <div>
                <h3 className="font-semibold text-orange-900 text-sm">Low Stock Alert</h3>
                <p className="text-orange-700 text-sm"><span className="font-bold">SKU-104</span> is low, below minimum threshold (3 units left).</p>
              </div>
            </div>
            <button className="bg-white border border-orange-200 text-orange-700 px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-orange-50 transition-colors shadow-sm">
              Add Stock
            </button>
          </div>

          {/* KPI Cards Layer */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Sales Card */}
            <div className="bg-[#f97316] rounded-[20px] p-6 shadow-md transition-transform hover:-translate-y-1 relative overflow-hidden text-white">
              <div className="flex justify-between items-start mb-6 relative z-10">
                <div>
                  <p className="text-white/80 font-medium tracking-wide mb-1">Total Sales</p>
                  <h3 className="text-3xl font-bold tracking-tight">$12,450</h3>
                </div>
                <ShoppingBag size={28} className="text-white/40" />
              </div>
              <div className="flex items-center text-[13px] relative z-10 text-white/90 font-medium">
                <span>+12% vs last month</span>
              </div>
            </div>

            {/* Returns Card */}
            <div className="bg-[#1e3a8a] rounded-[20px] p-6 shadow-md transition-transform hover:-translate-y-1 relative overflow-hidden text-white">
              <div className="flex justify-between items-start mb-6 relative z-10">
                <div>
                  <p className="text-white/80 font-medium tracking-wide mb-1">Total Returns</p>
                  <h3 className="text-3xl font-bold tracking-tight">$450</h3>
                </div>
                <RotateCcw size={28} className="text-white/40" />
              </div>
              <div className="flex items-center text-[13px] relative z-10 text-white/90 font-medium">
                <span className="text-red-300">-2%</span> <span className="ml-1">vs last month</span>
              </div>
            </div>

            {/* Purchase Card */}
            <div className="bg-[#2a9d8f] rounded-[20px] p-6 shadow-md transition-transform hover:-translate-y-1 relative overflow-hidden text-white">
              <div className="flex justify-between items-start mb-6 relative z-10">
                <div>
                  <p className="text-white/80 font-medium tracking-wide mb-1">Total Purchase</p>
                  <h3 className="text-3xl font-bold tracking-tight">$8,100</h3>
                </div>
                <Box size={28} className="text-white/40" />
              </div>
              <div className="flex items-center text-[13px] relative z-10 text-white/90 font-medium">
                <span>+5% vs last month</span>
              </div>
            </div>

            {/* Profit Card */}
            <div className="bg-[#0ea5e9] rounded-[20px] p-6 shadow-md transition-transform hover:-translate-y-1 relative overflow-hidden text-white">
              <div className="flex justify-between items-start mb-6 relative z-10">
                <div>
                  <p className="text-white/80 font-medium tracking-wide mb-1">Profit</p>
                  <h3 className="text-3xl font-bold tracking-tight">$3,900</h3>
                </div>
                <TrendingDown size={28} className="text-white/40 rotate-[135deg]" />
              </div>
              <div className="flex items-center text-[13px] relative z-10 text-white/90 font-medium">
                <span>+35% vs last month</span>
              </div>
            </div>
          </div>

          {/* Main Dashboard Widget Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 pb-6">

            {/* Sales & Predicted Demand (AI Forecasting) Chart */}
            <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 xl:col-span-2">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
                <h2 className="text-lg font-bold text-slate-800">Sales & Predicted Demand (AI Forecasting)</h2>

                <div className="flex items-center gap-4">
                  {/* Time Filter Buttons */}
                  <div className="flex bg-slate-100 p-1 rounded-lg text-[10px] font-bold text-slate-500">
                    {['1D', '1W', '1M', '3M', '1Y'].map((period) => (
                      <button key={period} className={`px-2.5 py-1 rounded-md transition-all ${period === '1M' ? 'bg-white text-slate-900 shadow-sm' : 'hover:text-slate-700'}`}>
                        {period}
                      </button>
                    ))}
                  </div>

                  {/* Month Selector */}
                  <div className="relative">
                    <select className="appearance-none bg-slate-50 border border-slate-200 text-slate-600 text-xs rounded-lg py-1.5 pl-3 pr-8 focus:outline-none cursor-pointer font-medium">
                      <option>Current Month</option>
                      <option>Last Month</option>
                    </select>
                    <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={salesDemandData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#94a3b8', fontSize: 12 }}
                      dy={10}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#94a3b8', fontSize: 12 }}
                    />
                    <Tooltip
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="left"
                      iconType="circle"
                      content={({ payload }) => (
                        <div className="flex gap-4 mb-6 text-[12px] font-semibold text-slate-500">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#3b82f6]"></div>
                            <span>Actual Sales</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#f97316]"></div>
                            <span>Predicted Demand</span>
                          </div>
                        </div>
                      )}
                    />
                    {/* Actual Sales Line */}
                    <Line
                      type="monotone"
                      dataKey="actual"
                      stroke={COLORS.brightBlue}
                      strokeWidth={3}
                      dot={false}
                      activeDot={{ r: 6, strokeWidth: 0, fill: COLORS.brightBlue }}
                    />
                    {/* Predicted Demand Line (Dashed) */}
                    <Line
                      type="monotone"
                      dataKey="predicted"
                      stroke={COLORS.orange}
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top Selling Products */}
            <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 xl:col-span-2">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-slate-800">Top Selling Products</h2>
                <div className="relative">
                  <select className="appearance-none bg-slate-50 border border-slate-200 text-slate-600 text-sm rounded-lg py-1.5 pl-3 pr-8 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 cursor-pointer font-medium">
                    <option>Today</option>
                    <option>This Week</option>
                    <option>This Month</option>
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100">
                      <th className="pb-3 text-sm font-semibold text-slate-500 w-1/2">Product</th>
                      <th className="pb-3 text-sm font-semibold text-slate-500">Price</th>
                      <th className="pb-3 text-sm font-semibold text-slate-500">Sales</th>
                      <th className="pb-3 text-sm font-semibold text-slate-500 text-right">Growth</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topSellingData.map((item, index) => (
                      <tr key={item.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50 transition-colors">
                        <td className="py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-xl shadow-sm border border-slate-200/50">
                              {item.img}
                            </div>
                            <span className="font-medium text-slate-800">{item.name}</span>
                          </div>
                        </td>
                        <td className="py-3 font-medium text-slate-600">{item.price}</td>
                        <td className="py-3 font-medium text-slate-800">{item.sales}</td>
                        <td className="py-3 text-right">
                          <span className="bg-green-100 text-green-700 px-2 py-1 rounded text-xs font-semibold">
                            {item.growth}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Category Insights Donut */}
            <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 flex flex-col">
              <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-100">
                <h2 className="text-lg font-bold text-[#1e293b] flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center text-[#f97316]">
                    <Box size={20} />
                  </div>
                  Top Categories
                </h2>
                <div className="relative">
                  <select className="appearance-none bg-white border border-slate-200 text-slate-600 text-sm rounded-lg py-1.5 pl-8 pr-8 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 cursor-pointer font-medium">
                    <option>Weekly</option>
                    <option>Monthly</option>
                  </select>
                  <Clock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              </div>

              <div className="flex flex-row items-center justify-between mb-8 relative">
                {/* Recharts Donut */}
                <div className="h-[200px] w-1/2 flex items-center justify-center relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={5}
                        dataKey="value"
                        stroke="none"
                      >
                        {categoryData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                        itemStyle={{ color: '#1e293b', fontWeight: 500 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Custom Legend - Vertical List */}
                <div className="w-1/2 flex flex-col gap-6 pl-4">
                  {categoryData.map((cat, idx) => (
                    <div key={idx} className="flex flex-col">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="w-1.5 h-3.5 rounded-full" style={{ backgroundColor: cat.color }}></div>
                        <span className="text-sm font-medium text-slate-500">{cat.name}</span>
                      </div>
                      <div className="flex items-baseline gap-2 pl-3.5">
                        <span className="font-bold text-2xl text-slate-800 tracking-tight">{cat.value}</span>
                        <span className="text-sm font-medium text-slate-400">Sales</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Category Footer Stats */}
              <div>
                <h3 className="font-bold text-slate-700 mb-4">Category Statistics</h3>
                <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
                  <div className="flex items-center justify-between p-4 bg-white">
                    <p className="text-sm text-slate-500 font-medium flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#3b82f6]"></span> Total Number Of Categories
                    </p>
                    <p className="text-base font-bold text-slate-800">698</p>
                  </div>
                  <div className="flex items-center justify-between p-4 bg-white">
                    <p className="text-sm text-slate-500 font-medium flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#f97316]"></span> Total Number Of Products
                    </p>
                    <p className="text-base font-bold text-slate-800">7899</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Low Stock Alerts Component */}
            <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  Low Stock <span className="bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full font-bold">3</span>
                </h2>
                <a href="#" className="text-sm font-medium text-[#1e3a8a] hover:underline">View All</a>
              </div>

              <div className="space-y-4">
                {lowStockData.map(item => (
                  <div key={item.id} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:border-slate-200 hover:shadow-sm transition-all bg-slate-50/50">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center text-xl shadow-sm border border-slate-100">
                        {item.img}
                      </div>
                      <div>
                        <p className="font-medium text-slate-800 text-sm leading-tight">{item.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono">{item.id}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-slate-500 block mb-1">Instock</span>
                      <span className="text-red-600 font-bold bg-red-50 px-2 py-0.5 rounded border border-red-100 text-sm">
                        {item.stock.toString().padStart(2, '0')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Slow Moving / Dead Stock Component */}
            <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  Slow Moving
                </h2>
                <a href="#" className="text-sm font-medium text-[#1e3a8a] hover:underline">View All</a>
              </div>

              <div className="space-y-4">
                {deadStockData.map(item => (
                  <div key={item.id} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:border-slate-200 hover:shadow-sm transition-all bg-slate-50/50">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center text-xl shadow-sm border border-slate-100">
                        {item.img}
                      </div>
                      <div>
                        <p className="font-medium text-slate-800 text-sm leading-tight">{item.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono">{item.id}</p>
                      </div>
                    </div>
                    <div className="text-right flex flex-col items-end">
                      <span className="text-xs text-slate-500 flex items-center gap-1 mb-1">
                        <Clock size={12} /> {item.daysUnsold}d Unsold
                      </span>
                      <span className="text-slate-700 font-semibold text-sm">
                        Qty: {item.stock}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
