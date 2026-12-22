import React from 'react';
import { useTranslation, Trans } from 'react-i18next';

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
  const { t } = useTranslation('reports');
  const [activeTab, setActiveTab] = React.useState('overview');
  const [insightSku, setInsightSku] = React.useState(null);

  const formatMoney = (value) => sharedFormatMoney(value, currency, exchangeRateUsdToIls);

  // ---------- Overview tab state ----------
  const [categoryStats, setCategoryStats] = React.useState([]);
  const [dynamicProfitabilityData, setDynamicProfitabilityData] = React.useState([]);
  const [reportsError, setReportsError] = React.useState('');
  const [revenuePeriod, setRevenuePeriod] = React.useState(null);
  // Real AI-driven headline (see routes/reports.js's /ai-insight) — the biggest mover the demand-
  // forecast model itself predicts next week, not a restated historical stat. null while loading
  // or if the AI service is unreachable/has nothing meaningful to report.
  const [aiInsight, setAiInsight] = React.useState(null);
  const [aiInsightError, setAiInsightError] = React.useState(false);

  React.useEffect(() => {
    apiFetch('/reports/category-stats')
      .then(({ categoryStats, topProfitability, period }) => {
        setRevenuePeriod(period || null);
        setCategoryStats(categoryStats);
        setDynamicProfitabilityData(topProfitability);
      })
      .catch(err => setReportsError(err.message));
    apiFetch('/reports/ai-insight')
      .then(({ insight }) => setAiInsight(insight))
      .catch(() => setAiInsightError(true));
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
    const headers = [t('shared.product'), t('shared.sku'), t('shared.sold'), t('shared.revenue'), t('shared.marginPct')];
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
    const headers = [
      t('periods.table.period'), t('shared.start'), t('shared.end'), t('shared.revenue'),
      t('periods.table.purchase'), t('periods.table.profit'), t('periods.table.units'),
      t('periods.table.returns'), t('shared.revenueChangePct'),
    ];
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
    { titleKey: 'periods.kpis.revenue', value: formatMoney(latestPeriod.revenue), change: latestPeriod.pctChangeRevenue, color: 'bg-[#1e3a8a]', icon: DollarSign },
    { titleKey: 'periods.kpis.purchase', value: formatMoney(latestPeriod.purchase), change: null, color: 'bg-[#3b82f6]', icon: ShoppingCart },
    { titleKey: 'periods.kpis.profit', value: formatMoney(latestPeriod.profit), change: latestPeriod.pctChangeProfit, color: 'bg-[#14b8a6]', icon: TrendingUp },
    { titleKey: 'periods.kpis.unitsSold', value: latestPeriod.units.toLocaleString(), change: latestPeriod.pctChangeUnits, color: 'bg-[#f97316]', icon: Package },
    { titleKey: 'periods.kpis.returns', value: formatMoney(latestPeriod.returns), change: null, color: 'bg-slate-600', icon: RefreshCcw },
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
    { id: 'overview', labelKey: 'header.tabs.overview', icon: LayoutGrid },
    { id: 'periods', labelKey: 'header.tabs.periods', icon: CalendarRange },
    { id: 'rotation', labelKey: 'header.tabs.rotation', icon: Repeat },
  ];

  return (
    <div className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900 transition-colors duration-300">
      <Header />

      <div className="flex-1 overflow-auto p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

        {/* Page Header + Tabs */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 mb-2">
          <div>
            <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight">{t('header.title')}</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-green-500" />
              {t('header.subtitle')}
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
                  <Icon className="w-4 h-4" /> {t(tab.labelKey)}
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
                {t('overview.loadError', { error: reportsError })}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                onClick={handleExportPdf}
                className="bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 hover:border-red-400 hover:text-red-500 text-slate-600 dark:text-slate-300 font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm"
              >
                <FileText className="w-4 h-4" /> {t('shared.exportPdf')}
              </button>
              <button
                onClick={handleExportExcel}
                className="bg-[#14b8a6] hover:bg-[#0d9488] text-white font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm"
              >
                <Download className="w-4 h-4" /> {t('shared.exportExcel')}
              </button>
            </div>

            {/* KPIs Section */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col group hover:shadow-md transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 text-[#1e3a8a] dark:text-blue-300 rounded-2xl flex items-center justify-center">
                    <DollarSign className="w-6 h-6" />
                  </div>
                  <span className="bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[10px] font-black px-2.5 py-1 rounded-full uppercase">{t('overview.kpis.allTime')}</span>
                </div>
                <p className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">{t('overview.kpis.netRevenueAllTime')}</p>
                <h3 className="text-3xl font-black text-slate-800 dark:text-slate-200">{formatMoney(Math.round(netRevenue))}</h3>
                {revenuePeriod?.start && revenuePeriod?.end && (
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1" dir="ltr">{revenuePeriod.start} – {revenuePeriod.end}</p>
                )}
              </div>

              <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col group hover:shadow-md transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 bg-orange-100 dark:bg-orange-900/30 text-[#f97316] dark:text-orange-300 rounded-2xl flex items-center justify-center">
                    <ShoppingCart className="w-6 h-6" />
                  </div>
                  <span className="bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[10px] font-black px-2.5 py-1 rounded-full uppercase">{t('overview.kpis.allTime')}</span>
                </div>
                <p className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">{t('overview.kpis.avgOrderValue')}</p>
                <h3 className="text-3xl font-black text-slate-800 dark:text-slate-200">{formatMoney(Math.round(avgOrderValue * 100) / 100)}</h3>
              </div>

              <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col group hover:shadow-md transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 bg-teal-100 dark:bg-teal-900/30 text-[#14b8a6] dark:text-teal-300 rounded-2xl flex items-center justify-center">
                    <Percent className="w-6 h-6" />
                  </div>
                  <span className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-[10px] font-black px-2.5 py-1 rounded-full uppercase">{t('overview.kpis.topPerformer')}</span>
                </div>
                <p className="text-slate-400 dark:text-slate-500 text-xs font-bold uppercase tracking-widest mb-1">{t('overview.kpis.topMarginCategory')}</p>
                <h3 className="text-3xl font-black text-slate-800 dark:text-slate-200">{topMarginCategory.category}</h3>
                <p className="text-sm font-bold text-teal-600 dark:text-teal-400 mt-1">{t('overview.kpis.grossMarginPct', { margin: topMarginCategory.margin })}</p>
              </div>
            </div>

            {/* AI Insight Bar */}
            <div className="bg-gradient-to-r from-[#1e3a8a] to-blue-800 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
              <div className="flex items-start gap-4 relative z-10">
                <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center mt-1 shrink-0 backdrop-blur-sm">
                  <Sparkles className="w-6 h-6 text-blue-200" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white mb-2 tracking-wide flex items-center gap-2">
                    {t(aiInsight
                      ? (aiInsight.direction === 'rising' ? 'overview.aiInsight.titleRising' : 'overview.aiInsight.titleDeclining')
                      : 'overview.aiInsight.titleNeutral')}
                    <span className="bg-blue-500/50 text-blue-100 text-[10px] font-black px-2 py-0.5 rounded uppercase">{t('overview.aiInsight.badge')}</span>
                  </h3>
                  <p className="text-blue-100 font-medium leading-relaxed">
                    {aiInsightError ? t('overview.aiInsight.unavailable') : aiInsight ? (
                      <Trans
                        t={t}
                        i18nKey={aiInsight.direction === 'rising' ? 'overview.aiInsight.summaryRising' : 'overview.aiInsight.summaryDeclining'}
                        values={{ name: aiInsight.name, sku: aiInsight.sku, pct: Math.abs(aiInsight.pctChange), units: aiInsight.predictedNext7 }}
                        components={{ bold: <span className="font-bold text-white" /> }}
                      />
                    ) : t('overview.aiInsight.empty')}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
              {/* Revenue vs Profit Chart */}
              <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-8">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-6 flex justify-between items-center">
                  <span className="flex items-center gap-2">
                    {t('shared.revenueVsProfit')}
                    <InfoTooltip text={t('shared.profitTooltip')} />
                  </span>
                  <span className="text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-3 py-1.5 rounded-lg">{t('shared.byCategory')}</span>
                </h3>
                <RevenueProfitBarChart data={categoryStats} xKey="category" formatMoney={formatMoney} />
              </div>

              {/* Profitability Table */}
              <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
                <div className="p-8 border-b border-slate-50 dark:border-slate-700">
                  <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">{t('overview.table.title')}</h3>
                </div>
                <div className="overflow-y-auto overflow-x-auto max-h-[420px]">
                  <table className="w-full text-start min-w-[700px]">
                    <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0 z-10">
                      <tr>
                        <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">{t('shared.product')}</th>
                        <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">{t('shared.sold')}</th>
                        <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('shared.revenue')}</th>
                        <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('shared.margin')}</th>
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
                          <td className="px-4 py-5 text-end font-black text-[#1e3a8a] dark:text-blue-300">{formatMoney(item.revenue)}</td>
                          <td className="px-8 py-5 text-end">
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
                {t('periods.loadError', { error: periodsError })}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <div className="flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
                <button onClick={() => setPeriodType('quarterly')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${periodType === 'quarterly' ? 'bg-white dark:bg-slate-600 shadow-sm text-slate-800 dark:text-white' : 'text-slate-400'}`}>{t('shared.quarterly')}</button>
                <button onClick={() => setPeriodType('yearly')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${periodType === 'yearly' ? 'bg-white dark:bg-slate-600 shadow-sm text-slate-800 dark:text-white' : 'text-slate-400'}`}>{t('shared.yearly')}</button>
              </div>
              <button
                onClick={handleExportPdf}
                className="bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 hover:border-red-400 hover:text-red-500 text-slate-600 dark:text-slate-300 font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm"
              >
                <FileText className="w-4 h-4" /> {t('shared.exportPdf')}
              </button>
              <button
                onClick={handleExportPeriodsExcel}
                className="bg-[#14b8a6] hover:bg-[#0d9488] text-white font-bold px-4 py-2.5 rounded-xl transition-colors flex items-center gap-2 shadow-sm text-sm"
              >
                <Download className="w-4 h-4" /> {t('shared.exportExcel')}
              </button>
            </div>

            {/* KPI Grid — most recent period vs the one before it */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
              {periodKpis.map((stat, i) => (
                <div key={i} className={`${stat.color} rounded-2xl p-6 text-white shadow-xl relative overflow-hidden group hover:translate-y-[-4px] transition-all`}>
                  <div className="relative z-10">
                    <p className="text-white/70 text-xs font-bold uppercase mb-1">{t(stat.titleKey)} {latestPeriod && `(${latestPeriod.label})`}</p>
                    <h3 className="text-3xl font-bold mb-2">{stat.value}</h3>
                    {stat.change !== null && (
                      <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">{formatPct(stat.change)} {t('periods.kpis.vsPrevious')}</span>
                    )}
                  </div>
                  <stat.icon className="absolute end-[-10px] bottom-[-10px] w-24 h-24 text-white/10 group-hover:rotate-12 transition-transform" />
                </div>
              ))}
            </div>

            {/* Chart */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-8">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-6 flex justify-between items-center">
                <span className="flex items-center gap-2">
                  {t('shared.revenueVsProfit')}
                  <InfoTooltip text={t('shared.profitTooltip')} />
                </span>
                <span className="text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-3 py-1.5 rounded-lg">{periodType === 'quarterly' ? t('shared.byQuarter') : t('shared.byYear')}</span>
              </h3>
              <RevenueProfitBarChart data={periods} xKey="label" formatMoney={formatMoney} />
            </div>

            {/* Period Comparison Table */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
              <div className="p-8 border-b border-slate-50 dark:border-slate-700">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">{t('periods.table.title')}</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-start min-w-[900px]">
                  <thead className="bg-slate-50/50 dark:bg-slate-900/50">
                    <tr>
                      <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">{t('periods.table.period')}</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('shared.revenue')}</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('periods.table.purchase')}</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('periods.table.profit')}</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('periods.table.units')}</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('periods.table.returns')}</th>
                      <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('periods.table.vsPrevious')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                    {periods.map(p => (
                      <tr key={p.periodKey} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-all">
                        <td className="px-8 py-5">
                          <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">{p.label}</p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">{p.start} → {p.end}</p>
                        </td>
                        <td className="px-4 py-5 text-end font-black text-[#1e3a8a] dark:text-blue-300">{formatMoney(p.revenue)}</td>
                        <td className="px-4 py-5 text-end font-bold text-blue-500 dark:text-blue-400">{formatMoney(p.purchase)}</td>
                        <td className="px-4 py-5 text-end font-black text-teal-600 dark:text-teal-400">{formatMoney(p.profit)}</td>
                        <td className="px-4 py-5 text-end font-bold text-slate-600 dark:text-slate-300">{p.units.toLocaleString()}</td>
                        <td className="px-4 py-5 text-end font-bold text-slate-500 dark:text-slate-400">{formatMoney(p.returns)}</td>
                        <td className="px-8 py-5 text-end">
                          <span className={`inline-flex items-center gap-1 justify-end font-black text-sm ${trendColor(p.pctChangeRevenue)}`}>
                            <TrendIcon pct={p.pctChangeRevenue} /> {formatPct(p.pctChangeRevenue)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {periods.length === 0 && !periodsError && (
                      <tr>
                        <td colSpan="7" className="px-8 py-16 text-center text-slate-400 dark:text-slate-500 italic">{t('periods.table.loading')}</td>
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
                {t('rotation.loadError', { error: rotationError })}
              </div>
            )}

            {rotationLatestPeriod && rotationLatestPeriod.dataConfidence === 'insufficient' && (
              <div className="bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 text-sm font-semibold px-6 py-3 text-center rounded-xl">
                {t('rotation.insufficientData')}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <div className="flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
                <button onClick={() => setRotationPeriodType('quarterly')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${rotationPeriodType === 'quarterly' ? 'bg-white dark:bg-slate-600 shadow-sm text-slate-800 dark:text-white' : 'text-slate-400'}`}>{t('shared.quarterly')}</button>
                <button onClick={() => setRotationPeriodType('yearly')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${rotationPeriodType === 'yearly' ? 'bg-white dark:bg-slate-600 shadow-sm text-slate-800 dark:text-white' : 'text-slate-400'}`}>{t('shared.yearly')}</button>
              </div>
            </div>

            {/* Chart */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 p-8">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-6 flex justify-between items-center">
                <span className="flex items-center gap-2">
                  {t('rotation.chartTitle')}
                  <InfoTooltip text={t('rotation.chartTooltip')} />
                </span>
                <span className="text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-3 py-1.5 rounded-lg">{rotationPeriodType === 'quarterly' ? t('shared.byQuarter') : t('shared.byYear')}</span>
              </h3>
              <TurnoverDsiChart data={rotationChartData} xKey="label" />
            </div>

            {/* Product Table */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
              <div className="p-8 border-b border-slate-50 dark:border-slate-700">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">
                  {t('rotation.table.title')} {rotationLatestPeriod && `(${rotationLatestPeriod.label})`}
                </h3>
                <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">{t('rotation.table.subtitle')}</p>
              </div>
              <div className="overflow-y-auto overflow-x-auto max-h-[420px]">
                <table className="w-full text-start min-w-[900px]">
                  <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0 z-10">
                    <tr>
                      <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">{t('shared.product')}</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">{t('shared.sold')}</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">{t('rotation.table.avgInventory')}</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">{t('rotation.table.turnover')}</th>
                      <th className="px-4 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-center">{t('rotation.table.dsi')}</th>
                      <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('rotation.table.status')}</th>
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
                        <td className="px-8 py-5 text-end">
                          <span className={`inline-block px-3 py-1 rounded-lg text-sm font-black capitalize ${TIER_COLORS[item.tier]}`}>
                            {item.tier}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {rotationProducts.length === 0 && !rotationError && (
                      <tr>
                        <td colSpan="6" className="px-8 py-16 text-center text-slate-400 dark:text-slate-500 italic">{t('rotation.table.loading')}</td>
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
