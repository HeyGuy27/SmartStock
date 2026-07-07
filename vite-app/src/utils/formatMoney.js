// The one shared USD/ILS money formatter, replacing 7 near-duplicate implementations that used
// to each hardcode their own *3.6 conversion. exchangeRate is the live USD->ILS rate fetched by
// the backend (see backend/lib/exchangeRate.js) and threaded down via appSettings.
// exchangeRateUsdToIls — falls back to a reasonable static guess only for the brief moment
// before that first settings fetch resolves.
const FALLBACK_RATE = 3.0;

export function formatMoney(value, currency, exchangeRate) {
  const amount = Number(value) || 0;
  if (currency === 'ILS') {
    const rate = exchangeRate || FALLBACK_RATE;
    return `₪${Math.round(amount * rate).toLocaleString()}`;
  }
  return `$${Math.round(amount).toLocaleString()}`;
}

// For call sites that need the raw converted number rather than a formatted "$"/"₪" string
// (e.g. chart axis/tooltip values that add their own "k"/"M" suffix afterward).
export function convertToDisplayCurrency(value, currency, exchangeRate) {
  if (currency !== 'ILS') return value;
  return value * (exchangeRate || FALLBACK_RATE);
}
