// The one shared ILS/USD money formatter. Stored prices/revenue are in ILS (the seed catalog is
// priced in shekels — e.g. a tablet at 3200), so ILS display is the raw amount and USD display
// divides by the live USD->ILS rate fetched by the backend (see backend/lib/exchangeRate.js)
// and threaded down via appSettings.
// exchangeRateUsdToIls — falls back to a reasonable static guess only for the brief moment
// before that first settings fetch resolves.
const FALLBACK_RATE = 3.0;

export function formatMoney(value, currency, exchangeRate, decimals = 0) {
  const amount = Number(value) || 0;
  const opts = { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
  if (currency === 'ILS') {
    return `₪${amount.toLocaleString(undefined, opts)}`;
  }
  const rate = exchangeRate || FALLBACK_RATE;
  return `$${(amount / rate).toLocaleString(undefined, opts)}`;
}

// For call sites that need the raw converted number rather than a formatted "$"/"₪" string
// (e.g. chart axis/tooltip values that add their own "k"/"M" suffix afterward).
export function convertToDisplayCurrency(value, currency, exchangeRate) {
  if (currency === 'ILS') return value;
  return value / (exchangeRate || FALLBACK_RATE);
}
