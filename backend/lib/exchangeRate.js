// Live USD->ILS exchange rate, replacing the old hardcoded *3.6 that used to be duplicated across
// several frontend formatMoney functions. Cached in app_settings for 24h so the app isn't hitting
// the external API on every page load — exchange rates don't move fast enough to need more than
// that for a dashboard like this one.
import db from '../db/connection.js';

const RATE_API_URL = 'https://open.er-api.com/v6/latest/USD';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FALLBACK_RATE = 3.0; // only used if there's no cached rate yet AND the live fetch fails

function withTimeout(promise, timeoutMs) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Exchange rate fetch timed out')), timeoutMs)),
  ]);
}

async function fetchLiveRate() {
  const res = await withTimeout(fetch(RATE_API_URL), 3000);
  if (!res.ok) throw new Error(`Exchange rate API returned ${res.status}`);
  const data = await res.json();
  const rate = data?.rates?.ILS;
  if (typeof rate !== 'number') throw new Error('Exchange rate API response missing rates.ILS');
  return rate;
}

// Returns the current USD->ILS rate, refreshing from the live API if the cached value is missing
// or older than 24h. Never throws — falls back to the last cached value, or a static default if
// there's no cache at all yet, so a slow/unreachable rate API never breaks the settings endpoint.
export async function getUsdToIlsRate() {
  const row = db.prepare('SELECT exchange_rate_usd_ils, exchange_rate_updated_at FROM app_settings WHERE id = 1').get();
  const cachedRate = row?.exchange_rate_usd_ils ?? null;
  const cachedAt = row?.exchange_rate_updated_at ? new Date(row.exchange_rate_updated_at).getTime() : 0;
  const isStale = Date.now() - cachedAt > CACHE_TTL_MS;

  if (cachedRate != null && !isStale) {
    return cachedRate;
  }

  try {
    const rate = await fetchLiveRate();
    db.prepare('UPDATE app_settings SET exchange_rate_usd_ils = ?, exchange_rate_updated_at = ? WHERE id = 1')
      .run(rate, new Date().toISOString());
    return rate;
  } catch (err) {
    console.error('Exchange rate fetch failed, using fallback:', err.message);
    return cachedRate ?? FALLBACK_RATE;
  }
}
