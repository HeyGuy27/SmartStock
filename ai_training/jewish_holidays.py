"""
Shared Jewish-holiday + Black Friday/Cyber Monday demand-window logic, used by both the
synthetic/simulated demand generators (generate_data.py, backend/simulation.js's JS
equivalent) and the AI model's feature engineering (train_model.py, ai-service/main.py).

Real Israeli retail sees its biggest seasonal spikes around Passover (pre-holiday cleaning/
food/clothes shopping — arguably the single biggest retail season), Rosh Hashanah (new-year
shopping), and Hanukkah (gift-buying) — none of which fall on fixed Gregorian dates since the
Hebrew calendar is lunisolar. Uses pyluach for genuine Hebrew<->Gregorian conversion rather
than a hardcoded date table, so this stays correct for any year, including far-future
simulated dates.

Window/multiplier choices below are reasonable judgment calls (not sourced benchmarks like
the return-rate table in simulation.js) — the spike is modeled as concentrated in the days
BEFORE + during each holiday, since that's when real retail shopping actually happens.
"""
from datetime import date, timedelta
from pyluach import dates as hdates

# (hebrew_month, hebrew_day, duration_days, lead_days, multiplier)
# Hebrew months are Nisan-numbered (Nisan=1 ... Kislev=9), stable across leap years since Adar
# (the month that doubles in leap years) comes after all three of these.
PASSOVER = (1, 15, 7, 10, 1.8)        # 15-21 Nisan (7-day Israeli observance) + 10-day lead-in
ROSH_HASHANAH = (7, 1, 2, 7, 1.6)     # 1-2 Tishrei + 7-day lead-in
HANUKKAH = (9, 25, 8, 3, 1.6)         # 25 Kislev, 8 days, + 3-day lead-in

GENERAL_HOLIDAY_SEASON_MULTIPLIER = 1.2   # Nov 15 - Dec 31, excluding the Black Friday window
BLACK_FRIDAY_MULTIPLIER = 2.2             # Thu-Mon around the 4th Thursday of November


def _window_contains(g: date, hebrew_month: int, hebrew_day: int, duration_days: int, lead_days: int) -> bool:
    """Checks the Hebrew years spanning g's Gregorian year +/- 1 to safely catch dates near
    the Hebrew/Gregorian year boundary (Rosh Hashanah/Hanukkah fall in the back half of the
    Gregorian year, Passover in the front half)."""
    base_hy = hdates.GregorianDate(g.year, g.month, g.day).to_heb().year
    for hy in (base_hy - 1, base_hy, base_hy + 1):
        try:
            holiday_start = hdates.HebrewDate(hy, hebrew_month, hebrew_day).to_pydate()
        except ValueError:
            continue
        window_start = holiday_start - timedelta(days=lead_days)
        window_end = holiday_start + timedelta(days=duration_days - 1)
        if window_start <= g <= window_end:
            return True
    return False


def is_passover_window(g: date) -> bool:
    return _window_contains(g, *PASSOVER[:4])


def is_rosh_hashanah_window(g: date) -> bool:
    return _window_contains(g, *ROSH_HASHANAH[:4])


def is_hanukkah_window(g: date) -> bool:
    return _window_contains(g, *HANUKKAH[:4])


def _thanksgiving(g: date) -> date:
    """4th Thursday of November for g's year — the window's start (Black Friday is the day
    after this, Cyber Monday is 4 days after)."""
    d = date(g.year, 11, 1)
    thursdays = [d + timedelta(days=i) for i in range((date(g.year, 11, 30) - d).days + 1) if (d + timedelta(days=i)).weekday() == 3]
    return thursdays[3]


def is_black_friday_window(g: date) -> bool:
    window_start = _thanksgiving(g)
    return window_start <= g <= window_start + timedelta(days=4)  # Thu-Fri-Sat-Sun-Mon (Cyber Monday)


def is_general_holiday_season(g: date) -> bool:
    """Residual Nov 15 - Dec 31 bump, excluding the sharper Black Friday window."""
    in_range = (g.month == 11 and g.day >= 15) or g.month == 12
    return in_range and not is_black_friday_window(g)


def holiday_flags(g: date) -> dict:
    """All binary ML feature flags for a given date."""
    return {
        'is_passover_window': int(is_passover_window(g)),
        'is_rosh_hashanah_window': int(is_rosh_hashanah_window(g)),
        'is_hanukkah_window': int(is_hanukkah_window(g)),
        'is_black_friday_window': int(is_black_friday_window(g)),
        'is_holiday_season': int(is_general_holiday_season(g)),
    }


def demand_multiplier(g: date) -> float:
    """The single multiplier to apply to expected demand for this date — the MAX of every
    applicable window rather than stacking them, so overlapping windows (e.g. some years'
    Hanukkah falls inside the general Nov/Dec season) don't compound into an unrealistic
    multiplier."""
    candidates = [1.0]
    if is_passover_window(g):
        candidates.append(PASSOVER[4])
    if is_rosh_hashanah_window(g):
        candidates.append(ROSH_HASHANAH[4])
    if is_hanukkah_window(g):
        candidates.append(HANUKKAH[4])
    if is_black_friday_window(g):
        candidates.append(BLACK_FRIDAY_MULTIPLIER)
    elif is_general_holiday_season(g):
        candidates.append(GENERAL_HOLIDAY_SEASON_MULTIPLIER)
    return max(candidates)
