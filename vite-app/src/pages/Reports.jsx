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

const chartData = [
  { name: '1', actual: 450, predicted: 400 },
  { name: '2', actual: 520, predicted: 480 },
  { name: '3', actual: 480, predicted: 500 },
  { name: '4', actual: 610, predicted: 550 },
  { name: '5', actual: 590, predicted: 600 },
  { name: '6', actual: 800, predicted: 750 },
  { name: '7', actual: 750, predicted: 700 },
  { name: '8', actual: 680, predicted: 650 },
  { name: '9', actual: 710, predicted: 680 },
  { name: '10', actual: 850, predicted: 800 },
  { name: '11', actual: 920, predicted: 850 },
  { name: '12', actual: 0, predicted: 900 },
  { name: '13', actual: 0, predicted: 950 },
  { name: '14', actual: 0, predicted: 1000 },
];

const profitabilityData = [
  { id: 1, name: 'Bluetooth Speaker', sku: 'SKU-104', img: '🔊', sold: 42, revenue: 2478, margin: 35.0 },
  { id: 2, name: 'Classic Sunglasses', sku: 'SKU-099', img: '🕶️', sold: 120, revenue: 1800, margin: 40.5 },
  { id: 3, name: 'Fitness Band', sku: 'SKU-209', img: '⌚', sold: 64, revenue: 2240, margin: 25.0 },
  { id: 4, name: 'Water Bottle', sku: 'SKU-311', img: '💧', sold: 14, revenue: 336, margin: 28.2 },
];

