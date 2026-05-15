# SmartStock - Intelligent Inventory Management System

## Overview
SmartStock is a modern, high-performance web application designed to track, manage, and optimize retail and warehouse inventory. It features a premium user interface with robust data visualization, global state management, dark mode support, and intelligent AI forecasting to help businesses mitigate stockouts, prevent dead stock, and maximize gross margins.

## Key Features
- **Atlas AI Command Center:** A draggable, context-aware AI assistant that parses natural language to execute system routes, evaluate mathematical restock formulas, perform deep data quality audits, and proactively scan for dead stock to suggest targeted clearance promotions.
- **Real-time Central Dashboard:** Instantly view actionable insights including Low Stock Monitors, Top Selling Products, Dead Stock Risks, and seamlessly generate and view detailed Purchase Orders upon restocking.
- **Smart Category Analytics:** Filter and analyze inventory performance by category (Electronics, Lifestyles, Accessories), integrated with an AI-strategic insight engine.
- **Multi-Dimensional Financial Reporting:** A robust financial hub visualizing Net Revenue, Average Order Value (AOV), and Profitability matrices. Includes dynamic BarCharts comparing Revenue vs. Estimated Profit per category and highlights the Top Margin Category.
- **Dynamic Inventory Controls:** Quick-stepper adjustments, intelligent bulk restocking algorithms, CSV Export capabilities for external auditing, and comprehensive addition/deletion safeguards.
- **Actionable Activity Logs:** Live auditor views documenting every system mutation (restocks, price changes, threshold updates) filterable by keyword, SKU, or user.
- **Global Dark Mode & UI Themes:** A built-in user preferences center allowing users to toggle deep dark themes, local currencies (USD/ILS), and simulation environments (Demo Mode) seamlessly.
- **Resilient Architecture:** Error boundaries are implemented proactively to catch charting or rendering failures, ensuring the app remains stable instead of rendering a blank screen.

## The Math Behind
SmartStock doesn't just display numbers; it actively computes operational health.

**1. The Smart Restock Formula (`handleGlobalRestock`)**
When a product falls below its designated safety threshold, SmartStock calculates the optimal restock amount using a strategic buffer approach:
```javascript
newStockRaw = currentThreshold + 5 + Math.ceil(0.1 * currentThreshold);
newStockAmount = Math.max(0, Math.floor(newStockRaw));
```
*Logic Breakdown:*
- It restores the item back to the threshold limit.
- Adds an absolute safety baseline of `+5` units.
- Adds an intelligent mathematical buffer of `10%` (`0.1 * threshold`) to scale dynamically with high-volume products.
- Uses validation (`Math.max(0, ...)`) to ensure no negative numbers or `NaN` values breach the data store.

**2. Gross Margin Calculation**
Calculates product-level profitability to drive investment decisions.
```text
Margin % = ((Revenue - COGS) / Revenue) * 100
```
This is visualized in the Financial Hub, color-coding high margins (Green > 30%) versus narrow margins (Orange < 30%).

## Tech Stack
- **Frontend Framework:** React 18
- **Build Tool:** Vite (Lightning-fast HMR and optimized builds)
- **Styling & Theming:** Tailwind CSS v4 (Utility-first styling powering rapid layout and the elegant global Dark Mode framework)
- **Data Visualization:** Recharts (Responsive, composable charting libraries for Sales & AI Demand Forecasts)
- **Iconography:** Lucide-React (Clean, consistent, lightweight SVG icons)
- **State Management:** React hooks (`useState`, `useEffect`, `useMemo`)

## Architecture
SmartStock is built as a Single Page Application (SPA) prioritizing component modularity and global state trickling.

- `src/App.jsx`: The central nervous system. Manages the global `inventoryData`, `activityLogs`, `currency`, `theme`, and `isDemoMode` states. It orchestrates routing and injects the global Error Boundary.
- `src/data.js`: Houses the simulated external database layer (initial arrays for inventory and daily sales demands).
- `src/components/`: Reusable, stateless UI blocks including the `Sidebar`, `Header`, and the crucial `ErrorBoundary`.
- `src/pages/`: Feature-heavy route views like `Dashboard.jsx`, `Inventory.jsx`, `Reports.jsx`, `Admin.jsx`, and `Settings.jsx` that consume props efficiently to render localized data streams or charts.

## Setup
Follow these steps to spin up SmartStock in your local development environment:

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/smartstock.git
   cd smartstock/vite-app
   ```

2. **Install dependencies:**
   Ensure you have Node.js installed, then run:
   ```bash
   npm install
   ```

3. **Start the Development Server:**
   Launch Vite's fast HMR environment:
   ```bash
   npm run dev
   ```

4. **Production Build:**
   To bundle the application for deployment (outputs to the `/dist` directory):
   ```bash
   npm run build
   ```

5. **View the Application:**
   Open your browser and navigate to `http://localhost:5173` to access the Command Center.

