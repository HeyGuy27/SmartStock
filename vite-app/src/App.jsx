import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import Promotions from './pages/Promotions';
import ActivityLogs from './pages/ActivityLogs';
import Login from './pages/Login';
import Admin from './pages/Admin';
import Categories from './pages/Categories';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import ErrorBoundary from './components/ErrorBoundary';
import AtlasChat from './components/AtlasChat';
import {
  getToken, login as apiLogin, logout as apiLogout, apiFetch, mapProductFromApi, mapLogFromApi,
  getSimulationStatus, startSimulation, stopSimulation, setSimulationSpeed,
  getRecentSales, mapSaleFromApi, clearActivityLogs,
} from './api';
import { AuthContext } from './AuthContext';

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [authToken, setAuthToken] = useState(() => getToken());
  const [currentUser, setCurrentUser] = useState(null);
  const [inventoryData, setInventoryData] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [recentSales, setRecentSales] = useState([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('All Categories');
  const [simulationStatus, setSimulationStatus] = useState(null);
  const isDemoMode = !!simulationStatus?.is_running;
  const [currency, setCurrency] = useState('USD');
  const [chartMode, setChartMode] = useState('units');
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'system');
  const [appSettings, setAppSettings] = useState({ deadStockDays: 90, defaultThreshold: 20 });
  const [dynamicSalesData, setDynamicSalesData] = useState([]);
  const [forecastError, setForecastError] = useState('');

  const handleLogin = async (email, password) => {
    const user = await apiLogin(email, password);
    setCurrentUser(user);
    setAuthToken(getToken());
    setCurrentPage('dashboard');
  };

  const handleLogout = () => {
    apiLogout();
    setAuthToken(null);
    setCurrentUser(null);
    setInventoryData([]);
    setActivityLogs([]);
  };

  const refreshActivityLogs = () => {
    apiFetch('/activity-logs')
      .then(logs => setActivityLogs(logs.map(mapLogFromApi)))
      .catch(() => {});
  };

  const handleClearLogs = () => clearActivityLogs().then(refreshActivityLogs);

  const refreshInventoryAndLogs = () => {
    Promise.all([apiFetch('/inventory'), apiFetch('/activity-logs'), getRecentSales(30)])
      .then(([products, logs, sales]) => {
        setInventoryData(products.map(mapProductFromApi));
        setActivityLogs(logs.map(mapLogFromApi));
        setRecentSales(sales.map(mapSaleFromApi));
      })
      .catch(() => {});
  };

  const handleStartSimulation = (tickIntervalMs) =>
    startSimulation(tickIntervalMs).then(setSimulationStatus).catch(err => setDataError(err.message));
  const handleStopSimulation = () =>
    stopSimulation().then(setSimulationStatus).catch(err => setDataError(err.message));
  const handleSetSimulationSpeed = (tickIntervalMs) =>
    setSimulationSpeed(tickIntervalMs).then(setSimulationStatus).catch(err => setDataError(err.message));

  // Poll the (cheap) simulation status regularly so the running/date indicator stays live
  useEffect(() => {
    if (!authToken) return;
    getSimulationStatus().then(setSimulationStatus).catch(() => {});
    const statusInterval = setInterval(() => {
      getSimulationStatus().then(setSimulationStatus).catch(() => {});
    }, 2000);
    return () => clearInterval(statusInterval);
  }, [authToken]);

  // While the simulation is actively running, periodically pull fresh inventory/logs/forecast
  // so stock, activity, and the AI chart visibly move without a manual refresh.
  useEffect(() => {
    if (!authToken || !simulationStatus?.is_running) return;
    const dataInterval = setInterval(() => {
      refreshInventoryAndLogs();
      apiFetch(`/forecast/weekly?mode=${chartMode}`).then(setDynamicSalesData).catch(() => {});
    }, 4000);
    return () => clearInterval(dataInterval);
  }, [authToken, simulationStatus?.is_running, chartMode]);

  useEffect(() => {
    if (!authToken) return;
    setIsLoadingData(true);
    setDataError('');
    Promise.all([apiFetch('/inventory'), apiFetch('/activity-logs'), apiFetch('/auth/me'), getRecentSales(30), apiFetch('/settings')])
      .then(([products, logs, me, sales, settings]) => {
        setInventoryData(products.map(mapProductFromApi));
        setActivityLogs(logs.map(mapLogFromApi));
        setCurrentUser(me.user);
        setRecentSales(sales.map(mapSaleFromApi));
        setAppSettings(settings);
      })
      .catch((err) => {
        setDataError(err.message);
        if (err.message.includes('Session expired')) handleLogout();
      })
      .finally(() => setIsLoadingData(false));
  }, [authToken]);

  useEffect(() => {
    if (!authToken) return;
    setForecastError('');
    apiFetch(`/forecast/weekly?mode=${chartMode}`)
      .then(setDynamicSalesData)
      .catch(err => setForecastError(err.message));
  }, [authToken, chartMode]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    const activeTheme = theme === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
    root.classList.add(activeTheme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const handleGlobalRestock = () => {
    let itemsRestocked = 0;
    const restockedItems = [];
    const updates = []; // {id, newStock, previousStock} — applied to the real backend below

    setInventoryData(prev => prev.map(item => {
      if (parseInt(item.stock) < parseInt(item.threshold)) {
        itemsRestocked++;
        const newStock = parseInt(item.threshold) + 5 + Math.ceil(0.1 * item.threshold);

        // Simulate supplier and lead time
        const supplierName = item.category === 'Electronics' ? 'TechCorp' : (item.category === 'Lifestyles' ? 'HomeEssentials' : 'StyleBrand Inc.');
        const leadTime = item.category === 'Electronics' ? 14 : (item.category === 'Lifestyles' ? 7 : 10);

        restockedItems.push({
          ...item,
          orderQty: newStock - parseInt(item.stock),
          supplierName,
          leadTime
        });
        updates.push({ id: item.id, newStock, previousStock: item.stock });

        return { ...item, stock: newStock };
      }
      return item;
    }));

    if (itemsRestocked > 0) {
      // Persist each restock to the real backend (each PATCH also creates a real activity log entry server-side),
      // reverting any item whose update fails, then refresh logs so the new entries appear.
      Promise.all(
        updates.map(u =>
          apiFetch(`/inventory/${u.id}`, { method: 'PATCH', body: JSON.stringify({ stock: u.newStock }) }).catch(() => {
            setInventoryData(prev => prev.map(i => (i.id === u.id ? { ...i, stock: u.previousStock } : i)));
          })
        )
      ).then(refreshActivityLogs);

      // Group by supplier
      const poMap = {};
      restockedItems.forEach(item => {
        if (!poMap[item.supplierName]) {
          poMap[item.supplierName] = { supplierName: item.supplierName, leadTime: item.leadTime, totalCost: 0, items: [] };
        }
        const price = (typeof item.price === 'string' ? parseFloat(item.price.replace(/[^0-9.-]+/g,"")) : item.price) || 0;
        const cost = price * 0.65; // using the 65% cost simulation
        poMap[item.supplierName].items.push(item);
        poMap[item.supplierName].totalCost += item.orderQty * cost;
      });

      return Object.values(poMap);
    }
    return false;
  };

  const handleAtlasAction = (action) => {
    switch (action.type) {
      case 'NAVIGATE': if (currentPage !== action.payload) setCurrentPage(action.payload); break;
      case 'THEME': setTheme(action.payload); break;
      case 'CURRENCY': setCurrency(action.payload); break;
      case 'EXPORT': window.print(); break;
      default: console.warn('Unknown action', action.type);
    }
  };

  if (!authToken) return <Login onLogin={handleLogin} />;

  return (
    <AuthContext.Provider value={{ currentUser, setCurrentUser, onLogout: handleLogout, inventoryData, setCurrentPage, deadStockDays: appSettings.deadStockDays }}>
    <div className={`${theme === 'dark' ? 'dark' : ''} flex h-screen bg-[#F3F4F6] dark:bg-slate-900 overflow-hidden font-sans transition-colors relative`}>
      <Sidebar currentPage={currentPage} setCurrentPage={setCurrentPage} currentUser={currentUser} onLogout={handleLogout} />
      <div className="flex-1 h-full overflow-y-auto">
        {isLoadingData && (
          <div className="bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-200 text-sm font-semibold px-6 py-2 text-center">
            Loading live data from the server...
          </div>
        )}
        {dataError && !isLoadingData && (
          <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 text-sm font-semibold px-6 py-2 text-center">
            {dataError}
          </div>
        )}
        {forecastError && currentPage === 'dashboard' && (
          <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 text-sm font-semibold px-6 py-2 text-center">
            AI forecast unavailable: {forecastError}
          </div>
        )}
        {simulationStatus?.is_running && (
          <div className="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 text-sm font-semibold px-6 py-2 text-center flex items-center justify-center gap-3">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            Store simulation running — Day: {simulationStatus.current_date}
            <button onClick={handleStopSimulation} className="underline hover:no-underline cursor-pointer">Stop</button>
          </div>
        )}
        <ErrorBoundary>
          {currentPage === 'dashboard' && <Dashboard inventoryData={inventoryData} salesDemandData={dynamicSalesData} setCurrentPage={setCurrentPage} handleGlobalRestock={handleGlobalRestock} isDemoMode={isDemoMode} currency={currency} chartMode={chartMode} setChartMode={setChartMode} handleAction={handleAtlasAction} deadStockDays={appSettings.deadStockDays} />}
          {currentPage === 'products' && <Inventory inventoryData={inventoryData} setInventoryData={setInventoryData} activeCategoryFilter={activeCategoryFilter} setActiveCategoryFilter={setActiveCategoryFilter} currency={currency} onMutated={refreshActivityLogs} recentSales={recentSales} activityLogs={activityLogs} defaultThreshold={appSettings.defaultThreshold} />}
          {currentPage === 'promotions' && <Promotions inventoryData={inventoryData} setCurrentPage={setCurrentPage} currency={currency} />}
          {currentPage === 'logs' && <ActivityLogs activityLogs={activityLogs} setCurrentPage={setCurrentPage} onClearLogs={handleClearLogs} />}
          {currentPage === 'admin' && <Admin setCurrentPage={setCurrentPage} appSettings={appSettings} setAppSettings={setAppSettings} />}
          {currentPage === 'categories' && <Categories inventoryData={inventoryData} setCurrentPage={setCurrentPage} setActiveCategoryFilter={setActiveCategoryFilter} currency={currency} isDemoMode={isDemoMode} deadStockDays={appSettings.deadStockDays} />}
          {currentPage === 'reports' && <Reports currency={currency} isDemoMode={isDemoMode} inventoryData={inventoryData} />}
          {currentPage === 'settings' && (
            <Settings
              currency={currency} setCurrency={setCurrency} theme={theme} setTheme={setTheme}
              simulationStatus={simulationStatus}
              onStartSimulation={handleStartSimulation}
              onStopSimulation={handleStopSimulation}
              onSetSimulationSpeed={handleSetSimulationSpeed}
            />
          )}
        </ErrorBoundary>
      </div>
      <AtlasChat inventoryData={inventoryData} activityLogs={activityLogs} appState={{ theme, currency, isDemoMode, activePage: currentPage, chartMode }} handleAction={handleAtlasAction} deadStockDays={appSettings.deadStockDays} />
    </div>
    </AuthContext.Provider>
  );
}

export default App;