import React from 'react';

import {
  Download,
  TrendingUp,
  TrendingDown,
  Minus,
  DollarSign,
  Package,
  FileText,
  ShoppingCart,
  Percent,
  Sparkles,
  RefreshCcw,
  CalendarRange,
  LayoutGrid,
  Repeat
} from 'lucide-react';

import Header from '../components/Header';
import ProductSalesModal from '../components/ProductSalesModal';
import InfoTooltip from '../components/InfoTooltip';
import RevenueProfitBarChart from '../components/RevenueProfitBarChart';
import TurnoverDsiChart from '../components/TurnoverDsiChart';
import { apiFetch, getPeriodReports, getRotationReport } from '../api';
import { formatMoney as sharedFormatMoney } from '../utils/formatMoney';

const TIER_COLORS = {
  fast: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300',
  normal: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300',
  slow: 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300',
  stagnant: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300',
  unknown: 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400',
};

export default function Reports({ isDemoMode, currency, inventoryData = [], exchangeRateUsdToIls }) {
  const [activeTab, setActiveTab] = React.useState('overview');
  const [insightSku, setInsightSku] = React.useState(null);

  const formatMoney = (value) => sharedFormatMoney(value, currency, exchangeRateUsdToIls);

  // ---------- Overview tab state ----------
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

  // ---------- Quarterly/Yearly tab state ----------
  const [periodType, setPeriodType] = React.useState('quarterly');
  const [periods, setPeriods] = React.useState([]);
  const [periodsError, setPeriodsError] = React.useState('');

  React.useEffect(() => {
    if (activeTab !== 'periods') return;
    setPeriodsError('');
    getPeriodReports(periodType)
      .then(({ periods }) => setPeriods(periods))
      .catch(err => setPeriodsError(err.message));
  }, [activeTab, periodType]);

  const latestPeriod = periods[periods.length - 1];

  const formatPct = (pct) => {
    if (pct === null || pct === undefined) return '—';
    return `${pct > 0 ? '+' : ''}${pct}%`;
  };

  const trendColor = (pct) => {
    if (pct === null || pct === undefined) return 'text-slate-400 dark:text-slate-500';
    if (pct > 0) return 'text-green-600 dark:text-green-400';
    if (pct < 0) return 'text-red-500 dark:text-red-400';
    return 'text-slate-400 dark:text-slate-500';
  };

  const TrendIcon = ({ pct }) => {
    if (pct === null || pct === undefined || pct === 0) return <Minus className="w-3 h-3" />;
    return pct > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />;
  };

  const handleExportPeriodsExcel = () => {
    const headers = ['Period', 'Start', 'End', 'Revenue', 'Purchase', 'Profit', 'Units', 'Returns', 'Revenue % Change'];
    const rows = periods.map(p => [
      `"${p.label}"`, p.start, p.end, p.revenue, p.purchase, p.profit, p.units, p.returns, p.pctChangeRevenue ?? '',
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SmartStock_${periodType}_Report.csv`;
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const periodKpis = latestPeriod ? [
    { title: 'Revenue', value: formatMoney(latestPeriod.revenue), change: latestPeriod.pctChangeRevenue, color: 'bg-[#1e3a8a]', icon: DollarSign },
    { title: 'Purchase', value: formatMoney(latestPeriod.purchase), change: null, color: 'bg-[#3b82f6]', icon: ShoppingCart },
    { title: 'Profit', value: formatMoney(latestPeriod.profit), change: latestPeriod.pctChangeProfit, color: 'bg-[#14b8a6]', icon: TrendingUp },
    { title: 'Units Sold', value: latestPeriod.units.toLocaleString(), change: latestPeriod.pctChangeUnits, color: 'bg-[#f97316]', icon: Package },
    { title: 'Returns', value: formatMoney(latestPeriod.returns), change: null, color: 'bg-slate-600', icon: RefreshCcw },
  ] : [];

  // ---------- Rotation tab state ----------
  const [rotationPeriodType, setRotationPeriodType] = React.useState('quarterly');
  const [rotationPeriods, setRotationPeriods] = React.useState([]);
  const [rotationError, setRotationError] = React.useState('');

  React.useEffect(() => {
    if (activeTab !== 'rotation') return;
    setRotationError('');
    getRotationReport(rotationPeriodType)
      .then(({ periods }) => setRotationPeriods(periods))
      .catch(err => setRotationError(err.message));
  }, [activeTab, rotationPeriodType]);

  const rotationChartData = React.useMemo(() => {
    return rotationPeriods.map(p => {
      if (p.dataConfidence !== 'reconstructed') {
        return { label: p.label, turnoverRatio: null, dsi: null };
      }
      const totalUnits = p.categories.reduce((sum, c) => sum + c.units, 0);
      const totalAvgInventory = p.categories.reduce((sum, c) => sum + c.avgInventory, 0);
      const turnoverRatio = totalAvgInventory > 0 ? Math.round((totalUnits / totalAvgInventory) * 100) / 100 : null;
      const dsi = turnoverRatio > 0 ? Math.round((p.days / turnoverRatio) * 10) / 10 : null;
      return { label: p.label, turnoverRatio, dsi };
    });
  }, [rotationPeriods]);

  const rotationLatestPeriod = rotationPeriods[rotationPeriods.length - 1];

  const rotationProducts = React.useMemo(() => {
    if (!rotationLatestPeriod) return [];
    return [...rotationLatestPeriod.products].sort((a, b) => (b.turnoverRatio ?? -1) - (a.turnoverRatio ?? -1));
  }, [rotationLatestPeriod]);

  const tabs = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'periods', label: 'Quarterly/Yearly', icon: CalendarRange },
    { id: 'rotation', label: 'Rotation', icon: Repeat },
  ];

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#F3F4F6] dark:bg-slate-900 transition-colors duration-300">
      <Header />

      <div className="flex-1 overflow-auto p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

        {/* Page Header + Tabs */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 mb-2">
          <div>
            <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight">Sales Report</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-green-500" />
              Real-time financial analytics and profitability tracking.
            </p>
          </div>
          <div className="flex bg-white dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
            {tabs.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${isActive ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                >
                  <Icon className="w-4 h-4" /> {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ===================== OVERVIEW TAB ===================== */}
        {activeTab === 'overview' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {reportsError && (
              <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-sm font-semibold px-6 py-2 text-center rounded-xl">
                Could not load live report data: {reportsError}
              </div>
            )}

            <div className="flex justify-end gap-3">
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
                  <span className="flex items-center gap-2">
                    Revenue vs. Estimated Profit
                    <InfoTooltip text="Historical data only. Profit = revenue minus a modeled per-product cost estimate, not an AI prediction." />
                  </span>
                  <span className="text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-3 py-1.5 rounded-lg">By Category</span>
                </h3>
                <RevenueProfitBarChart data={categoryStats} xKey="category" formatMoney={formatMoney} />
              </div>

              {/* Profitability Table */}
              <div className="bg-white dark:bg-slate-800 rounded-[32px] shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
                <div className="p-8 border-b border-slate-50 dark:border-slate-700">
                  <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">Product Performance</h3>
                </div>
                <div className="overflow-y-auto overflow-x-auto max-h-[420px]">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0 z-10">
                      <tr>
                        <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Product</th>
                        <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">Sold</th>
                        <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Revenue</th>
                        <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                      {dynamicProfitabilityData.map(item => (
                        <tr
                          key={item.id}
                          onClick={() => setInsightSku(item.sku)}
                          className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-all cursor-pointer"
                        >
                          <td className="px-8 py-5">
                            <div className="flex items-center gap-4">
                              <span className="text-2xl">{item.img}</span>
                              <div>
                                <p className="font-bold text-slate-800 dark:text-slate-200 text-sm hover:underline">{item.name}</p>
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
        )}

        {/* ===================== QUARTERLY/YEARLY TAB ===================== */}
        {activeTab === 'periods' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {periodsError && (
              <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-sm font-semibold px-6 py-2 text-center rounded-xl">
                Could not load period report data: {periodsError}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <div className="flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
                <button onClick={() => setPeriodType('quarterly')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${periodType === 'quarterly' ? 'bg-white dark:bg-slate-600 shadow-sm text-slate-800 dark:text-white' : 'text-slate-400'}`}>Quarterly</button>
                <button onClick={() => setPeriodType('yearly')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${periodType === 'yearly' ? 'bg-white dark:bg-slate-600 shadow-sm text-slate-800 dark:text-white' : 'text-slate-400'}`}>Yearly</button>
              </div>
              <button
                onClick={handleExportPdf}
                className="bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 hover:border-red-400 hover:text-red-500 text-slate-600 dark:text-slate-300 font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm"
              >
                <FileText className="w-4 h-4" /> Export to PDF
              </button>
              <button
                onClick={handleExportPeriodsExcel}
                className="bg-[#14b8a6] hover:bg-[#0d9488] text-white font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm"
              >
                <Download className="w-4 h-4" /> Export to Excel
              </button>
            </div>

            {/* KPI Grid — most recent period vs the one before it */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
              {periodKpis.map((stat, i) => (
                <div key={i} className={`${stat.color} rounded-[28px] p-6 text-white shadow-xl relative overflow-hidden group hover:translate-y-[-4px] transition-all`}>
                  <div className="relative z-10">
                    <p className="text-white/70 text-xs font-bold uppercase mb-1">{stat.title} {latestPeriod && `(${latestPeriod.label})`}</p>
                    <h3 className="text-3xl font-bold mb-2">{stat.value}</h3>
                    {stat.change !== null && (
                      <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">{formatPct(stat.change)} vs previous</span>
                    )}
                  </div>
                  <stat.icon className="absolute right-[-10px] bottom-[-10px] w-24 h-24 text-white/10 group-hover:rotate-12 transition-transform" />
                </div>
              ))}
            </div>

            {/* Chart */}
            <div className="bg-white dark:bg-slate-800 rounded-[32px] shadow-sm border border-slate-100 dark:border-slate-700 p-8">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-6 flex justify-between items-center">
                <span className="flex items-center gap-2">
                  Revenue vs. Estimated Profit
                  <InfoTooltip text="Historical data only. Profit = revenue minus a modeled per-product cost estimate, not an AI prediction." />
                </span>
                <span className="text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-3 py-1.5 rounded-lg">By {periodType === 'quarterly' ? 'Quarter' : 'Year'}</span>
              </h3>
              <RevenueProfitBarChart data={periods} xKey="label" formatMoney={formatMoney} />
            </div>

            {/* Period Comparison Table */}
            <div className="bg-white dark:bg-slate-800 rounded-[32px] shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
              <div className="p-8 border-b border-slate-50 dark:border-slate-700">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">Period Comparison</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50/50 dark:bg-slate-900/50">
                    <tr>
                      <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Period</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Revenue</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Purchase</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Profit</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Units</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Returns</th>
                      <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">vs Previous</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                    {periods.map(p => (
                      <tr key={p.periodKey} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-all">
                        <td className="px-8 py-5">
                          <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">{p.label}</p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">{p.start} → {p.end}</p>
                        </td>
                        <td className="px-4 py-5 text-right font-black text-[#1e3a8a] dark:text-blue-300">{formatMoney(p.revenue)}</td>
                        <td className="px-4 py-5 text-right font-bold text-blue-500 dark:text-blue-400">{formatMoney(p.purchase)}</td>
                        <td className="px-4 py-5 text-right font-black text-teal-600 dark:text-teal-400">{formatMoney(p.profit)}</td>
                        <td className="px-4 py-5 text-right font-bold text-slate-600 dark:text-slate-300">{p.units.toLocaleString()}</td>
                        <td className="px-4 py-5 text-right font-bold text-slate-500 dark:text-slate-400">{formatMoney(p.returns)}</td>
                        <td className="px-8 py-5 text-right">
                          <span className={`inline-flex items-center gap-1 justify-end font-black text-sm ${trendColor(p.pctChangeRevenue)}`}>
                            <TrendIcon pct={p.pctChangeRevenue} /> {formatPct(p.pctChangeRevenue)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {periods.length === 0 && !periodsError && (
                      <tr>
                        <td colSpan="7" className="px-8 py-16 text-center text-slate-400 dark:text-slate-500 italic">Loading period data…</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ===================== ROTATION TAB ===================== */}
        {activeTab === 'rotation' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {rotationError && (
              <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-sm font-semibold px-6 py-2 text-center rounded-xl">
                Could not load rotation report data: {rotationError}
              </div>
            )}

            {rotationLatestPeriod && rotationLatestPeriod.dataConfidence === 'insufficient' && (
              <div className="bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 text-sm font-semibold px-6 py-3 text-center rounded-xl">
                Turnover figures require simulated restock/return history to compute accurately — run the store simulation forward past a full quarter to populate this report.
              </div>
            )}

            <div className="flex justify-end gap-3">
              <div className="flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
                <button onClick={() => setRotationPeriodType('quarterly')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${rotationPeriodType === 'quarterly' ? 'bg-white dark:bg-slate-600 shadow-sm text-slate-800 dark:text-white' : 'text-slate-400'}`}>Quarterly</button>
                <button onClick={() => setRotationPeriodType('yearly')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${rotationPeriodType === 'yearly' ? 'bg-white dark:bg-slate-600 shadow-sm text-slate-800 dark:text-white' : 'text-slate-400'}`}>Yearly</button>
              </div>
            </div>

            {/* Chart */}
            <div className="bg-white dark:bg-slate-800 rounded-[32px] shadow-sm border border-slate-100 dark:border-slate-700 p-8">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-6 flex justify-between items-center">
                <span className="flex items-center gap-2">
                  Inventory Turnover &amp; Days Sales of Inventory
                  <InfoTooltip text="Turnover = units sold ÷ average inventory during the period. DSI = how many days of stock, on average, were on hand. Average inventory is reconstructed from real sales, restocks, and returns for that period — not today's stock applied retroactively." />
                </span>
                <span className="text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-3 py-1.5 rounded-lg">By {rotationPeriodType === 'quarterly' ? 'Quarter' : 'Year'}</span>
              </h3>
              <TurnoverDsiChart data={rotationChartData} xKey="label" />
            </div>

            {/* Product Table */}
            <div className="bg-white dark:bg-slate-800 rounded-[32px] shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
              <div className="p-8 border-b border-slate-50 dark:border-slate-700">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">
                  Product Rotation {rotationLatestPeriod && `(${rotationLatestPeriod.label})`}
                </h3>
                <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">Fastest-moving products first.</p>
              </div>
              <div className="overflow-y-auto overflow-x-auto max-h-[420px]">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0 z-10">
                    <tr>
                      <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Product</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">Sold</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">Avg. Inventory</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">Turnover</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">DSI</th>
                      <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                    {rotationProducts.map(item => (
                      <tr
                        key={item.sku}
                        onClick={() => setInsightSku(item.sku)}
                        className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-all cursor-pointer"
                      >
                        <td className="px-8 py-5">
                          <div className="flex items-center gap-4">
                            <span className="text-2xl">{item.img}</span>
                            <div>
                              <p className="font-bold text-slate-800 dark:text-slate-200 text-sm hover:underline">{item.name}</p>
                              <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">{item.sku}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-5 text-center font-bold text-slate-600 dark:text-slate-300">{item.units}</td>
                        <td className="px-4 py-5 text-center font-bold text-slate-600 dark:text-slate-300">{item.avgInventory}</td>
                        <td className="px-4 py-5 text-center font-black text-[#1e3a8a] dark:text-blue-300">{item.turnoverRatio != null ? `${item.turnoverRatio}×` : '—'}</td>
                        <td className="px-4 py-5 text-center font-bold text-slate-600 dark:text-slate-300">{item.dsi != null ? `${item.dsi}d` : '—'}</td>
                        <td className="px-8 py-5 text-right">
                          <span className={`inline-block px-3 py-1 rounded-lg text-sm font-black capitalize ${TIER_COLORS[item.tier]}`}>
                            {item.tier}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {rotationProducts.length === 0 && !rotationError && (
                      <tr>
                        <td colSpan="6" className="px-8 py-16 text-center text-slate-400 dark:text-slate-500 italic">Loading rotation data…</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      <ProductSalesModal sku={insightSku} currency={currency} exchangeRateUsdToIls={exchangeRateUsdToIls} onClose={() => setInsightSku(null)} />
    </div>
  );
}
