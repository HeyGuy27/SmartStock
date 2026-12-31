import React from 'react';
import { useTranslation } from 'react-i18next';
import { X, TrendingUp, TrendingDown, Minus, PackageSearch, Clock, AlertTriangle, ShieldAlert, History } from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { getProductForecast, getActivityLogsForSku, mapLogFromApi } from '../api';
import useModalDismiss from '../hooks/useModalDismiss';

const TREND_STYLES = {
  rising: {
    labelKey: 'productInsight.trendRising',
    icon: TrendingUp,
    badge: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  },
  declining: {
    labelKey: 'productInsight.trendDeclining',
    icon: TrendingDown,
    badge: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  },
  stable: {
    labelKey: 'productInsight.trendStable',
    icon: Minus,
    badge: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  },
};

const SEVERITY_BANNER = {
  low: 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-900/20 dark:border-amber-800/40 dark:text-amber-400',
  medium: 'bg-orange-50 border-orange-200 text-orange-700 dark:bg-orange-900/20 dark:border-orange-800/40 dark:text-orange-400',
  high: 'bg-red-50 border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-800/40 dark:text-red-400',
};

const SHRINKAGE_BANNER = 'bg-purple-50 border-purple-200 text-purple-700 dark:bg-purple-900/20 dark:border-purple-800/40 dark:text-purple-400';

// Builds the "why you're seeing this" banner. Server alerts (anomaly/shrinkage) already carry a
// good message with the right numbers baked in — reuse it verbatim so the modal never says
// something different from what the bell dropdown showed. The two client-only types have no
// server message, so their copy is built from `detail` here.
function describeAlert(alertContext, t) {
  if (!alertContext) return null;
  const { type, severity, message, detail = {} } = alertContext;

  if (type === 'low_stock') {
    return {
      Icon: AlertTriangle,
      bannerClass: SEVERITY_BANNER.low,
      title: t('productInsight.lowStockTitle'),
      description: t('productInsight.lowStockDesc', { stock: detail.stock, threshold: detail.threshold }),
    };
  }
  if (type === 'dead_stock') {
    return {
      Icon: Clock,
      bannerClass: SEVERITY_BANNER.medium,
      title: t('productInsight.deadStockTitle'),
      description: t('productInsight.deadStockDesc', { days: detail.daysUnsold }),
    };
  }
  if (type === 'shrinkage') {
    return {
      Icon: ShieldAlert,
      bannerClass: SHRINKAGE_BANNER,
      title: t('productInsight.shrinkageTitle'),
      description: message,
    };
  }
  if (type === 'anomaly_spike') {
    return { Icon: TrendingUp, bannerClass: SEVERITY_BANNER[severity] || SEVERITY_BANNER.low, title: t('productInsight.anomalySpikeTitle'), description: message };
  }
  if (type === 'anomaly_drop') {
    return { Icon: TrendingDown, bannerClass: SEVERITY_BANNER[severity] || SEVERITY_BANNER.low, title: t('productInsight.anomalyDropTitle'), description: message };
  }
  return null;
}

