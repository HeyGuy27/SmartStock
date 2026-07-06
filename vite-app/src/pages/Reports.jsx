import React from 'react';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

import {
  Download,
  TrendingUp,
  DollarSign,
  Package,
  FileText,
  Calendar,
  ChevronDown,
  ShoppingCart,
  Percent,
  Sparkles
} from 'lucide-react';

import Header from '../components/Header';
import { apiFetch } from '../api';

export default function Reports({ isDemoMode, currency, inventoryData = [] }) {
  const formatMoney = (value) => {
    if (currency === 'ILS') return `₪${Math.round(value * 3.6).toLocaleString()}`;
    return `$${value.toLocaleString()}`;
  };

  const [categoryStats, setCategoryStats] = React.useState([]);
  const [dynamicProfitabilityData, setDynamicProfitabilityData] = React.useState([]);
  const [reportsError, setReportsError] = React.useState('');

  React.useEffect(() => {
    apiFetch('/reports/category-stats')
      .then(({ categoryStats, topProfitability }) => {
        setCategoryStats(categoryStats);
        setDynamicProfitabilityData(topProfitability);
      })
      .catch(err => setReportsError(err.message));
  }, []);

  const topMarginCategory = React.useMemo(() => {
    if (!categoryStats || categoryStats.length === 0) return { category: 'N/A', margin: 0 };
    return categoryStats.reduce((prev, current) => (current.margin > prev.margin) ? current : prev);
  }, [categoryStats]);

  const netRevenue = React.useMemo(
    () => categoryStats.reduce((sum, c) => sum + c.revenue, 0),
    [categoryStats]
  );

  const avgOrderValue = React.useMemo(() => {
    const totalUnits = categoryStats.reduce((sum, c) => sum + c.sold, 0);
    return totalUnits > 0 ? netRevenue / totalUnits : 0;
  }, [categoryStats, netRevenue]);

  const handleExportPdf = () => {
    window.print();
  };

  const handleExportExcel = () => {
    const headers = ['Product', 'SKU', 'Sold', 'Revenue', 'Margin %'];
    const rows = dynamicProfitabilityData.map(item => [
      `"${item.name}"`, `"${item.sku}"`, item.sold, item.revenue, item.margin,
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SmartStock_Product_Performance.csv';
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#F3F4F6] dark:bg-slate-900 transition-colors duration-300">
      <Header />
      {reportsError && (
        <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-sm font-semibold px-6 py-2 text-center">
          Could not load live report data: {reportsError}
        </div>
      )}

      <div className="flex-1 overflow-auto p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

        {/* Report Header */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 mb-2">
          <div>
            <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight">Global Sales Performance</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-green-500" />
              Real-time financial analytics and profitability tracking.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={handleExportPdf}
              className="bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 hover:border-red-400 hover:text-red-500 text-slate-600 dark:text-slate-300 font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm"
            >
              <FileText className="w-4 h-4" /> Export to PDF
            </button>
            <button
              onClick={handleExportExcel}
              className="bg-[#14b8a6] hover:bg-[#0d9488] text-white font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm"
            >
              <Download className="w-4 h-4" /> Export to Excel
            </button>
          </div>
        </div>

        {/* KPIs Section */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-[28px] shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col group hover:shadow-md transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 text-[#1e3a8a] dark:text-blue-300 rounded-2xl flex items-center justify-center">
                <DollarSign className="w-6 h-6" />
              </div>
              <span className="bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[10px] font-black px-2.5 py-1 rounded-full uppercase">All-Time</span>
            </div>
            <p className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">Net Revenue</p>
            <h3 className="text-3xl font-black text-slate-800 dark:text-slate-200">{formatMoney(Math.round(netRevenue))}</h3>
          </div>

          <div className="bg-white dark:bg-slate-800 p-6 rounded-[28px] shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col group hover:shadow-md transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-orange-100 dark:bg-orange-900/30 text-[#f97316] dark:text-orange-300 rounded-2xl flex items-center justify-center">
                <ShoppingCart className="w-6 h-6" />
              </div>
              <span className="bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[10px] font-black px-2.5 py-1 rounded-full uppercase">All-Time</span>
            </div>
            <p className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">Avg Order Value</p>
            <h3 className="text-3xl font-black text-slate-800 dark:text-slate-200">{formatMoney(Math.round(avgOrderValue * 100) / 100)}</h3>
          </div>

          <div className="bg-white dark:bg-slate-800 p-6 rounded-[28px] shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col group hover:shadow-md transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-teal-100 dark:bg-teal-900/30 text-[#14b8a6] dark:text-teal-300 rounded-2xl flex items-center justify-center">
                <Percent className="w-6 h-6" />
              </div>
              <span className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-[10px] font-black px-2.5 py-1 rounded-full uppercase">Top Performer</span>
            </div>
            <p className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">Top Margin Category</p>
            <h3 className="text-3xl font-black text-slate-800 dark:text-slate-200">{topMarginCategory.category}</h3>
            <p className="text-sm font-bold text-teal-600 dark:text-teal-400 mt-1">{topMarginCategory.margin}% Gross Margin</p>
          </div>
        </div>

        {/* AI Insight Bar */}
        <div className="bg-gradient-to-r from-[#1e3a8a] to-blue-800 rounded-[28px] p-6 text-white shadow-lg relative overflow-hidden">
          <div className="flex items-start gap-4 relative z-10">
            <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center mt-1 shrink-0 backdrop-blur-sm">
              <Sparkles className="w-6 h-6 text-blue-200" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white mb-2 tracking-wide flex items-center gap-2">
                Profit Optimization Suggested
                <span className="bg-blue-500/50 text-blue-100 text-[10px] font-black px-2 py-0.5 rounded uppercase">AI Insight</span>
              </h3>
              <p className="text-blue-100 font-medium leading-relaxed">
                <span className="font-bold text-white">{topMarginCategory.category}</span> carries the highest gross margin at <span className="font-bold text-white">{topMarginCategory.margin}%</span>.
                {dynamicProfitabilityData[0] && (
                  <> Recommendation: prioritize restocking <span className="font-bold text-white">{dynamicProfitabilityData[0].name}</span> ({dynamicProfitabilityData[0].sku}), your top revenue driver historically.</>
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
          {/* Revenue vs Profit Chart */}
          <div className="bg-white dark:bg-slate-800 rounded-[32px] shadow-sm border border-slate-100 dark:border-slate-700 p-8">
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-6 flex justify-between items-center">
              Revenue vs. Estimated Profit
              <span className="text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-3 py-1.5 rounded-lg">By Category</span>
            </h3>
            <div className="h-[350px] w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={categoryStats} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="category" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} tickFormatter={(val) => `$${val/1000}k`} />
                  <Tooltip
                    contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)' }}
                    formatter={(value) => formatMoney(value)}
                  />
                  <Bar dataKey="revenue" name="Total Revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  <Bar dataKey="profit" name="Estimated Profit" fill="#14b8a6" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Profitability Table */}
          <div className="bg-white dark:bg-slate-800 rounded-[32px] shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
            <div className="p-8 border-b border-slate-50 dark:border-slate-700">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">Product Performance</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50/50 dark:bg-slate-900/50">
                  <tr>
                    <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Product</th>
                    <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">Sold</th>
                    <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Revenue</th>
                    <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                  {dynamicProfitabilityData.map(item => (
                    <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-all">
                      <td className="px-8 py-5">
                        <div className="flex items-center gap-4">
                          <span className="text-2xl">{item.img}</span>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">{item.name}</p>
                            <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">{item.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-5 text-center font-bold text-slate-600 dark:text-slate-300">{item.sold}</td>
                      <td className="px-4 py-5 text-right font-black text-[#1e3a8a] dark:text-blue-300">{formatMoney(item.revenue)}</td>
                      <td className="px-8 py-5 text-right">
                        <span className={`inline-block px-3 py-1 rounded-lg text-sm font-black ${item.margin > 30 ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300' : 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300'}`}>
                          {item.margin}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}