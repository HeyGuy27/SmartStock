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
import { useTranslation } from 'react-i18next';
import useIsDark from '../hooks/useIsDark';

// Turnover ratio (unitless, ~0-15) and DSI (days, ~0-400+) don't share a Y-axis scale the way
// revenue/profit do, so this uses a dual-axis layout: turnover as bars on the left axis, DSI as
// a line on the right axis — rather than adapting RevenueProfitBarChart, which hardcodes a single
// dollar-formatted axis shared by two same-unit bars.
export default function TurnoverDsiChart({ data, xKey, height = 350 }) {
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
          <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 12 }} label={{ value: t('turnoverDsi.turnoverAxisLabel'), angle: -90, position: 'insideLeft', fill: tickFill, fontSize: 11 }} />
          <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fill: tickFill, fontSize: 12 }} label={{ value: t('turnoverDsi.dsiAxisLabel'), angle: 90, position: 'insideRight', fill: tickFill, fontSize: 11 }} />
          <Tooltip
            contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', backgroundColor: isDark ? '#1e293b' : '#ffffff', color: isDark ? '#e2e8f0' : '#232633' }} labelStyle={{ color: isDark ? '#e2e8f0' : '#232633' }}
            formatter={(value, name) => {
              if (value == null) return [t('turnoverDsi.noData'), name];
              return name === 'turnoverRatio' ? [`${value}×`, t('turnoverDsi.turnover')] : [t('turnoverDsi.dsiValue', { value }), t('turnoverDsi.dsi')];
            }}
          />
          <Bar yAxisId="left" dataKey="turnoverRatio" name="turnoverRatio" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
          <Line yAxisId="right" type="monotone" dataKey="dsi" name="dsi" stroke="#f97316" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} connectNulls={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
