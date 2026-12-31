"""Evaluate the SmartStock XGBoost demand model against simple baselines.

Why this exists: train_model.py reports a single MAE with nothing to compare it
to, so there was no way to tell whether the model beats "same as last week".
This script trains the exact same model (same features, same hyperparameters)
on the first 80% of the historical data by date and scores it on the last 20%
against three baselines a planner could use without any ML:

  1. lag_7            -- units sold on the same weekday last week
  2. rolling_mean_14  -- mean daily sales over the previous 14 days
  3. sku_train_mean   -- the SKU's average daily sales over the training period

Data source: smartstock_historical_data.csv (the reproducible snapshot).
train_model.py itself trains from the live SQLite DB, whose contents depend on
whatever the simulator has generated; the CSV has the same columns the model
uses, so feature engineering below mirrors train_model.py step for step.
Keep the two in sync if features change.

Methodology notes:
  - Time-based split only (no shuffling): the test period is strictly after
    the training period, like forecasting the future from the past.
  - Lag/rolling features are shifted, so a row never sees its own day or later.
  - XGBoost predictions are clipped at 0, matching ai-service/main.py /predict.
  - A 3-fold expanding-window backtest (train up to 70/80/90% of the timeline,
    test on the next 10% each time) checks the single split isn't a fluke.

Run:  python evaluate_model.py
Deps: same as ai-service/requirements.txt (pandas, numpy, xgboost,
      scikit-learn, pyluach).
"""
import os

import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.preprocessing import LabelEncoder

from jewish_holidays import holiday_flags

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_PATH = os.path.join(BASE_DIR, 'smartstock_historical_data.csv')

# Identical to train_model.py.
FEATURES = [
    'sku_encoded', 'cat_encoded', 'price', 'is_weekend', 'is_promotion',
    'is_passover_window', 'is_rosh_hashanah_window', 'is_hanukkah_window',
    'is_black_friday_window', 'is_holiday_season',
    'year', 'month', 'day', 'dayofweek', 'lag_7', 'rolling_mean_14', 'rolling_mean_28',
]
MODEL_PARAMS = dict(n_estimators=150, learning_rate=0.08, max_depth=6, random_state=42)

METHODS = ['xgboost', 'lag_7', 'rolling_mean_14', 'sku_train_mean']
LABELS = {
    'xgboost': 'XGBoost (model)',
    'lag_7': 'Baseline: lag_7',
    'rolling_mean_14': 'Baseline: rolling_mean_14',
    'sku_train_mean': 'Baseline: per-SKU train mean',
}


def load_features():
    """Load the CSV and build features exactly as train_model.py does from the DB."""
    df = pd.read_csv(CSV_PATH, parse_dates=['date'])
    df['year'] = df['date'].dt.year
    df['month'] = df['date'].dt.month
    df['day'] = df['date'].dt.day
    df['dayofweek'] = df['date'].dt.dayofweek
    flags = df['date'].dt.date.apply(holiday_flags).apply(pd.Series)
    df = pd.concat([df, flags], axis=1)

    # Encoders only map identities to ints (no target information), so fitting
    # them on the full frame matches train_model.py and leaks nothing.
    df['sku_encoded'] = LabelEncoder().fit_transform(df['sku_id'])
    df['cat_encoded'] = LabelEncoder().fit_transform(df['category'])

    df = df.sort_values(['sku_id', 'date']).reset_index(drop=True)
    grouped = df.groupby('sku_id')['units_sold']
    df['lag_7'] = grouped.transform(lambda s: s.shift(7))
    df['rolling_mean_14'] = grouped.transform(lambda s: s.shift(1).rolling(14).mean())
    df['rolling_mean_28'] = grouped.transform(lambda s: s.shift(1).rolling(28).mean())

    df = df.dropna(subset=['lag_7', 'rolling_mean_14', 'rolling_mean_28']).reset_index(drop=True)
    return df.sort_values('date').reset_index(drop=True)


def predict_all(train, test):
    """Train XGBoost on `train`, return {method: predictions for `test`}."""
    model = xgb.XGBRegressor(**MODEL_PARAMS)
    model.fit(train[FEATURES], train['units_sold'])
    # Production-consistent scoring: the live system forecasts with
    # is_promotion=0 because flash promotions are random same-day events,
    # unknown in advance. Scoring with the true flag would flatter the model.
    test = test.assign(is_promotion=0)
    sku_mean = train.groupby('sku_id')['units_sold'].mean()
    return {
        'xgboost': np.clip(model.predict(test[FEATURES]), 0, None),
        'lag_7': test['lag_7'].to_numpy(dtype=float),
        'rolling_mean_14': test['rolling_mean_14'].to_numpy(dtype=float),
        'sku_train_mean': test['sku_id'].map(sku_mean).to_numpy(dtype=float),
    }