export default function ProductInsightModal({ sku, alertContext, onClose }) {
  const onBackdropMouseDown = useModalDismiss(onClose, true);
  const { t } = useTranslation('modals');
  const [data, setData] = React.useState(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [activityLogs, setActivityLogs] = React.useState([]);
  const [activityLoading, setActivityLoading] = React.useState(true);

  React.useEffect(() => {
    if (!sku) return;
    setLoading(true);
    setError('');
    setData(null);
    getProductForecast(sku)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));

    setActivityLoading(true);
    getActivityLogsForSku(sku, 8)
      .then((logs) => setActivityLogs(logs.map(mapLogFromApi)))
      .catch(() => setActivityLogs([]))
      .finally(() => setActivityLoading(false));
  }, [sku]);

  if (!sku) return null;

  // AI-down (or no-sales-history) responses carry forecastAvailable: false and null
  // trend/pctChange — stock data and the static-fallback recommendation still render, with a
  // note explaining the degraded state instead of a forecast. A fallback recommendation on an
  // otherwise AI-up response gets its own note. Older responses without the flag count as
  // forecast-available.
  const forecastUnavailable = data?.forecastAvailable === false;
  const fallbackNoteKey = !data
    ? null
    : forecastUnavailable
      ? (data.forecastUnavailableReason === 'no_sales_data'
        ? 'productInsight.noSalesForecastNote'
        : 'productInsight.forecastUnavailableNote')
      : data.recommendation?.usedFallback
        ? 'productInsight.recommendationFallbackNote'
        : null;
  const trendInfo = data?.trend ? TREND_STYLES[data.trend] || TREND_STYLES.stable : null;
  // Localized forecast-vs-forecast wording (the backend message is English-only). The
  // percentage compares next week's forecast to last week's forecast, not actual demand.
  const forecastMessage = data && !forecastUnavailable && !data.recommendation?.usedFallback && data.pctChange !== null
    ? t(
        data.pctChange === 0
          ? 'productInsight.forecastUnchanged'
          : data.pctChange > 0
            ? 'productInsight.forecastAbove'
            : data.trend === 'declining'
              ? 'productInsight.forecastBelowOnly'
              : 'productInsight.forecastBelow',
        {
          pct: Math.abs(data.pctChange),
          qty: data.recommendation.recommendedQty,
          days: data.recommendation.leadTimeDays,
        },
      )
    : null;
  // Chart period names arrive from the API as "Week N" / "Month N" — localize for display.
  const chartData = data?.chart?.map((point) => {
    const match = /^(Week|Month) (\d+)$/.exec(point.name);
    return match
      ? { ...point, name: t(match[1] === 'Week' ? 'productInsight.weekLabel' : 'productInsight.monthLabel', { n: match[2] }) }
      : point;
  });
  const TrendIcon = trendInfo?.icon;
  const hasChartData = data?.chart?.some((point) => point.actual !== null || point.predicted !== null);
  const alertInfo = describeAlert(alertContext, t);
  const AlertIcon = alertInfo?.Icon;

  return (
    <div onMouseDown={onBackdropMouseDown} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <PackageSearch size={20} className="text-[#1e3a8a] dark:text-blue-400" />
            {data ? `${data.img} ${data.name}` : t('productInsight.defaultTitle')}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {alertInfo && (
          <div className={`flex items-start gap-3 px-5 py-4 border-b ${alertInfo.bannerClass}`}>
            <AlertIcon size={18} className="shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold">{alertInfo.title}</p>
              <p className="text-sm opacity-90">{alertInfo.description}</p>
            </div>
          </div>
        )}

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-5">
          {loading && (
            <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-10">{t('productInsight.loadingForecast')}</p>
          )}
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 text-center py-10">{t('productInsight.loadForecastError', { error })}</p>
          )}

          {data && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">{t('productInsight.skuLabel')}</p>
                  <p className="text-sm font-mono font-bold text-slate-800 dark:text-slate-200">{data.sku}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">{t('productInsight.categoryLabel')}</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{data.category}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">{t('productInsight.currentStockLabel')}</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{data.stock} <span className="text-slate-400 dark:text-slate-500 font-normal">{t('productInsight.thresholdAbbr', { threshold: data.threshold })}</span></p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">{t('productInsight.priceLabel')}</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">₪{Number(data.price).toFixed(2)}</p>
                </div>
              </div>

              {fallbackNoteKey && (
                <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${SEVERITY_BANNER.low}`}>
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <p className="text-sm">{t(fallbackNoteKey)}</p>
                </div>
              )}

              {trendInfo && data.pctChange !== null && (
                <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-900/50 rounded-xl p-4">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${trendInfo.badge}`}>
                      <TrendIcon size={14} /> {t(trendInfo.labelKey)}
                    </span>
                    <span className="text-sm font-bold text-slate-600 dark:text-slate-300">
                      {data.pctChange > 0 ? '+' : ''}{data.pctChange}%
                    </span>
                  </div>
                  {data.daysOfStockLeft !== null && (
                    <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-semibold">
                      <Clock size={13} /> {t('productInsight.daysOfStockLeft', { days: data.daysOfStockLeft })}
                    </span>
                  )}
                </div>
              )}

              {hasChartData && (
              <div style={{ height: '160px', width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} width={30} />
                    <Tooltip
                      formatter={(value, name) => [t('productInsight.unitsValue', { value }), name === 'actual' ? t('productInsight.actualLabel') : t('productInsight.aiForecastLabel')]}
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.1)', fontSize: '12px' }}
                    />
                    <Legend verticalAlign="top" align="right" iconType="plainline" wrapperStyle={{ fontSize: '11px', paddingBottom: '4px' }}
                      formatter={(value) => value === 'actual' ? t('productInsight.actualLabel') : t('productInsight.aiForecastLabel')} />
                    <Area type="monotone" dataKey="actual" stroke="#3b82f6" strokeWidth={3} fill="rgba(59, 130, 246, 0.05)" isAnimationActive={false} />
                    {!forecastUnavailable && (
                      <Area type="monotone" dataKey="predicted" stroke="#f97316" strokeWidth={2} strokeDasharray="8 8" fill="transparent" isAnimationActive={false} />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              )}

              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40 rounded-xl p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 mb-1">{t(data.recommendation.usedFallback ? 'productInsight.fallbackRecommendationLabel' : 'productInsight.aiRecommendationLabel')}</p>
                <p className="text-sm text-slate-700 dark:text-slate-200">{forecastMessage ?? data.recommendation.message}</p>
                {data.recommendation.explanation?.summary && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 pt-2 border-t border-blue-100 dark:border-blue-800/40">
                    {data.recommendation.explanation.summary}
                  </p>
                )}
              </div>
            </>
          )}

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2 flex items-center gap-1.5">
              <History size={13} /> {t('productInsight.recentActivityLabel')}
            </p>
            {activityLoading && (
              <p className="text-sm text-slate-400 dark:text-slate-500 py-2">{t('productInsight.loadingActivity')}</p>
            )}
            {!activityLoading && activityLogs.length === 0 && (
              <p className="text-sm text-slate-400 dark:text-slate-500 py-2">{t('productInsight.noActivity')}</p>
            )}
            {!activityLoading && activityLogs.length > 0 && (
              <div className="flex flex-col gap-2">
                {activityLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 ${log.actionColor}`}>
                        {log.action}
                      </span>
                      <span className="text-xs text-slate-400 dark:text-slate-500 truncate">{log.timestamp} &middot; {log.user}</span>
                    </div>
                    <span className={`px-2 py-1 rounded-md text-xs font-black shrink-0 ${log.changeColor}`}>
                      {log.change}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
