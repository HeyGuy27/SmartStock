# Model evaluation: XGBoost vs. baselines

`train_model.py` used to report a single MAE with nothing to compare it to, so
there was no way to tell whether the model actually beats "same as last week".
This document records a reproducible evaluation of the demand-forecast model
against three baselines a planner could use without any ML. The script is
[`ai_traning/evaluate_model.py`](../ai_traning/evaluate_model.py); running it
reproduces every number below.

## Data

- Source: `ai_traning/smartstock_historical_data.csv` — 54,825 rows,
  2024-05-20 to 2026-05-20, 75 SKUs in 3 categories (Accessories,
  Electronics, Lifestyles; 25 SKUs each), mean 5.51 units/day/SKU.
- This is **simulated data** from the project's demand generator, not real
  sales. Results show the model learns the generator's patterns (weekend,
  promotion, and Jewish-holiday demand windows) better than the baselines;
  they are not evidence of accuracy on a real store's data.
- The CSV is used instead of the live SQLite DB because it is a fixed,
  reproducible snapshot. `train_model.py` trains from the DB (so simulator
  sales reach the model on retrain); the CSV carries the same columns the
  model uses, and feature engineering in the evaluation mirrors
  `train_model.py` step for step.
- 1.95% of rows are stockouts, where recorded sales were capped by empty
  shelves rather than reflecting true demand. They are kept in the main
  results (the production model trains on such rows too); a supplementary
  table below excludes them.

## Methodology

- Features identical to `train_model.py`: SKU/category encodings, price,
  weekend/promotion flags, Jewish-holiday and Black Friday windows
  (`jewish_holidays.py`), calendar fields, and per-SKU `lag_7`,
  `rolling_mean_14`, `rolling_mean_28` (shifted, so no leakage). The first
  28 days per SKU are dropped for rolling-window warm-up, leaving 52,725 rows.
- **Time-based split**: train on the first 80% of rows by date
  (42,180 rows, 2024-06-17 to 2025-12-31), test on the last 20%
  (10,545 rows, 2025-12-31 to 2026-05-20; the boundary date is shared
  because the split is by row, exactly as in `train_model.py`). No shuffling:
  the model is always tested on its future.
- Same hyperparameters as production (`n_estimators=150`,
  `learning_rate=0.08`, `max_depth=6`, `random_state=42`), trained on the
  training period only. Predictions are clipped at 0, matching the
  `/predict` endpoint.
- Baselines: `lag_7` (same weekday last week), `rolling_mean_14` (mean of the
  previous 14 days), and per-SKU mean over the training period.
- Metrics: MAE and RMSE in units/day, and WAPE (total absolute error ÷ total
  actual units). WAPE is used instead of MAPE because 10.1% of rows have
  zero sales, where MAPE is undefined/explosive.
- A 3-fold expanding-window backtest (train up to 70/80/90% of the timeline,
  test on the next 10% each time) checks the single split is not a fluke.
- Deterministic: fixed `random_state`; rerunning reproduces the tables.

## Results

### Overall (test period 2025-12-31 to 2026-05-20, mean actual 5.47 units/day/SKU)

| Method | MAE | RMSE | WAPE |
| --- | ---: | ---: | ---: |
| **XGBoost (model)** | **1.908** | **2.829** | **34.86%** |
| Baseline: per-SKU train mean | 2.296 | 3.671 | 41.96% |
| Baseline: rolling_mean_14 | 2.304 | 3.660 | 42.11% |
| Baseline: lag_7 | 3.005 | 4.754 | 54.92% |

The model's MAE is **16.9% lower** than the best baseline.

### Per category (MAE / WAPE)

| Category | XGBoost | lag_7 | rolling_mean_14 | per-SKU mean |
| --- | ---: | ---: | ---: | ---: |
| Accessories | **1.926 / 36.56%** | 3.014 / 57.20% | 2.278 / 43.23% | 2.257 / 42.83% |
| Electronics | **2.293 / 30.30%** | 3.740 / 49.43% | 2.914 / 38.52% | 2.932 / 38.75% |
| Lifestyles | **1.504 / 42.01%** | 2.261 / 63.17% | 1.720 / 48.05% | 1.700 / 47.48% |

### Walk-forward backtest (average of 3 folds)

| Method | MAE | RMSE | WAPE |
| --- | ---: | ---: | ---: |
| **XGBoost (model)** | **1.940** | **2.827** | **33.78%** |
| Baseline: per-SKU train mean | 2.387 | 3.883 | 41.42% |
| Baseline: rolling_mean_14 | 2.406 | 3.808 | 41.72% |
| Baseline: lag_7 | 3.141 | 4.956 | 54.49% |

Per fold, XGBoost MAE was 2.013 / 1.783 / 2.023 against a best-baseline MAE
of 2.572 / 2.079 / 2.506 — it wins every fold, so the headline split is not
cherry-picked.

### Supplementary: excluding stockout rows from the test set

| Method | MAE | RMSE | WAPE |
| --- | ---: | ---: | ---: |
| **XGBoost (model)** | **1.826** | **2.555** | **32.69%** |
| Baseline: per-SKU train mean | 2.224 | 3.540 | 39.82% |
| Baseline: rolling_mean_14 | 2.233 | 3.525 | 39.98% |
| Baseline: lag_7 | 2.953 | 4.665 | 52.86% |

## Interpretation

- The model beats every baseline overall, in every category, and in every
  backtest fold. The margin over the best baseline is consistent
  (~15–22% MAE reduction per fold), not a one-period artifact.
- `lag_7` is by far the weakest baseline: daily demand is noisy, so copying
  last week copies last week's noise. Averaging baselines (rolling mean,
  per-SKU mean) are much stronger, which is the honest bar to clear.
- Electronics has the highest MAE but the lowest WAPE (higher volumes);
  Lifestyles is the reverse. Judging categories by MAE alone would mislead.
- WAPE around 35% is still a large error in absolute terms. On simulated
  data with strong built-in seasonal multipliers, part of that is irreducible
  daily randomness in the generator; part may be model headroom (no tuning
  was done for this evaluation — production hyperparameters were used as-is).

## Caveats

- **Simulated data.** The generator and the model share the same holiday
  windows (`jewish_holidays.py`), so the model is partly graded on patterns
  it was explicitly handed as features. Real-world accuracy would be lower
  and must be measured on real sales before making operational claims.
- Stockout rows understate true demand; excluding them improves every
  method's score but does not change the ranking.
- One-step-ahead daily forecasts only. The evaluation says nothing about
  multi-day horizon error, which is what reorder decisions actually consume.
- No hyperparameter tuning, feature ablation, or prediction intervals yet.

## Reproduce

```bash
cd ai_traning
pip install -r ai-service/requirements.txt   # pandas, numpy, xgboost, scikit-learn, pyluach
python evaluate_model.py
```

Runtime is well under a minute. Numbers above were produced with
xgboost 3.4.1, pandas 3.1.2, scikit-learn 1.10.0, numpy 2.5.5 on Python 3.12;
minor version differences may shift the last decimal.
