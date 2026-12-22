import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from './i18n';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import SalesDesk from './pages/SalesDesk';
import Promotions from './pages/Promotions';
import InventoryCounting from './pages/InventoryCounting';
import ActivityLogs from './pages/ActivityLogs';
import Login from './pages/Login';
import Landing from './pages/Landing';
import Admin from './pages/Admin';
import Categories from './pages/Categories';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Alerts from './pages/Alerts';
import AtlasPage from './pages/AtlasPage';
import PurchaseOrders from './pages/PurchaseOrders';
import ErrorBoundary from './components/ErrorBoundary';
import AtlasChat from './components/AtlasChat';
import useAtlasChat from './hooks/useAtlasChat';
import {
  getToken, login as apiLogin, logout as apiLogout, apiFetch, mapProductFromApi, mapLogFromApi,
  getSimulationStatus, startSimulation, stopSimulation, setSimulationSpeed,
  getRecentSales, mapSaleFromApi, clearActivityLogs, getAlerts, markAlertRead,
  clearAllAlerts, markAllAlertsRead, warmUpAssistant,
} from './api';
import { AuthContext } from './AuthContext';

function App() {
  const [currentPage, setCurrentPageRaw] = useState('dashboard');
  const [authToken, setAuthToken] = useState(() => getToken());
  // Logged-out visitors land on the hero page first; "Open demo" swaps to the
  // existing login. Logged-in users never see it (authToken check below wins).
  const [showLanding, setShowLanding] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [inventoryData, setInventoryData] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [recentSales, setRecentSales] = useState([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('All Categories');
  const [simulationStatus, setSimulationStatus] = useState(null);
  const isDemoMode = !!simulationStatus?.is_running;
  const [currency, setCurrency] = useState(() => localStorage.getItem('currency') || 'ILS');
  const [chartMode, setChartMode] = useState('units');
  const [chartPeriod, setChartPeriod] = useState('weekly');
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'system');
  // Hebrew + RTL exposed 2026-12-21 (was hidden 2026-07-11 per instructor guidance).
  // Default stays English; only an explicit toggle / Settings / Atlas choice persists 'he'.
  const [language, setLanguage] = useState(() => (localStorage.getItem('language') === 'he' ? 'he' : 'en'));
  const { t } = useTranslation('common');
  const [appSettings, setAppSettings] = useState({ deadStockDays: 90, defaultThreshold: 20, restockBufferPct: 10, exchangeRateUsdToIls: null });
  const [dynamicSalesData, setDynamicSalesData] = useState([]);
  const [forecastError, setForecastError] = useState('');
  const [isForecastLoading, setIsForecastLoading] = useState(false);
  const [serverAlerts, setServerAlerts] = useState([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Blocks Atlas's own NAVIGATE action (and anything else calling setCurrentPage) from sending a
  // worker to a page their role can't see — Sidebar already hides the links, but this closes the
  // one path that bypasses Sidebar clicks entirely.
  const WORKER_ALLOWED_PAGES = ['dashboard', 'products', 'salesDesk', 'purchaseOrders', 'counting', 'alerts'];
  const setCurrentPage = (page) => {
    if (currentUser?.role === 'worker' && !WORKER_ALLOWED_PAGES.includes(page)) return;
    setCurrentPageRaw(page);
  };

  const handleLogin = async (email, password) => {
    const user = await apiLogin(email, password);
    setCurrentUser(user);
    setAuthToken(getToken());
    setCurrentPageRaw('dashboard');
  };

  const handleLogout = () => {
    apiLogout();
    setShowLanding(true);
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

  const refreshServerAlerts = () => {
    getAlerts(true).then(setServerAlerts).catch(() => {});
  };

  const handleMarkAlertRead = (id) => {
    setServerAlerts(prev => prev.filter(a => a.id !== id));
    markAlertRead(id).catch(() => {});
  };

  const handleClearAllAlerts = () => {
    setServerAlerts([]);
    clearAllAlerts().catch(() => {});
  };

  const handleMarkAllAlertsRead = () => {
    setServerAlerts([]);
    markAllAlertsRead().catch(() => {});
  };

  const handleStartSimulation = (tickIntervalMs) =>
    startSimulation(tickIntervalMs).then(setSimulationStatus).catch(err => setDataError(err.message));
  const handleStopSimulation = () =>
    // The 4s poll below only runs while is_running is true, so a tick landing between the last poll
    // and the actual stop is otherwise never picked up — leaving stock/logs stale until a manual
    // reload, out of sync with Atlas and the product detail modal (both always read fresh from the
    // DB per-request). One final refresh here catches that last tick.
    stopSimulation().then((status) => { setSimulationStatus(status); refreshInventoryAndLogs(); }).catch(err => setDataError(err.message));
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
      refreshServerAlerts();
      apiFetch(`/forecast/weekly?mode=${chartMode}&period=${chartPeriod}`).then(setDynamicSalesData).catch(() => {});
    }, 4000);
    return () => clearInterval(dataInterval);
  }, [authToken, simulationStatus?.is_running, chartMode, chartPeriod]);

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
    refreshServerAlerts();
  }, [authToken]);

  useEffect(() => {
    if (!authToken) return;
    setForecastError('');
    // Only show the loading spinner if the request is still pending after 200ms — cached
    // responses return in ~50ms, so a fast toggle never flashes a spinner at all.
    const showLoadingTimer = setTimeout(() => setIsForecastLoading(true), 200);
    apiFetch(`/forecast/weekly?mode=${chartMode}&period=${chartPeriod}`)
      .then(setDynamicSalesData)
      .catch(err => setForecastError(err.message))
      .finally(() => {
        clearTimeout(showLoadingTimer);
        setIsForecastLoading(false);
      });
    return () => clearTimeout(showLoadingTimer);
  }, [authToken, chartMode, chartPeriod]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    const activeTheme = theme === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
    root.classList.add(activeTheme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('currency', currency);
  }, [currency]);

  useEffect(() => {
    i18n.changeLanguage(language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'he' ? 'rtl' : 'ltr';
    localStorage.setItem('language', language);
    // Best-effort: start loading the language-appropriate Atlas model in the background so it's
    // warm by the time the user actually asks it something (see local-ai/Atlas_Instructions.md's
    // "Hebrew query understanding" section). Gated on being logged in (the route requires auth) —
    // never awaited, never allowed to affect the language switch itself either way.
    if (authToken) warmUpAssistant(language);
  }, [language, authToken]);

  // AI-driven global restock: the server sizes every below-threshold product's reorder from
  // the forecasting model in one batched call (see backend/lib/restockRecommendation.js).
  // The UI asks for a purchase order ({ mode: 'purchase-order' }) instead of an instant
  // stock add, so inventory only moves when the order is received on the Purchase Orders
  // page. The instant endpoint behavior is unchanged for Atlas/simulator callers, which
  // don't send a mode. Returns { purchaseOrder, items, warning } for the Dashboard modal,
  // or false when there is nothing to order / the call failed.
  const handleGlobalRestock = async () => {
    let result;
    try {
      result = await apiFetch('/inventory/restock-all', {
        method: 'POST',
        body: JSON.stringify({ mode: 'purchase-order' }),
      });
    } catch {
      return false;
    }
    if (!result?.purchaseOrder || !result.items?.length) return false;
    refreshActivityLogs();
    return result;
  };

  const handleAtlasAction = (action) => {
    switch (action.type) {
      case 'NAVIGATE': if (currentPage !== action.payload) setCurrentPage(action.payload); break;
      case 'THEME': setTheme(action.payload); break;
      case 'CURRENCY': setCurrency(action.payload); break;
      case 'LANGUAGE': if (action.payload === 'he' || action.payload === 'en') setLanguage(action.payload); break;
      case 'EXPORT': window.print(); break;
      default: console.warn('Unknown action', action.type);
    }
  };

  // Lifted up from AtlasPage so its conversation survives navigating away and back — AtlasPage
  // used to call this hook itself, which meant its local `messages` state was destroyed every time
  // it unmounted (i.e. every time you left the Atlas tab), even though nothing about the
  // conversation should have required that. The floating widget (AtlasChat below) doesn't have
  // this problem since it's already always-mounted, so it keeps calling the hook itself — this is
  // a separate instance on purpose, not a shared one, per useAtlasChat's own "separate
  // conversations" design.
  const atlasAppState = { theme, currency, exchangeRateUsdToIls: appSettings.exchangeRateUsdToIls, isDemoMode, activePage: currentPage, chartMode, role: currentUser?.role };
  const atlasPageChat = useAtlasChat({ inventoryData, activityLogs, appState: atlasAppState, handleAction: handleAtlasAction, deadStockDays: appSettings.deadStockDays });

  if (!authToken && showLanding) {
    return (
      <Landing
        onOpenDemo={() => setShowLanding(false)}
        language={language}
        setLanguage={setLanguage}
        theme={theme}
        setTheme={setTheme}
      />
    );
  }
  if (!authToken) {
    return (
      <Login
        onLogin={handleLogin}
        language={language}
        setLanguage={setLanguage}
        onBack={() => setShowLanding(true)}
      />
    );
  }

  return (
    <AuthContext.Provider value={{ currentUser, setCurrentUser, onLogout: handleLogout, inventoryData, setCurrentPage, deadStockDays: appSettings.deadStockDays, serverAlerts, onMarkAlertRead: handleMarkAlertRead, onClearAllAlerts: handleClearAllAlerts, onMarkAllAlertsRead: handleMarkAllAlertsRead, isSidebarOpen, onToggleSidebar: () => setIsSidebarOpen(v => !v), onCloseSidebar: () => setIsSidebarOpen(false), language, setLanguage }}>
    <div className={`${(theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) ? 'dark' : ''} flex h-dvh bg-[#ECEEF5] dark:bg-slate-900 overflow-hidden font-sans transition-colors relative`}>
      <Sidebar currentPage={currentPage} setCurrentPage={setCurrentPage} currentUser={currentUser} onLogout={handleLogout} isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      <div className="flex-1 h-full overflow-y-auto">
        {isLoadingData && (
          <div className="bg-white/70 dark:bg-slate-800/70 text-[#555a75] dark:text-slate-300 text-sm font-semibold px-6 py-2 text-center">
            {t('banners.loadingData')}
          </div>
        )}
        {dataError && !isLoadingData && (
          <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 text-sm font-semibold px-6 py-2 text-center">
            {dataError}
          </div>
        )}
        {forecastError && currentPage === 'dashboard' && (
          <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 text-sm font-semibold px-6 py-2 text-center">
            {t('banners.aiForecastUnavailable', { error: forecastError })}
          </div>
        )}
        {simulationStatus?.is_running && (
          <div className="bg-white/70 dark:bg-slate-800/70 text-[#555a75] dark:text-slate-300 text-sm font-semibold px-6 py-2 text-center flex items-center justify-center gap-3">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            {t('banners.simulationRunning', { date: simulationStatus.current_date })}
            <button onClick={handleStopSimulation} className="underline hover:no-underline cursor-pointer">{t('banners.stop')}</button>
          </div>
        )}
        {simulationStatus && !simulationStatus.is_running && currentPage !== 'settings' && (
          <div className="bg-[#fdf6e3] dark:bg-amber-900/20 text-[#8a6d1a] dark:text-amber-200 border-b border-[#f0e3bb] dark:border-amber-800/40 text-sm font-semibold px-6 py-2 text-center flex flex-wrap items-center justify-center gap-3">
            {t('banners.simulationStopped')}
            <button onClick={() => setCurrentPage('settings')} className="underline hover:no-underline cursor-pointer">{t('banners.openSettings')}</button>
          </div>
        )}
        <ErrorBoundary>
          {currentPage === 'dashboard' && <Dashboard inventoryData={inventoryData} salesDemandData={dynamicSalesData} setCurrentPage={setCurrentPage} handleGlobalRestock={handleGlobalRestock} isDemoMode={isDemoMode} currency={currency} exchangeRateUsdToIls={appSettings.exchangeRateUsdToIls} chartMode={chartMode} setChartMode={setChartMode} chartPeriod={chartPeriod} setChartPeriod={setChartPeriod} isForecastLoading={isForecastLoading} handleAction={handleAtlasAction} deadStockDays={appSettings.deadStockDays} serverAlerts={serverAlerts} />}
          {currentPage === 'atlas' && <AtlasPage atlas={atlasPageChat} />}
          {currentPage === 'products' && <Inventory inventoryData={inventoryData} setInventoryData={setInventoryData} activeCategoryFilter={activeCategoryFilter} setActiveCategoryFilter={setActiveCategoryFilter} currency={currency} exchangeRateUsdToIls={appSettings.exchangeRateUsdToIls} onMutated={refreshActivityLogs} recentSales={recentSales} activityLogs={activityLogs} defaultThreshold={appSettings.defaultThreshold} />}
          {currentPage === 'purchaseOrders' && <PurchaseOrders inventoryData={inventoryData} currency={currency} exchangeRateUsdToIls={appSettings.exchangeRateUsdToIls} onMutated={refreshInventoryAndLogs} />}
          {currentPage === 'salesDesk' && <SalesDesk inventoryData={inventoryData} activityLogs={activityLogs} onMutated={refreshInventoryAndLogs} />}
          {currentPage === 'promotions' && <Promotions inventoryData={inventoryData} setCurrentPage={setCurrentPage} currency={currency} exchangeRateUsdToIls={appSettings.exchangeRateUsdToIls} onMutated={refreshInventoryAndLogs} />}
          {currentPage === 'counting' && <InventoryCounting inventoryData={inventoryData} onMutated={refreshInventoryAndLogs} />}
          {currentPage === 'logs' && <ActivityLogs activityLogs={activityLogs} setCurrentPage={setCurrentPage} onClearLogs={handleClearLogs} />}
          {currentPage === 'admin' && <Admin setCurrentPage={setCurrentPage} appSettings={appSettings} setAppSettings={setAppSettings} />}
          {currentPage === 'categories' && <Categories inventoryData={inventoryData} setCurrentPage={setCurrentPage} setActiveCategoryFilter={setActiveCategoryFilter} currency={currency} exchangeRateUsdToIls={appSettings.exchangeRateUsdToIls} isDemoMode={isDemoMode} deadStockDays={appSettings.deadStockDays} onMutated={refreshInventoryAndLogs} />}
          {currentPage === 'reports' && <Reports currency={currency} exchangeRateUsdToIls={appSettings.exchangeRateUsdToIls} isDemoMode={isDemoMode} inventoryData={inventoryData} />}
          {currentPage === 'alerts' && <Alerts inventoryData={inventoryData} deadStockDays={appSettings.deadStockDays} />}
          {currentPage === 'settings' && (
            <Settings
              currency={currency} setCurrency={setCurrency} theme={theme} setTheme={setTheme}
              language={language} setLanguage={setLanguage}
              simulationStatus={simulationStatus}
              onStartSimulation={handleStartSimulation}
              onStopSimulation={handleStopSimulation}
              onSetSimulationSpeed={handleSetSimulationSpeed}
            />
          )}
        </ErrorBoundary>
        {/* Clearance so page bottom rows scroll above the floating Atlas button (QA 2026-12-22) */}
        <div aria-hidden="true" className="h-24 shrink-0" />
      </div>
      <AtlasChat inventoryData={inventoryData} activityLogs={activityLogs} appState={atlasAppState} handleAction={handleAtlasAction} deadStockDays={appSettings.deadStockDays} />
    </div>
    </AuthContext.Provider>
  );
}

export default App;