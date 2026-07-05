import json
import os
from datetime import datetime
from typing import List

import pandas as pd
import xgboost as xgb
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Must match train_model.py's `features` list in content (order doesn't matter here since
# we predict from a named DataFrame, which XGBoost aligns to the columns seen during fit).
FEATURE_COLUMNS = [
    'sku_encoded', 'cat_encoded', 'price', 'is_weekend', 'is_promotion', 'is_holiday_season',
    'year', 'month', 'day', 'dayofweek', 'lag_7', 'rolling_mean_14', 'rolling_mean_28',
]

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "..", "smartstock_xgb_model.json")
ENCODERS_PATH = os.path.join(BASE_DIR, "..", "encoders.json")

model = xgb.XGBRegressor()
model.load_model(MODEL_PATH)

with open(ENCODERS_PATH) as f:
    encoders = json.load(f)

sku_index = {sku: i for i, sku in enumerate(encoders["sku_classes"])}
cat_index = {cat: i for i, cat in enumerate(encoders["cat_classes"])}

app = FastAPI(title="SmartStock Forecast Service")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ForecastItem(BaseModel):
    sku_id: str
    category: str
    price: float
    date: str  # YYYY-MM-DD
    is_weekend: int = 0
    is_promotion: int = 0
    lag_7: float = 0.0
    rolling_mean_14: float = 0.0
    rolling_mean_28: float = 0.0


class ForecastRequest(BaseModel):
    items: List[ForecastItem]


@app.get("/health")
def health():
    return {"status": "ok", "skus_known": len(sku_index), "categories_known": len(cat_index)}


@app.post("/predict")
def predict(req: ForecastRequest):
    rows = []
    for item in req.items:
        d = datetime.strptime(item.date, "%Y-%m-%d")
        rows.append({
            'sku_encoded': sku_index.get(item.sku_id, 0),
            'cat_encoded': cat_index.get(item.category, 0),
            'price': item.price,
            'is_weekend': item.is_weekend,
            'is_promotion': item.is_promotion,
            'is_holiday_season': 1 if d.month in (11, 12) else 0,
            'year': d.year,
            'month': d.month,
            'day': d.day,
            'dayofweek': d.weekday(),
            'lag_7': item.lag_7,
            'rolling_mean_14': item.rolling_mean_14,
            'rolling_mean_28': item.rolling_mean_28,
        })

    X = pd.DataFrame(rows, columns=FEATURE_COLUMNS)
    preds = model.predict(X)
    predictions = [max(0.0, float(p)) for p in preds]
    return {"predictions": predictions}
