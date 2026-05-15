import React, { useState, useEffect, useMemo } from 'react';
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
import { initialInventory } from './data';

const initialLogs = [
  { id: 1, timestamp: '2023-10-24 14:32:05', user: 'Guy Grinberg', empId: 'EMP-001', action: 'Inventory Update', item: 'Bluetooth Speaker', sku: 'SKU-104', change: '+42', deviceId: 'DEV-WIN-992', actionColor: 'bg-purple-100 text-purple-700', changeColor: 'bg-green-100 text-green-700' },
  { id: 2, timestamp: '2023-10-24 13:15:22', user: 'System API', empId: 'SYS-001', action: 'New Sale', item: 'Fitness Band', sku: 'SKU-209', change: '-2', deviceId: 'API-SHOPIFY', actionColor: 'bg-green-100 text-green-700', changeColor: 'bg-red-100 text-red-700' }
];

function App() {
  const [currentPage, setCurrentPage] = useState('login');
  const [inventoryData, setInventoryData] = useState(initialInventory);
  const [activityLogs, setActivityLogs] = useState(initialLogs);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('All Categories');
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [currency, setCurrency] = useState('USD');
  const [chartMode, setChartMode] = useState('units');
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'system');

  const dynamicSalesData = useMemo(() => {
    const totals = inventoryData.reduce((acc, item) => {
      const price = typeof item.price === 'string' ? parseFloat(item.price.replace('$', '')) || 0 : item.price;
      const soldUnits = Math.max(0, (parseInt(item.threshold) || 0) - (parseInt(item.stock) || 0));

      acc.units += soldUnits;
      acc.revenue += (soldUnits * price);
      acc.targetUnits += (parseInt(item.threshold) || 0);
      acc.targetRevenue += ((parseInt(item.threshold) || 0) * price);
      return acc;
    }, { units: 0, revenue: 0, targetUnits: 0, targetRevenue: 0 });

    const isRev = chartMode === 'revenue';
    const actualVal = isRev ? totals.revenue : totals.units;
    const targetVal = isRev ? totals.targetRevenue : totals.targetUnits;

    return [
      { name: 'Week 1', actual: Math.floor(actualVal * 0.7), predicted: Math.floor(targetVal * 0.8) },
      { name: 'Week 2', actual: Math.floor(actualVal * 0.85), predicted: Math.floor(targetVal * 0.82) },
      { name: 'Week 3', actual: Math.floor(actualVal * 0.92), predicted: Math.floor(targetVal * 0.85) },
      { name: 'Week 4', actual: Math.floor(actualVal), predicted: Math.floor(targetVal * 0.90) },
      { name: 'Week 5', actual: null, predicted: Math.floor(targetVal) },
    ];
  }, [inventoryData, chartMode]);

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

        return { ...item, stock: newStock };
      }
      return item;
    }));

    if (itemsRestocked > 0) {
      const newLog = { id: Date.now(), timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19), user: 'Guy Grinberg', empId: 'EMP-001', action: 'System Restock', item: `${itemsRestocked} Items Optimized`, sku: 'MULTIPLE', change: '+Bulk', deviceId: 'DEV-WIN-992', actionColor: 'bg-blue-100 text-blue-700', changeColor: 'bg-green-100 text-green-700' };
      setActivityLogs(prev => [newLog, ...prev]);
      
      // Group by supplier
      const poMap = {};
      restockedItems.forEach(item => {
        if (!poMap[item.supplierName]) {
          poMap[item.supplierName] = { supplierName: item.supplierName, leadTime: item.leadTime, totalCost: 0, items: [] };
        }
        const price = parseFloat(item.price.replace(/[^0-9.-]+/g,"")) || 0;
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

  if (currentPage === 'login') return <Login setCurrentPage={setCurrentPage} />;

  return (
    <div className={`${theme === 'dark' ? 'dark' : ''} flex h-screen bg-[#F3F4F6] dark:bg-slate-900 overflow-hidden font-sans transition-colors relative`}>
      <Sidebar currentPage={currentPage} setCurrentPage={setCurrentPage} />
      <div className="flex-1 h-full overflow-y-auto">
        <ErrorBoundary>
          {currentPage === 'dashboard' && <Dashboard inventoryData={inventoryData} salesDemandData={dynamicSalesData} setCurrentPage={setCurrentPage} handleGlobalRestock={handleGlobalRestock} isDemoMode={isDemoMode} currency={currency} chartMode={chartMode} setChartMode={setChartMode} handleAction={handleAtlasAction} />}
          {currentPage === 'products' && <Inventory inventoryData={inventoryData} setInventoryData={setInventoryData} activeCategoryFilter={activeCategoryFilter} setActiveCategoryFilter={setActiveCategoryFilter} currency={currency} />}
          {currentPage === 'promotions' && <Promotions inventoryData={inventoryData} setCurrentPage={setCurrentPage} currency={currency} />}
          {currentPage === 'logs' && <ActivityLogs activityLogs={activityLogs} setCurrentPage={setCurrentPage} />}
          {currentPage === 'admin' && <Admin setCurrentPage={setCurrentPage} />}
          {currentPage === 'categories' && <Categories inventoryData={inventoryData} setCurrentPage={setCurrentPage} setActiveCategoryFilter={setActiveCategoryFilter} currency={currency} isDemoMode={isDemoMode} />}
          {currentPage === 'reports' && <Reports currency={currency} isDemoMode={isDemoMode} inventoryData={inventoryData} />}
          {currentPage === 'settings' && <Settings isDemoMode={isDemoMode} setIsDemoMode={setIsDemoMode} currency={currency} setCurrency={setCurrency} theme={theme} setTheme={setTheme} />}
        </ErrorBoundary>
      </div>
      <AtlasChat inventoryData={inventoryData} activityLogs={activityLogs} appState={{ theme, currency, isDemoMode, activePage: currentPage, chartMode }} handleAction={handleAtlasAction} />
    </div>
  );
}

export default App;