export default function Reports({ isDemoMode, currency, inventoryData = [] }) {
  const formatMoney = (value) => {
    if (currency === 'ILS') return `₪${Math.round(value * 3.6).toLocaleString()}`;
    return `$${value.toLocaleString()}`;
  };

  const categoryStats = React.useMemo(() => {
    const stats = {};
    inventoryData.forEach(item => {
      const price = parseFloat(item.price.replace(/[^0-9.-]+/g,"")) || 0;
      const cost = price * 0.65;
      const soldUnits = Math.max(0, (parseInt(item.threshold) || 0) - (parseInt(item.stock) || 0));
      
      const revenue = soldUnits * price;
      const profit = revenue - (soldUnits * cost);
      
      if (!stats[item.category]) {
        stats[item.category] = { category: item.category, revenue: 0, profit: 0, sold: 0 };
      }
      stats[item.category].revenue += revenue;
      stats[item.category].profit += profit;
      stats[item.category].sold += soldUnits;
    });

    return Object.values(stats).map(stat => {
      const margin = stat.revenue > 0 ? (stat.profit / stat.revenue) * 100 : 0;
      return {
        ...stat,
        margin: parseFloat(margin.toFixed(1))
      };
    });
  }, [inventoryData]);

  const topMarginCategory = React.useMemo(() => {
    if (!categoryStats || categoryStats.length === 0) return { category: 'N/A', margin: 0 };
    return categoryStats.reduce((prev, current) => (current.margin > prev.margin) ? current : prev);
  }, [categoryStats]);

  const dynamicProfitabilityData = React.useMemo(() => {
    return inventoryData
      .map(item => {
        const price = parseFloat(item.price.replace(/[^0-9.-]+/g,"")) || 0;
        const soldUnits = Math.max(0, (parseInt(item.threshold) || 0) - (parseInt(item.stock) || 0));
        const revenue = soldUnits * price;
        return {
          id: item.id,
          name: item.name,
          sku: item.id,
          img: item.img,
          sold: soldUnits,
          revenue: revenue,
          margin: 35.0 // Fixed 35% margin based on 65% cost
        };
      })
      .filter(item => item.sold > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5); // Top 5 selling items
  }, [inventoryData]);


  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#F3F4F6]">
      <Header />

      <div className="flex-1 overflow-auto p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

        {/* Report Header */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 mb-2">
          <div>
            <h1 className="text-3xl font-black text-slate-800 tracking-tight">Global Sales Performance</h1>
            <p className="text-slate-500 mt-2 font-medium flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-green-500" />
              Real-time financial analytics and profitability tracking.
            </p>
          </div>
          <div className="flex gap-3">
            <button className="bg-white border-2 border-slate-200 hover:border-red-400 hover:text-red-500 text-slate-600 font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm">
              <FileText className="w-4 h-4" /> Export to PDF
            </button>
            <button className="bg-[#14b8a6] hover:bg-[#0d9488] text-white font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm">
              <Download className="w-4 h-4" /> Export to Excel
            </button>
          </div>
        </div>

        {/* KPIs Section */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-[28px] shadow-sm border border-slate-100 flex flex-col group hover:shadow-md transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-blue-100 text-[#1e3a8a] rounded-2xl flex items-center justify-center">
                <DollarSign className="w-6 h-6" />
              </div>
              <span className="bg-green-100 text-green-700 text-[10px] font-black px-2.5 py-1 rounded-full uppercase">+12% vs PM</span>
            </div>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Net Revenue</p>
            <h3 className="text-3xl font-black text-slate-800">{formatMoney(12450)}</h3>
          </div>

          <div className="bg-white p-6 rounded-[28px] shadow-sm border border-slate-100 flex flex-col group hover:shadow-md transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-orange-100 text-[#f97316] rounded-2xl flex items-center justify-center">
                <ShoppingCart className="w-6 h-6" />
              </div>
              <span className="bg-green-100 text-green-700 text-[10px] font-black px-2.5 py-1 rounded-full uppercase">+4% vs PM</span>
            </div>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Avg Order Value</p>
            <h3 className="text-3xl font-black text-slate-800">{formatMoney(85.60)}</h3>
          </div>

          <div className="bg-white p-6 rounded-[28px] shadow-sm border border-slate-100 flex flex-col group hover:shadow-md transition-all">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-teal-100 text-[#14b8a6] rounded-2xl flex items-center justify-center">
                <Percent className="w-6 h-6" />
              </div>
              <span className="bg-green-100 text-green-700 text-[10px] font-black px-2.5 py-1 rounded-full uppercase">Top Performer</span>
            </div>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Top Margin Category</p>
            <h3 className="text-3xl font-black text-slate-800">{topMarginCategory.category}</h3>
            <p className="text-sm font-bold text-teal-600 mt-1">{topMarginCategory.margin}% Gross Margin</p>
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
                Electronics margin has increased by <span className="font-bold text-white">5%</span>. Recommendation: Re-invest in high-demand SKU-104 inventory to maximize next month's ROI.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
          {/* Revenue vs Profit Chart */}
          <div className="bg-white rounded-[32px] shadow-sm border border-slate-100 p-8">
            <h3 className="text-lg font-bold text-slate-800 mb-6 flex justify-between items-center">
              Revenue vs. Estimated Profit
              <span className="text-xs font-bold bg-slate-100 text-slate-500 px-3 py-1.5 rounded-lg">By Category</span>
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
          <div className="bg-white rounded-[32px] shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-8 border-b border-slate-50">
              <h3 className="text-lg font-bold text-slate-800">Product Performance</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50/50">
                  <tr>
                    <th className="px-8 py-5 text-[11px] font-black text-slate-400 uppercase tracking-widest">Product</th>
                    <th className="px-4 py-5 text-[11px] font-black text-slate-400 uppercase tracking-widest text-center">Sold</th>
                    <th className="px-4 py-5 text-[11px] font-black text-slate-400 uppercase tracking-widest text-right">Revenue</th>
                    <th className="px-8 py-5 text-[11px] font-black text-slate-400 uppercase tracking-widest text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {dynamicProfitabilityData.map(item => (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition-all">
                      <td className="px-8 py-5">
                        <div className="flex items-center gap-4">
                          <span className="text-2xl">{item.img}</span>
                          <div>
                            <p className="font-bold text-slate-800 text-sm">{item.name}</p>
                            <p className="text-[10px] text-slate-400 font-mono">{item.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-5 text-center font-bold text-slate-600">{item.sold}</td>
                      <td className="px-4 py-5 text-right font-black text-[#1e3a8a]">{formatMoney(item.revenue)}</td>
                      <td className="px-8 py-5 text-right">
                        <span className={`inline-block px-3 py-1 rounded-lg text-sm font-black ${item.margin > 30 ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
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