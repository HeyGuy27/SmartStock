// Wording for the per-product forecast recommendation. The trend percentage compares the
// model's own next-week forecast against its forecast for the current week (forecast vs
// forecast, see routes/forecast.js) — the copy must say exactly that, not imply demand itself
// moved, or readers compare it against the actual-sales line on the chart and see a contradiction.
export function forecastComparisonPhrase(pctChange) {
  if (pctChange === 0) return "Next week's forecast is unchanged from last week's forecast";
  const direction = pctChange > 0 ? 'above' : 'below';
  return `Next week's forecast is ${Math.abs(pctChange)}% ${direction} last week's forecast`;
}

export function buildForecastMessage({ pctChange, trend, recommendedQty, leadTimeDays, usedFallback }) {
  if (usedFallback) {
    return `AI forecast temporarily unavailable — showing the standard restock amount of ${recommendedQty} units.`;
  }
  const comparison = forecastComparisonPhrase(pctChange);
  const ordering = trend === 'declining'
    ? `The model recommends ordering only ${recommendedQty} units to cover the next ${leadTimeDays} days of lead time, avoiding excess stock.`
    : `The model recommends ordering ${recommendedQty} units to cover the next ${leadTimeDays} days of lead time.`;
  return `${comparison}. ${ordering}`;
}
