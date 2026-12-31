import React from 'react';
import {
  ShoppingCart, RefreshCcw, Package, TrendingUp, TrendingDown,
  AlertTriangle, Clock, DollarSign, Box, X, Loader2, ShieldAlert, Sparkles
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import Header from '../components/Header';
import ProductInsightModal from '../components/ProductInsightModal';
import { apiFetch, getProductsTrend, getCategories, getDashboardAiInsight } from '../api';
import { formatMoney as sharedFormatMoney, convertToDisplayCurrency } from '../utils/formatMoney';
import { hexFor } from '../utils/categoryColors';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../AuthContext';
import useModalDismiss from '../hooks/useModalDismiss';

const Dashboard = ({
  inventoryData,
  salesDemandData,
  setCurrentPage,
  handleGlobalRestock,
  isDemoMode,
  currency,
  exchangeRateUsdToIls,
  chartMode,
  setChartMode,
  chartPeriod = 'weekly',
  setChartPeriod,
  isForecastLoading = false,
  handleAction,
  deadStockDays = 90,
  serverAlerts = []
}) => {
  const { t, i18n } = useTranslation('dashboard');
  useModalDismiss(() => setPurchaseOrderResult(null), true);
  const { currentUser } = useAuth();
  const [purchaseOrderResult, setPurchaseOrderResult] = React.useState(null);

  // State
  const [visibleCount, setVisibleCount] = React.useState(3);
  const [summary, setSummary] = React.useState(null);
  const [summaryError, setSummaryError] = React.useState('');
  const [insightSku, setInsightSku] = React.useState(null);
  const [trendData, setTrendData] = React.useState(null);
  const [trendError, setTrendError] = React.useState('');
  // Real AI-driven "stockout risk" signal (see routes/dashboard.js's /ai-insight) — null whenever
  // nothing is genuinely urgent, which is what keeps the banner below hidden by default.
  const [aiInsight, setAiInsight] = React.useState(null);
  const [aiInsightError, setAiInsightError] = React.useState('');
  const [categoryColorMap, setCategoryColorMap] = React.useState({});
  const [kpiView, setKpiView] = React.useState('current');

  const refreshSummaryAndTrend = React.useCallback(() => {
    apiFetch(`/dashboard/summary?view=${kpiView}`)
      .then(setSummary)
      .catch(err => setSummaryError(err.message));
    getProductsTrend()
      .then(setTrendData)
      .catch(err => setTrendError(err.message));
    getDashboardAiInsight()
      .then((data) => { setAiInsight(data.insight); setAiInsightError(''); })
      .catch(err => { setAiInsight(null); setAiInsightError(err.message); });
  }, [kpiView]);

  React.useEffect(() => {
    refreshSummaryAndTrend();
    getCategories()
      .then((cats) => setCategoryColorMap(Object.fromEntries(cats.map((c) => [c.name, c.color]))))
      .catch(() => {});
  }, [refreshSummaryAndTrend]);

  // While the simulation is running, keep the KPI cards, category breakdown, Top Selling and
  // On the Rise/In Decline lists moving without a manual reload — matches the cadence App.jsx
  // already uses to poll inventory/logs/forecast during a running simulation.
  React.useEffect(() => {
    if (!isDemoMode) return;
    const interval = setInterval(refreshSummaryAndTrend, 4000);
    return () => clearInterval(interval);
  }, [isDemoMode, refreshSummaryAndTrend]);

  // Browsers throttle (or fully pause) setInterval in a backgrounded tab, so if the simulated
  // clock crosses a month boundary while this tab isn't focused, the KPI cards can sit stale on
  // the old month until the throttled interval eventually fires. Force an immediate refresh the
  // moment the tab becomes visible again, instead of waiting on it.
  React.useEffect(() => {
    if (!isDemoMode) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshSummaryAndTrend();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [isDemoMode, refreshSummaryAndTrend]);

  const handleRestockClick = async () => {
    // Creates one real purchase order (stock moves on receive); the modal below
    // shows that order, including any duplicate-open-order warning.
    const result = await handleGlobalRestock();
    if (result?.purchaseOrder) {
      setPurchaseOrderResult(result);
    }
  };

  const formatMoney = (value) => sharedFormatMoney(value, currency, exchangeRateUsdToIls);

  const formatChartValue = (val) => {
    if (chartMode === 'revenue') return formatMoney(val);
    return t('chart.unitsValue', { value: val.toLocaleString() });
  };

  const lowStockItems = inventoryData.filter(item => item.stock < item.threshold);
  // Month label in the UI language (the API's periodLabel is English-only).
  const periodLabel = summary?.periodStart
    ? new Intl.DateTimeFormat(i18n.language === 'he' ? 'he-IL' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
        .format(new Date(`${summary.periodStart}T00:00:00Z`))
    : summary?.periodLabel;
  // Chart period names arrive from the API as "Week N" / "Month N" — localize for display.
  const localizedSalesDemandData = (salesDemandData ?? []).map((point) => {
    const match = /^(Week|Month) (\d+)$/.exec(point.name ?? '');
    return match
      ? { ...point, name: t(match[1] === 'Week' ? 'chart.weekLabel' : 'chart.monthLabel', { n: match[2] }) }
      : point;
  });
  const deadStockItems = inventoryData.filter(item => item.daysUnsold > deadStockDays);
  const shrinkageAlerts = serverAlerts.filter(a => a.type === 'shrinkage');

  const formatPct = (pct) => `${pct > 0 ? '+' : ''}${pct}%`;

  // Real aggregates from /api/dashboard/summary (last 30 days of actual historical sales vs. the prior 30)
  const stats = [
    { title: t('stats.totalSales'), value: formatMoney(summary?.totalSales ?? 0), change: formatPct(summary?.trends?.sales ?? 0), icon: ShoppingCart },
    { title: t('stats.totalReturns'), value: formatMoney(summary?.totalReturns ?? 0), change: formatPct(summary?.trends?.returns ?? 0), icon: RefreshCcw },
    { title: t('stats.totalPurchase'), value: formatMoney(summary?.totalPurchase ?? 0), change: formatPct(summary?.trends?.purchase ?? 0), icon: Package },
    { title: t('stats.profit'), value: formatMoney(summary?.profit ?? 0), change: formatPct(summary?.trends?.profit ?? 0), icon: TrendingUp },
  ];

  const categoryData = (summary?.categoryBreakdown ?? []).map(c => ({
    name: c.name,
    value: c.value,
    color: hexFor(categoryColorMap[c.name]),
  }));

  const topSelling = (summary?.topSelling ?? []).map(t => ({
    name: t.name,
    sku: t.sku,
    sales: t.unitsSold,
    growth: formatPct(t.trendPct),
    img: t.img,
  }));

  //(UI Helper)
  const renderLimitSelector = () => (
    <div className="flex bg-slate-100 dark:bg-slate-700/50 p-1 rounded-xl border border-slate-200 dark:border-slate-600 scale-90 origin-right rtl:origin-left">
      {[3, 5, 10, 'All'].map((val) => {
        const isSelected = val === 'All' ? visibleCount > 10 : visibleCount === val;
        return (
          <button
            key={val}
            onClick={() => setVisibleCount(val === 'All' ? 999 : val)}
            className={`px-3 py-1 rounded-lg text-[10px] font-bold transition-all ${isSelected
              ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
              }`}
          >
            {val === 'All' ? t('limitSelector.all') : val}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900 transition-colors">
      <Header />
      {summaryError && (
        <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 text-sm font-semibold px-6 py-2 text-center">
          {t('errors.summaryLoad', { error: summaryError })}
        </div>
      )}
      <div className="flex-1 overflow-auto p-6 sm:p-8 pb-20">

        {/* Inventory Warning Banner — the calm "all optimal" variant is hidden while an AI
            stockout-risk warning is showing, since the two would contradict each other. */}
        {(lowStockItems.length > 0 || !aiInsight) && (
        <div className={`ss-card p-5 mb-3.5 flex items-center justify-between shadow-sm transition-colors`}>
          <div className="flex items-center gap-4">
            <div className={`w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0 ${lowStockItems.length > 0 ? 'bg-[#fdf3e0] dark:bg-amber-900/30' : 'bg-[#e5f6ee] dark:bg-emerald-900/30'}`}>
              {lowStockItems.length > 0 ? <AlertTriangle className="text-[#b54708] dark:text-amber-400" /> : <TrendingUp className="text-[#1e9e6a] dark:text-emerald-400" />}
            </div>
            <div>
              <h4 className="text-[15px] font-semibold text-[#232633] dark:text-slate-100">{lowStockItems.length > 0 ? t('banner.inventoryWarning') : t('banner.optimalLevels')}</h4>
              <p className="text-sm text-[#6f7494] dark:text-slate-400">{lowStockItems.length > 0 ? t('banner.actionRequired', { count: lowStockItems.length }) : t('banner.allOptimal')}</p>
            </div>
          </div>
          {lowStockItems.length > 0 && currentUser?.role === 'admin' && (
            <button onClick={handleRestockClick} className="ss-btn-ghost px-5 py-2 text-sm shrink-0">
              {t('banner.restockNow')}
            </button>
          )}
        </div>
        )}

        {/* Shrinkage Alert Banner */}
        {shrinkageAlerts.length > 0 && (
          <div className="ss-card p-5 mb-3.5 flex items-center justify-between shadow-sm transition-colors">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0 bg-[#fdecec] dark:bg-red-900/30">
                <ShieldAlert className="text-[#c62f2f] dark:text-red-400" />
              </div>
              <div>
                <h4 className="text-[15px] font-semibold text-[#232633] dark:text-slate-100">{t('banner.shrinkageDetected')}</h4>
                <p className="text-slate-500 dark:text-slate-400">
                  {t('banner.shrinkageWarning', { count: shrinkageAlerts.length })}
                </p>
              </div>
            </div>
            <button onClick={() => setCurrentPage('alerts')} className="ss-btn-ghost px-5 py-2 text-sm shrink-0">
              {t('banner.investigate')}
            </button>
          </div>
        )}

        {/* AI Stockout Risk Banner — hidden entirely unless something is genuinely urgent (see
            routes/dashboard.js's /ai-insight), same pattern as the Shrinkage banner above rather
            than an always-on bar, so this doesn't add permanent clutter to an already busy page. */}
        {aiInsight && (
          <div className="ss-card p-5 mb-3.5 flex items-center justify-between shadow-sm transition-colors">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0 bg-[#eef0ff] dark:bg-indigo-900/30">
                <Sparkles className="text-[#4f5bff] dark:text-indigo-300" />
              </div>
              <div>
                <h4 className="text-[15px] font-semibold text-[#232633] dark:text-slate-100 flex items-center gap-2">
                  {t('banner.stockoutRiskDetected')}
                  <span className="text-[10px] bg-[#eef0ff] dark:bg-indigo-900/30 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full font-black uppercase tracking-wide">
                    {t('banner.aiInsightBadge')}
                  </span>
                </h4>
                <p className="text-slate-500 dark:text-slate-400">
                  {t('banner.stockoutRiskWarning', { name: aiInsight.name, count: Math.round(aiInsight.daysOfStockLeft) })}
                </p>
              </div>
            </div>
            <button onClick={() => setInsightSku(aiInsight.sku)} className="ss-btn-ghost px-5 py-2 text-sm shrink-0">
              {t('banner.viewProduct')}
            </button>
          </div>
        )}

        {/* KPI Grid */}
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-bold text-slate-500 dark:text-slate-400">{periodLabel || ' '}</p>
          <button
            onClick={() => setKpiView(v => (v === 'current' ? 'previous' : 'current'))}
            className="text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-700/50 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            {kpiView === 'current' ? t('kpi.viewPreviousMonth') : t('kpi.backToThisMonth')}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-3.5">
          {stats.map((stat, i) => (
            <div key={i} className="ss-card p-5">
              <p className="ss-eyebrow mb-1.5">{stat.title}</p>
              <h3 className="text-[27px] leading-tight font-semibold tracking-tight text-[#232633] dark:text-slate-100 tabular-nums">{stat.value}</h3>
              <p className="text-xs text-[#6f7494] dark:text-slate-400 mt-1">
                <span className={`font-semibold ${stat.change.startsWith('-') ? 'text-[#d64545]' : 'text-[#1e9e6a]'}`}>{stat.change}</span> {t('kpi.vsLastMonth')}
              </p>
            </div>
          ))}
        </div>

        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-3.5">
          <div className="lg:col-span-2 ss-card p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-5">
              <h3 className="ss-heading flex items-center gap-2 whitespace-nowrap">
                {chartMode === 'revenue' ? <DollarSign className="w-5 h-5 text-[#4f5bff] shrink-0" /> : <Box className="w-5 h-5 text-[#4f5bff] shrink-0" />}
                {chartMode === 'revenue' ? t('chart.salesRevenueForecast') : t('chart.unitsSoldForecast')}
                {isForecastLoading && <Loader2 className="w-4 h-4 text-slate-300 dark:text-slate-500 animate-spin" />}
              </h3>
              <div className="flex flex-wrap gap-2">
                <div className="flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
                  <button onClick={() => setChartPeriod?.('weekly')} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${chartPeriod === 'weekly' ? 'bg-white shadow-sm text-slate-800' : 'text-slate-400'}`}>{t('chart.weekly')}</button>
                  <button onClick={() => setChartPeriod?.('monthly')} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${chartPeriod === 'monthly' ? 'bg-white shadow-sm text-slate-800' : 'text-slate-400'}`}>{t('chart.monthly')}</button>
                </div>
                <div className="flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
                  <button onClick={() => setChartMode('units')} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${chartMode === 'units' ? 'bg-white shadow-sm text-slate-800' : 'text-slate-400'}`}>{t('chart.units')}</button>
                  <button onClick={() => setChartMode('revenue')} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${chartMode === 'revenue' ? 'bg-white shadow-sm text-slate-800' : 'text-slate-400'}`}>{t('chart.revenue')}</button>
                </div>
                {chartMode === 'revenue' && (
                  <div className="flex bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
                    <button onClick={() => handleAction({ type: 'CURRENCY', payload: 'USD' })} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${currency === 'USD' ? 'bg-white shadow-sm' : 'text-slate-400'}`}>$</button>
                    <button onClick={() => handleAction({ type: 'CURRENCY', payload: 'ILS' })} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${currency === 'ILS' ? 'bg-white shadow-sm' : 'text-slate-400'}`}>₪</button>
                  </div>
                )}
              </div>
            </div>
            <div dir="ltr" style={{ height: '320px', width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={localizedSalesDemandData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f8" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#8b90b3', fontSize: 12 }} />
                  <YAxis
                    axisLine={false} tickLine={false} tick={{ fill: '#8b90b3', fontSize: 12 }}
                    tickFormatter={(val) => {
                      if (chartMode !== 'revenue') return val;
                      const displayVal = convertToDisplayCurrency(val, currency, exchangeRateUsdToIls);
                      return displayVal >= 1000 ? (displayVal / 1000).toFixed(1) + 'k' : displayVal;
                    }}
                  />
                  <Tooltip
                    formatter={(value, name) => [formatChartValue(value), name === 'actual' ? t('chart.actualSales') : t('chart.aiForecast')]}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e4e6f2', boxShadow: '0 8px 24px rgba(45,50,100,0.10)', fontSize: 13 }}
                  />
                  <Area type="monotone" dataKey="actual" stroke="#232633" strokeWidth={2.5} fill="rgba(79, 91, 255, 0.10)" animationDuration={600} />
                  <Area type="monotone" dataKey="predicted" stroke="#4f5bff" strokeWidth={2.5} strokeDasharray="7 6" fill="transparent" animationDuration={600} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="ss-card p-6">
            <h3 className="ss-heading mb-6">{t('chart.categories')}</h3>
            <div dir="ltr" style={{ height: '220px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryData} innerRadius={70} outerRadius={90} paddingAngle={8} dataKey="value" isAnimationActive={false}>
                    {categoryData.map((entry, index) => <Cell key={index} fill={entry.color} cornerRadius={10} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-6 space-y-3">
              {categoryData.map(cat => (
                <div key={cat.name} className="flex justify-between items-center text-sm font-medium">
                  <span className="flex items-center gap-2 text-slate-500"><div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }}></div>{cat.name}</span>
                  <span className="text-slate-800 dark:text-slate-200 font-bold">{cat.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Lists*/}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">

          {/* Top Selling Products */}
          <div className="ss-card p-6 transition-colors">
            <div className="flex justify-between items-center mb-5">
              <h3 className="ss-heading">{t('topSelling.title')}</h3>
              {renderLimitSelector()}
            </div>
            <div className="space-y-3">
              {topSelling.slice(0, visibleCount).map((item, i) => (
                <button
                  key={i}
                  onClick={() => setInsightSku(item.sku)}
                  className="w-full flex items-center justify-between group hover:bg-[#f5f6fa] dark:hover:bg-slate-700/50 p-2 rounded-xl transition-all text-start cursor-pointer"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-11 h-11 bg-[#f0f1fa] dark:bg-slate-700 rounded-[10px] flex items-center justify-center text-2xl shrink-0">{item.img}</div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200 group-hover:underline">{item.name}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{item.sku}</p>
                    </div>
                  </div>
                  <div className="text-end">
                    <p className="text-[#1e9e6a] font-semibold text-sm">{item.growth}</p>
                    <p className="text-[10px] text-slate-300 uppercase font-black tracking-widest">{t('topSelling.trend')}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Dead Stock Risk */}
          <div className="ss-card p-6 transition-colors">
            <div className="flex justify-between items-center mb-5">
              <h3 className="ss-heading flex items-center gap-2">
                <Clock className="w-5 h-5 text-orange-500" /> {t('deadStock.title')}
              </h3>
              {renderLimitSelector()}
            </div>
            <div className="space-y-3">
              {deadStockItems.length > 0 ? deadStockItems.slice(0, visibleCount).map((item, i) => (
                <button
                  key={i}
                  onClick={() => setInsightSku(item.id)}
                  className="w-full flex flex-col gap-3 p-3 rounded-2xl border border-slate-50 dark:border-slate-700 hover:bg-[#f5f6fa] dark:hover:bg-slate-700/50 transition-colors text-start group cursor-pointer"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-white dark:bg-slate-700 rounded-xl flex items-center justify-center text-2xl shadow-sm">{item.img}</div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200 group-hover:underline">{item.name}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{item.id}</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#b54708] dark:text-amber-400 font-bold bg-orange-50 dark:bg-orange-900/20 px-2 py-1 rounded inline-block w-fit">
                    {t('deadStock.daysUnsold', { count: item.daysUnsold })}
                  </p>
                </button>
              )) : (
                <p className="text-slate-400 dark:text-slate-500 italic text-center py-10">{t('deadStock.empty')}</p>
              )}
            </div>
          </div>

          {/* Low Stock Monitor */}
          <div className="ss-card p-6 transition-colors">
            <div className="flex justify-between items-center mb-5">
              <h3 className="ss-heading">{t('lowStock.title')}</h3>
              {renderLimitSelector()}
            </div>
            <div className="space-y-3">
              {lowStockItems.length > 0 ? lowStockItems.slice(0, visibleCount).map((item, i) => (
                <button
                  key={i}
                  onClick={() => setInsightSku(item.id)}
                  className="w-full flex items-center justify-between p-2 rounded-2xl hover:bg-[#f5f6fa] dark:hover:bg-slate-700/50 transition-colors text-start group cursor-pointer"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-11 h-11 bg-[#fdecec] dark:bg-red-900/20 rounded-[10px] flex items-center justify-center text-2xl shrink-0">{item.img}</div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200 group-hover:underline">{item.name}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{item.id}</p>
                    </div>
                  </div>
                  <p className="text-[#c62f2f] dark:text-red-400 font-semibold text-sm">{t('lowStock.itemsLeft', { count: item.stock })}</p>
                </button>
              )) : (
                <p className="text-green-500 dark:text-green-400 font-bold italic text-center py-10">{t('lowStock.empty')}</p>
              )}
            </div>
          </div>
        </div>

        {/* AI Trend Signals */}
        {trendError && (
          <p className="text-sm text-red-500 dark:text-red-400 mt-8">{t('errors.trendLoad', { error: trendError })}</p>
        )}
        {aiInsightError && (
          <p className="text-sm text-red-500 dark:text-red-400 mt-2">{t('errors.aiInsightLoad', { error: aiInsightError })}</p>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 mt-3.5">
          {/* On the Rise */}
          <div className="ss-card p-6 transition-colors">
            <h3 className="ss-heading flex items-center gap-2 mb-5">
              <TrendingUp className="w-5 h-5 text-green-500" /> {t('trends.onTheRise')}
            </h3>
            <div className="space-y-3">
              {trendData?.rising?.length > 0 ? trendData.rising.slice(0, 5).map((item) => (
                <button
                  key={item.sku}
                  onClick={() => setInsightSku(item.sku)}
                  className="w-full flex items-center justify-between group hover:bg-[#f5f6fa] dark:hover:bg-slate-700/50 p-2 rounded-xl transition-all text-start cursor-pointer"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-11 h-11 bg-[#e5f6ee] dark:bg-emerald-900/20 rounded-[10px] flex items-center justify-center text-2xl shrink-0">{item.img}</div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200 group-hover:underline">{item.name}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{item.sku}</p>
                    </div>
                  </div>
                  <p className="text-[#1e9e6a] font-semibold text-sm">+{item.pctChange}%</p>
                </button>
              )) : (
                <p className="text-slate-400 dark:text-slate-500 italic text-center py-10">{t('trends.noneRising')}</p>
              )}
            </div>
          </div>

          {/* In Decline */}
          <div className="ss-card p-6 transition-colors">
            <h3 className="ss-heading flex items-center gap-2 mb-5">
              <TrendingDown className="w-5 h-5 text-red-500" /> {t('trends.inDecline')}
            </h3>
            <div className="space-y-3">
              {trendData?.declining?.length > 0 ? trendData.declining.slice(0, 5).map((item) => (
                <button
                  key={item.sku}
                  onClick={() => setInsightSku(item.sku)}
                  className="w-full flex items-center justify-between group hover:bg-[#f5f6fa] dark:hover:bg-slate-700/50 p-2 rounded-xl transition-all text-start cursor-pointer"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-11 h-11 bg-[#fdecec] dark:bg-red-900/20 rounded-[10px] flex items-center justify-center text-2xl shrink-0 group-hover:scale-110 transition-transform">{item.img}</div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200 group-hover:underline">{item.name}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{item.sku}</p>
                    </div>
                  </div>
                  <p className="text-[#d64545] font-semibold text-sm">{item.pctChange}%</p>
                </button>
              )) : (
                <p className="text-slate-400 dark:text-slate-500 italic text-center py-10">{t('trends.noneDeclining')}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Purchase order placed by the restock button — a real order now, received
          (and only then added to stock) on the Purchase Orders page. */}
      {purchaseOrderResult && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setPurchaseOrderResult(null); }} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
              <h3 className="ss-heading flex items-center gap-2">
                <Package className="text-[#4f5bff] dark:text-indigo-300" size={20} /> {t('purchaseOrderModal.title')}
              </h3>
              <button
                onClick={() => setPurchaseOrderResult(null)}
                className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 max-h-[70vh] overflow-y-auto space-y-3">
              <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-5 border border-slate-200 dark:border-slate-700">
                <div className="flex justify-between items-center mb-4 pb-4 border-b border-slate-200 dark:border-slate-700">
                  <div>
                    <h4 className="font-bold text-slate-800 dark:text-slate-200">
                      {t('purchaseOrderModal.orderNumber', { id: purchaseOrderResult.purchaseOrder.id })}
                    </h4>
                    <p className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1">
                      <Clock size={14} /> {t('purchaseOrderModal.stockOnReceive')}
                    </p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider mb-1">{t('purchaseOrderModal.totalOrderCost')}</p>
                    <p className="text-lg font-black text-[#4f5bff] dark:text-indigo-300">{formatMoney(purchaseOrderResult.purchaseOrder.total_cost)}</p>
                  </div>
                </div>
                {purchaseOrderResult.warning?.duplicateOpenSkus?.length > 0 && (
                  <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#8a6d1a] dark:text-amber-200 bg-[#fdf6e3] dark:bg-amber-900/20 border border-[#f0e3bb] dark:border-amber-800/40 rounded-[9px] px-3 py-2">
                    <AlertTriangle size={15} className="shrink-0" />
                    {t('purchaseOrderModal.duplicateWarning', { skus: purchaseOrderResult.warning.duplicateOpenSkus.join(', ') })}
                  </p>
                )}
                <div className="space-y-3">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">{t('purchaseOrderModal.orderedItems')}</p>
                  {purchaseOrderResult.items.map((item) => (
                    <div key={item.id} className="flex justify-between items-center text-sm">
                      <div className="flex items-center gap-3">
                        <span className="text-lg">{item.img}</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">{item.name}</span>
                      </div>
                      <span className="font-bold text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                        {t('purchaseOrderModal.unitsOrdered', { count: item.orderQty })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex flex-wrap justify-end gap-3 bg-slate-50 dark:bg-slate-900/50">
              <button
                onClick={() => setPurchaseOrderResult(null)}
                className="ss-btn-ghost px-6 py-2.5 text-sm"
              >
                {t('purchaseOrderModal.closeAndProceed')}
              </button>
              <button
                onClick={() => { setPurchaseOrderResult(null); setCurrentPage('purchaseOrders'); }}
                className="ss-btn-primary px-6 py-2.5 text-sm"
              >
                {t('purchaseOrderModal.viewOrders')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ProductInsightModal sku={insightSku} onClose={() => setInsightSku(null)} />
    </div>
  );
};

export default Dashboard;