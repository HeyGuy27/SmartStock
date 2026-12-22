// Shared Jewish-holiday + Black Friday/Cyber Monday demand-window logic for the live store
// simulator. Mirrors ai_training/jewish_holidays.py exactly (same windows/multipliers) so the
// live simulator and the AI model's training-data generation stay consistent — both use a
// genuine Hebrew<->Gregorian calendar library rather than a hardcoded date table, so this stays
// correct for any year, including the simulator's far-future dates.
//
// Window/multiplier choices are reasonable judgment calls, not sourced benchmarks: real Israeli
// retail sees its biggest seasonal spikes around Passover (pre-holiday cleaning/food/clothes
// shopping), Rosh Hashanah (new-year shopping), and Hanukkah (gift-buying) — modeled as
// concentrated in the days BEFORE + during each holiday.
import { HDate, months } from '@hebcal/core';

const PASSOVER = { month: months.NISAN, day: 15, durationDays: 7, leadDays: 10, multiplier: 1.8 };
const ROSH_HASHANAH = { month: months.TISHREI, day: 1, durationDays: 2, leadDays: 7, multiplier: 1.6 };
const HANUKKAH = { month: months.KISLEV, day: 25, durationDays: 8, leadDays: 3, multiplier: 1.6 };

const GENERAL_HOLIDAY_SEASON_MULTIPLIER = 1.2; // Nov 15 - Dec 31, excluding the Black Friday window
const BLACK_FRIDAY_MULTIPLIER = 2.2; // Thu-Mon around the 4th Thursday of November

function dateOffset(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Three-arg local Date constructor is the timezone-safe way to build a calendar-only date —
// paired with local getters below, this round-trips correctly regardless of runtime TZ (verified:
// identical results under TZ=Asia/Jerusalem, America/New_York, and UTC).
function localDateFromYmd(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function ymdLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hebrewYearFor(dateStr) {
  return new HDate(localDateFromYmd(dateStr)).getFullYear();
}

function inWindow(dateStr, { month, day, durationDays, leadDays }) {
  const baseHy = hebrewYearFor(dateStr);
  for (const hy of [baseHy - 1, baseHy, baseHy + 1]) {
    let holidayStart;
    try {
      holidayStart = ymdLocal(new HDate(day, month, hy).greg());
    } catch {
      continue;
    }
    const windowStart = dateOffset(holidayStart, -leadDays);
    const windowEnd = dateOffset(holidayStart, durationDays - 1);
    if (windowStart <= dateStr && dateStr <= windowEnd) return true;
  }
  return false;
}

export function isPassoverWindow(dateStr) {
  return inWindow(dateStr, PASSOVER);
}

export function isRoshHashanahWindow(dateStr) {
  return inWindow(dateStr, ROSH_HASHANAH);
}

export function isHanukkahWindow(dateStr) {
  return inWindow(dateStr, HANUKKAH);
}

function thanksgiving(dateStr) {
  const year = Number(dateStr.slice(0, 4));
  let cursor = `${year}-11-01`;
  const thursdays = [];
  for (let i = 0; i < 30; i++) {
    const d = new Date(`${cursor}T00:00:00Z`);
    if (d.getUTCDay() === 4) thursdays.push(cursor);
    cursor = dateOffset(cursor, 1);
  }
  return thursdays[3];
}

export function isBlackFridayWindow(dateStr) {
  const windowStart = thanksgiving(dateStr);
  const windowEnd = dateOffset(windowStart, 4); // Thu-Fri-Sat-Sun-Mon (Cyber Monday)
  return windowStart <= dateStr && dateStr <= windowEnd;
}

export function isGeneralHolidaySeason(dateStr) {
  const month = Number(dateStr.slice(5, 7));
  const day = Number(dateStr.slice(8, 10));
  const inRange = (month === 11 && day >= 15) || month === 12;
  return inRange && !isBlackFridayWindow(dateStr);
}

// The single multiplier to apply to expected demand for a date — the MAX of every applicable
// window rather than stacking them, so overlapping windows (e.g. some years' Hanukkah falls
// inside the general Nov/Dec season) don't compound into an unrealistic multiplier.
export function getHolidayMultiplier(dateStr) {
  const candidates = [1.0];
  if (isPassoverWindow(dateStr)) candidates.push(PASSOVER.multiplier);
  if (isRoshHashanahWindow(dateStr)) candidates.push(ROSH_HASHANAH.multiplier);
  if (isHanukkahWindow(dateStr)) candidates.push(HANUKKAH.multiplier);
  if (isBlackFridayWindow(dateStr)) {
    candidates.push(BLACK_FRIDAY_MULTIPLIER);
  } else if (isGeneralHolidaySeason(dateStr)) {
    candidates.push(GENERAL_HOLIDAY_SEASON_MULTIPLIER);
  }
  return Math.max(...candidates);
}
