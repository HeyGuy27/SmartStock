import { describe, it, expect } from 'vitest';
import { buildForecastMessage, forecastComparisonPhrase } from '../../lib/forecastWording.js';

// The percentage compares forecast vs forecast (next week vs this week), so the copy must
// name both forecasts explicitly — "demand is trending up (+3.1% vs ...)" read as a claim
// about actual demand and contradicted the chart's actual-sales line.
describe('forecastWording', () => {
  it('rising: next week forecast above last week forecast', () => {
    const msg = buildForecastMessage({ pctChange: 18.2, trend: 'rising', recommendedQty: 28, leadTimeDays: 10, usedFallback: false });
    expect(msg).toBe("Next week's forecast is 18.2% above last week's forecast. The model recommends ordering 28 units to cover the next 10 days of lead time.");
  });

  it('falling: next week forecast below last week forecast, ordering only', () => {
    const msg = buildForecastMessage({ pctChange: -25, trend: 'declining', recommendedQty: 4, leadTimeDays: 10, usedFallback: false });
    expect(msg).toBe("Next week's forecast is 25% below last week's forecast. The model recommends ordering only 4 units to cover the next 10 days of lead time, avoiding excess stock.");
  });

  it('zero: forecast unchanged', () => {
    const msg = buildForecastMessage({ pctChange: 0, trend: 'stable', recommendedQty: 8, leadTimeDays: 10, usedFallback: false });
    expect(msg).toBe("Next week's forecast is unchanged from last week's forecast. The model recommends ordering 8 units to cover the next 10 days of lead time.");
  });

  it('small stable move still states direction without a demand claim', () => {
    expect(forecastComparisonPhrase(3.1)).toBe("Next week's forecast is 3.1% above last week's forecast");
    expect(forecastComparisonPhrase(-3.1)).toBe("Next week's forecast is 3.1% below last week's forecast");
  });

  it('fallback message unchanged', () => {
    const msg = buildForecastMessage({ pctChange: 50, trend: 'rising', recommendedQty: 12, leadTimeDays: 7, usedFallback: true });
    expect(msg).toBe('AI forecast temporarily unavailable — showing the standard restock amount of 12 units.');
  });
});
