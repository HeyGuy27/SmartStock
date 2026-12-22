import pandas as pd
import numpy as np
import random
import sys
import os
from datetime import datetime, timedelta
import json

# jewish_holidays.py lives in ai_training/, a sibling of this file's parent directory.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'ai_training'))
from jewish_holidays import demand_multiplier

# 1. Load the Data
items_data = [
    # Electronics (25 items)
    { 'id': 'SKU-E01', 'name': 'Bluetooth Speaker Z', 'category': 'Electronics', 'price': 150.00 },
    { 'id': 'SKU-E02', 'name': 'Fitness Band Pro', 'category': 'Electronics', 'price': 299.00 },
    { 'id': 'SKU-E03', 'name': 'Wireless Earbuds', 'category': 'Electronics', 'price': 199.00 },
    { 'id': 'SKU-E04', 'name': 'Smart Watch S4', 'category': 'Electronics', 'price': 899.00 },
    { 'id': 'SKU-E05', 'name': 'Portable Power Bank', 'category': 'Electronics', 'price': 120.00 },
    { 'id': 'SKU-E06', 'name': 'Noise Cancelling Headphones', 'category': 'Electronics', 'price': 1200.00 },
    { 'id': 'SKU-E07', 'name': 'USB-C Hub Multiport', 'category': 'Electronics', 'price': 250.00 },
    { 'id': 'SKU-E08', 'name': 'Mechanical Keyboard RGB', 'category': 'Electronics', 'price': 450.00 },
    { 'id': 'SKU-E09', 'name': 'Gaming Mouse 16K', 'category': 'Electronics', 'price': 320.00 },
    { 'id': 'SKU-E10', 'name': 'Tablet Pro 11', 'category': 'Electronics', 'price': 3200.00 },
    { 'id': 'SKU-E11', 'name': 'Webcam 4K Ultra', 'category': 'Electronics', 'price': 550.00 },
    { 'id': 'SKU-E12', 'name': 'Smart Light Bulb', 'category': 'Electronics', 'price': 180.00 },
    { 'id': 'SKU-E13', 'name': 'Router WiFi 6', 'category': 'Electronics', 'price': 750.00 },
    { 'id': 'SKU-E14', 'name': 'External SSD 1TB', 'category': 'Electronics', 'price': 600.00 },
    { 'id': 'SKU-E15', 'name': 'MicroSD Card 256GB', 'category': 'Electronics', 'price': 85.00 },
    { 'id': 'SKU-E16', 'name': 'Ergonomic Mouse', 'category': 'Electronics', 'price': 125.00 },
    { 'id': 'SKU-E17', 'name': 'Monitor Stand', 'category': 'Electronics', 'price': 85.00 },
    { 'id': 'SKU-E18', 'name': 'Laptop Cooling Pad', 'category': 'Electronics', 'price': 210.00 },
    { 'id': 'SKU-E19', 'name': 'Smart Power Strip', 'category': 'Electronics', 'price': 145.00 },
    { 'id': 'SKU-E20', 'name': 'Webcam Cover Pack', 'category': 'Electronics', 'price': 15.00 },
    { 'id': 'SKU-E21', 'name': 'Drawing Tablet', 'category': 'Electronics', 'price': 1450.00 },
    { 'id': 'SKU-E22', 'name': 'Ring Light', 'category': 'Electronics', 'price': 280.00 },
    { 'id': 'SKU-E23', 'name': 'USB Condenser Mic', 'category': 'Electronics', 'price': 680.00 },
    { 'id': 'SKU-E24', 'name': 'Mini Projector', 'category': 'Electronics', 'price': 1100.00 },
    { 'id': 'SKU-E25', 'name': 'E-Reader Paper', 'category': 'Electronics', 'price': 750.00 },

    # Lifestyles (25 items)
    { 'id': 'SKU-L01', 'name': 'Electric Kettle', 'category': 'Lifestyles', 'price': 210.00 },
    { 'id': 'SKU-L02', 'name': 'Yoga Mat Non-Slip', 'category': 'Lifestyles', 'price': 180.00 },
    { 'id': 'SKU-L03', 'name': 'Aroma Diffuser', 'category': 'Lifestyles', 'price': 140.00 },
    { 'id': 'SKU-L04', 'name': 'Weighted Blanket', 'category': 'Lifestyles', 'price': 450.00 },
    { 'id': 'SKU-L05', 'name': 'Bamboo Cutting Board', 'category': 'Lifestyles', 'price': 120.00 },
    { 'id': 'SKU-L06', 'name': 'Espresso Maker', 'category': 'Lifestyles', 'price': 1100.00 },
    { 'id': 'SKU-L07', 'name': 'Hydro Flask 32oz', 'category': 'Lifestyles', 'price': 220.00 },
    { 'id': 'SKU-L08', 'name': 'Scented Candle Set', 'category': 'Lifestyles', 'price': 95.00 },
    { 'id': 'SKU-L09', 'name': 'Resistance Bands', 'category': 'Lifestyles', 'price': 110.00 },
    { 'id': 'SKU-L10', 'name': 'Chef Knife 8-inch', 'category': 'Lifestyles', 'price': 340.00 },
    { 'id': 'SKU-L11', 'name': 'Indoor Table Fountain', 'category': 'Lifestyles', 'price': 290.00 },
    { 'id': 'SKU-L12', 'name': 'HEPA Air Purifier', 'category': 'Lifestyles', 'price': 850.00 },
    { 'id': 'SKU-L13', 'name': 'Dumbbell Set 5kg', 'category': 'Lifestyles', 'price': 250.00 },
    { 'id': 'SKU-L14', 'name': 'Slow Cooker', 'category': 'Lifestyles', 'price': 450.00 },
    { 'id': 'SKU-L15', 'name': 'Food Container Set', 'category': 'Lifestyles', 'price': 160.00 },
    { 'id': 'SKU-L16', 'name': 'Memory Foam Pillow', 'category': 'Lifestyles', 'price': 115.00 },
    { 'id': 'SKU-L17', 'name': 'Digital Scale', 'category': 'Lifestyles', 'price': 95.00 },
    { 'id': 'SKU-L18', 'name': 'Electric Toothbrush', 'category': 'Lifestyles', 'price': 380.00 },
    { 'id': 'SKU-L19', 'name': 'Silk Pillowcase', 'category': 'Lifestyles', 'price': 150.00 },
    { 'id': 'SKU-L20', 'name': 'Self-Cleaning Bottle', 'category': 'Lifestyles', 'price': 420.00 },
    { 'id': 'SKU-L21', 'name': 'French Press 1L', 'category': 'Lifestyles', 'price': 190.00 },
    { 'id': 'SKU-L22', 'name': 'Adjustable Chair', 'category': 'Lifestyles', 'price': 950.00 },
    { 'id': 'SKU-L23', 'name': 'Hand Warmer', 'category': 'Lifestyles', 'price': 85.00 },
    { 'id': 'SKU-L24', 'name': 'Wine Aerator', 'category': 'Lifestyles', 'price': 120.00 },
    { 'id': 'SKU-L25', 'name': 'Desktop Zen Garden', 'category': 'Lifestyles', 'price': 145.00 },

    # Accessories (25 items)
    { 'id': 'SKU-A01', 'name': 'Classic Sunglasses', 'category': 'Accessories', 'price': 450.00 },
    { 'id': 'SKU-A02', 'name': 'Leather Wallet Black', 'category': 'Accessories', 'price': 220.00 },
    { 'id': 'SKU-A03', 'name': 'Canvas Backpack', 'category': 'Accessories', 'price': 350.00 },
    { 'id': 'SKU-A04', 'name': 'Blue Light Glasses', 'category': 'Accessories', 'price': 120.00 },
    { 'id': 'SKU-A05', 'name': 'Minimalist Watch', 'category': 'Accessories', 'price': 650.00 },
    { 'id': 'SKU-A06', 'name': 'Silk Tie Navy', 'category': 'Accessories', 'price': 180.00 },
    { 'id': 'SKU-A07', 'name': 'Leather Belt Brown', 'category': 'Accessories', 'price': 200.00 },
    { 'id': 'SKU-A08', 'name': 'Smartphone Case', 'category': 'Accessories', 'price': 99.00 },
    { 'id': 'SKU-A09', 'name': 'Gym Bag Waterproof', 'category': 'Accessories', 'price': 280.00 },
    { 'id': 'SKU-A10', 'name': 'Aviator Sunglasses', 'category': 'Accessories', 'price': 550.00 },
    { 'id': 'SKU-A11', 'name': 'Wool Knit Beanie', 'category': 'Accessories', 'price': 75.00 },
    { 'id': 'SKU-A12', 'name': 'Steel Card Holder', 'category': 'Accessories', 'price': 90.00 },
    { 'id': 'SKU-A13', 'name': 'Crossbody Bag', 'category': 'Accessories', 'price': 420.00 },
    { 'id': 'SKU-A14', 'name': 'Nylon Watch Strap', 'category': 'Accessories', 'price': 65.00 },
    { 'id': 'SKU-A15', 'name': 'Hard Shell Suitcase', 'category': 'Accessories', 'price': 1200.00 },
    { 'id': 'SKU-A16', 'name': 'Pashmina Scarf', 'category': 'Accessories', 'price': 210.00 },
    { 'id': 'SKU-A17', 'name': 'Key Organizer', 'category': 'Accessories', 'price': 130.00 },
    { 'id': 'SKU-A18', 'name': 'Laptop Sleeve 13', 'category': 'Accessories', 'price': 160.00 },
    { 'id': 'SKU-A19', 'name': 'Folding Umbrella', 'category': 'Accessories', 'price': 85.00 },
    { 'id': 'SKU-A20', 'name': 'Gold Cufflinks', 'category': 'Accessories', 'price': 350.00 },
    { 'id': 'SKU-A21', 'name': 'Toiletry Kit', 'category': 'Accessories', 'price': 145.00 },
    { 'id': 'SKU-A22', 'name': 'Braided Belt', 'category': 'Accessories', 'price': 175.00 },
    { 'id': 'SKU-A23', 'name': 'Cleaning Cloth', 'category': 'Accessories', 'price': 25.00 },
    { 'id': 'SKU-A24', 'name': 'RFID Sleeve', 'category': 'Accessories', 'price': 45.00 },
    { 'id': 'SKU-A25', 'name': 'Travel Bag', 'category': 'Accessories', 'price': 850.00 }
]

