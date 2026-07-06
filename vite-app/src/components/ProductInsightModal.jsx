import React from 'react';
import { X, TrendingUp, TrendingDown, Minus, PackageSearch, Clock } from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { getProductForecast } from '../api';

const TREND_STYLES = {
  rising: {
    label: 'Rising demand',
    icon: TrendingUp,
    badge: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  },
  declining: {
    label: 'Declining demand',
    icon: TrendingDown,
    badge: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  },
  stable: {
    label: 'Stable demand',
    icon: Minus,
    badge: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  },
};

export default function ProductInsightModal({ sku, onClose }) {
  const [data, setData] = React.useState(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!sku) return;
    setLoading(true);
    setError('');
    setData(null);
    getProductForecast(sku)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [sku]);

  if (!sku) return null;

  const trendInfo = data ? TREND_STYLES[data.trend] || TREND_STYLES.stable : null;
  const TrendIcon = trendInfo?.icon;

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <PackageSearch size={20} className="text-[#1e3a8a] dark:text-blue-400" />
            {data ? `${data.img} ${data.name}` : 'Product Insight'}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-5">
          {loading && (
            <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-10">Loading AI forecast…</p>
          )}
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 text-center py-10">Could not load forecast: {error}</p>
          )}

          {data && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">SKU</p>
                  <p className="text-sm font-mono font-bold text-slate-800 dark:text-slate-200">{data.sku}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">Category</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{data.category}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">Current Stock</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{data.stock} <span className="text-slate-400 dark:text-slate-500 font-normal">/ TH {data.threshold}</span></p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">Price</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">${Number(data.price).toFixed(2)}</p>
                </div>
              </div>

              <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-900/50 rounded-xl p-4">
                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${trendInfo.badge}`}>
                    <TrendIcon size={14} /> {trendInfo.label}
                  </span>
                  <span className="text-sm font-bold text-slate-600 dark:text-slate-300">
                    {data.pctChange > 0 ? '+' : ''}{data.pctChange}%
                  </span>
                </div>
                {data.daysOfStockLeft !== null && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-semibold">
                    <Clock size={13} /> ~{data.daysOfStockLeft} days of stock left
                  </span>
                )}
              </div>

              <div style={{ height: '160px', width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.chart}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} width={30} />
                    <Tooltip
                      formatter={(value, name) => [`${value} units`, name === 'actual' ? 'Actual' : 'AI Forecast']}
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.1)', fontSize: '12px' }}
                    />
                    <Area type="monotone" dataKey="actual" stroke="#3b82f6" strokeWidth={3} fill="rgba(59, 130, 246, 0.05)" isAnimationActive={false} />
                    <Area type="monotone" dataKey="predicted" stroke="#f97316" strokeWidth={2} strokeDasharray="8 8" fill="transparent" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40 rounded-xl p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 mb-1">AI Restock Recommendation</p>
                <p className="text-sm text-slate-700 dark:text-slate-200">{data.recommendation.message}</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
