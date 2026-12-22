import React from 'react';
import {
  ComposedChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { useTranslation } from 'react-i18next';
import useIsDark from '../hooks/useIsDark';

export default function RevenueProfitBarChart({ data, xKey, formatMoney, height = 350 }) {
  const { t } = useTranslation('charts');
  const isDark = useIsDark();
  const gridStroke = isDark ? '#334155' : '#f1f5f9';
  const tickFill = isDark ? '#94a3b8' : '#94a3b8';
  return (
    <div dir="ltr" style={{ height }} className="w-full mt-4">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
          <XAxis dataKey={xKey} axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 12 }} dy={10} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 12 }} tickFormatter={(val) => val >= 1000000 ? `$${(val / 1000000).toFixed(1)}M` : `$${(val / 1000).toFixed(0)}k`} />
          <Tooltip
            contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', backgroundColor: isDark ? '#1e293b' : '#ffffff', color: isDark ? '#e2e8f0' : '#232633' }} labelStyle={{ color: isDark ? '#e2e8f0' : '#232633' }}
            formatter={(value) => formatMoney(value)}
          />
          <Bar dataKey="revenue" name={t('revenueProfit.revenue')} fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
          <Bar dataKey="profit" name={t('revenueProfit.estimatedProfit')} fill="#14b8a6" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