# 2. Configuration
START_DATE = datetime(2024, 5, 20)
END_DATE = datetime(2026, 5, 20)
date_range = pd.date_range(start=START_DATE, end=END_DATE, freq='D')

# Fixed seed so the historical dataset is reproducible.
np.random.seed(42)
random.seed(42)

# Assign a random baseline daily demand for each item. Prices are in ILS.
# Calibrated for a single retail store: most SKUs sell well under 2/day, a few
# popular ones up to ~4.5/day — roughly 120 units/day across 75 SKUs, not 400+.
for item in items_data:
    item['baseline_demand'] = np.random.choice(
        [np.random.uniform(0.3, 1.5), np.random.uniform(1.5, 4.5)], p=[0.8, 0.2])

all_records = []

# 3. Generate Daily Data
for current_date in date_range:
    is_weekend = current_date.weekday() >= 5 # 5 is Saturday, 6 is Sunday
    month = current_date.month
    holiday_multiplier = demand_multiplier(current_date.date())

    for item in items_data:
        # Base expected sales (Poisson distribution handles count data well)
        expected_sales = item['baseline_demand']

        # Add Weekly Seasonality: Increase sales on weekends by ~30%
        if is_weekend:
            expected_sales *= 1.3

        # Add Seasonality: Passover/Rosh Hashanah/Hanukkah pre-holiday spikes + a sharper
        # Black Friday/Cyber Monday window (see ai_training/jewish_holidays.py for the exact
        # windows/multipliers) — replaces the old flat "any day in Nov/Dec" +50% rule.
        expected_sales *= holiday_multiplier

        # Add Promotions: 5% chance of a promotion on any given day for an item (boosts sales)
        is_promo = 1 if random.random() < 0.05 else 0
        if is_promo:
            expected_sales *= 2.0
            
        # Add Random Stockouts: 2% chance the item is completely out of stock
        is_stockout = 1 if random.random() < 0.02 else 0
        
        # Calculate final units sold for the day
        if is_stockout:
            units_sold = 0
        else:
            units_sold = np.random.poisson(expected_sales)
            
        record = {
            'date': current_date.strftime('%Y-%m-%d'),
            'sku_id': item['id'],
            'name': item['name'],
            'category': item['category'],
            'price': item['price'],
            'units_sold': units_sold,
            'is_weekend': int(is_weekend),
            'is_promotion': is_promo,
            'is_stockout': is_stockout
        }
        all_records.append(record)

# 4. Create DataFrame and Export
df = pd.DataFrame(all_records)

# Sort by date then SKU
df = df.sort_values(by=['date', 'sku_id']).reset_index(drop=True)

# Save to CSV
csv_filename = 'smartstock_historical_data.csv'
df.to_csv(csv_filename, index=False)

print(f"Successfully generated {len(df)} records across {len(items_data)} SKUs.")
print(f"Data spans from {START_DATE.strftime('%Y-%m-%d')} to {END_DATE.strftime('%Y-%m-%d')}.")
print(f"Saved to {csv_filename}")