def metrics(y_true, y_pred):
    err = np.asarray(y_true, dtype=float) - np.asarray(y_pred, dtype=float)
    return {
        'MAE': float(np.mean(np.abs(err))),
        'RMSE': float(np.sqrt(np.mean(err ** 2))),
        # Weighted absolute percentage error: total absolute error over total
        # actual units. Unlike MAPE it doesn't explode on zero-sales days.
        'WAPE': float(np.sum(np.abs(err)) / np.sum(np.abs(y_true)) * 100),
    }


def score(train, test):
    preds = predict_all(train, test)
    return {m: metrics(test['units_sold'], preds[m]) for m in METHODS}, preds


def print_table(title, rows):
    print(f"\n{title}")
    print(f"{'Method':<34}{'MAE':>8}{'RMSE':>8}{'WAPE %':>9}")
    print('-' * 59)
    for method in METHODS:
        r = rows[method]
        print(f"{LABELS[method]:<34}{r['MAE']:>8.3f}{r['RMSE']:>8.3f}{r['WAPE']:>9.2f}")


def main():
    df = load_features()
    split = int(len(df) * 0.8)
    train, test = df.iloc[:split], df.iloc[split:]

    print("SmartStock model evaluation")
    print(f"Data: {len(df):,} rows after feature warm-up, {df['sku_id'].nunique()} SKUs, "
          f"{df['category'].nunique()} categories, "
          f"{df['date'].min().date()} to {df['date'].max().date()}")
    print(f"Train: {len(train):,} rows ({train['date'].min().date()} to {train['date'].max().date()})")
    print(f"Test:  {len(test):,} rows ({test['date'].min().date()} to {test['date'].max().date()}), "
          f"mean actual sales {test['units_sold'].mean():.2f} units/day/SKU")
    if 'is_stockout' in test:
        print(f"Stockout rows in test: {test['is_stockout'].mean() * 100:.1f}% "
              f"(sales capped by empty shelves, not true demand)")

    results, preds = score(train, test)
    print_table("Overall (last 20% by date)", results)

    best_baseline = min((m for m in METHODS if m != 'xgboost'), key=lambda m: results[m]['MAE'])
    gain = (1 - results['xgboost']['MAE'] / results[best_baseline]['MAE']) * 100
    print(f"\nXGBoost MAE vs best baseline ({LABELS[best_baseline]}): {gain:+.1f}% "
          f"({'lower' if gain > 0 else 'higher'} error)")

    for category, idx in test.groupby('category').groups.items():
        rows = {m: metrics(test.loc[idx, 'units_sold'], preds[m][test.index.get_indexer(idx)])
                for m in METHODS}
        print_table(f"Category: {category} ({len(idx):,} test rows)", rows)

    if 'is_stockout' in test and test['is_stockout'].sum() > 0:
        keep = test['is_stockout'].to_numpy() == 0
        rows = {m: metrics(test['units_sold'].to_numpy()[keep], preds[m][keep]) for m in METHODS}
        print_table(f"Supplementary: test rows excluding stockouts ({keep.sum():,} rows)", rows)

    # Expanding-window backtest: 3 folds, each testing the next 10% of the timeline.
    print("\nWalk-forward backtest (expanding window, 3 folds x 10% test each)")
    fold_results = {m: [] for m in METHODS}
    for cut in (0.7, 0.8, 0.9):
        start, end = int(len(df) * cut), int(len(df) * (cut + 0.1))
        fold_train, fold_test = df.iloc[:start], df.iloc[start:end]
        rows, _ = score(fold_train, fold_test)
        for m in METHODS:
            fold_results[m].append(rows[m])
        print(f"  fold train<{fold_train['date'].max().date()} "
              f"test {fold_test['date'].min().date()}..{fold_test['date'].max().date()}: "
              + '  '.join(f"{m} MAE {rows[m]['MAE']:.3f}" for m in METHODS))
    averaged = {m: {k: float(np.mean([f[k] for f in fold_results[m]])) for k in ('MAE', 'RMSE', 'WAPE')}
                for m in METHODS}
    print_table("Backtest average across folds", averaged)


if __name__ == '__main__':
    main()
