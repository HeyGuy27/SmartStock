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
import { initialInventory, salesDemandData } from './data';

const initialLogs = [
  {
    id: 1,
    timestamp: '2023-10-24 14:32:05',
    user: 'Guy Grinberg',
    empId: 'EMP-001',
    action: 'Inventory Update',
    item: 'Bluetooth Speaker',
    sku: 'SKU-104',
    change: '+42',
    deviceId: 'DEV-WIN-992',
    actionColor: 'bg-purple-100 text-purple-700',
    changeColor: 'bg-green-100 text-green-700'
  },
  {
    id: 2,
    timestamp: '2023-10-24 13:15:22',
    user: 'System API',
    empId: 'SYS-001',
    action: 'New Sale',
    item: 'Fitness Band',
    sku: 'SKU-209',
    change: '-2',
    deviceId: 'API-SHOPIFY',
    actionColor: 'bg-green-100 text-green-700',
    changeColor: 'bg-red-100 text-red-700'
  },
  {
    id: 3,
    timestamp: '2023-10-24 10:05:11',
    user: 'Mike Ross',
    empId: 'EMP-015',
    action: 'New Sale',
    item: 'Classic Sunglasses',
    sku: 'SKU-099',
    change: '-1',
    deviceId: 'POS-TERM-03',
    actionColor: 'bg-green-100 text-green-700',
    changeColor: 'bg-red-100 text-red-700'
  },
  {
    id: 4,
    timestamp: '2023-10-23 16:45:00',
    user: 'Jessica Pearson',
    empId: 'EMP-001',
    action: 'Promotion Created',
    item: 'Leather Wallet',
    sku: 'SKU-112',
    change: '0',
    deviceId: 'DEV-MAC-105',
    actionColor: 'bg-orange-100 text-orange-700',
    changeColor: 'bg-blue-100 text-blue-700'
  },
  {
    id: 5,
    timestamp: '2023-10-23 09:30:15',
    user: 'Sarah Chen',
    empId: 'EMP-042',
    action: 'Threshold Changed',
    item: 'Water Bottle',
    sku: 'SKU-311',
    change: '0',
    deviceId: 'DEV-WIN-992',
    actionColor: 'bg-blue-100 text-blue-700',
    changeColor: 'bg-blue-100 text-blue-700'
  }
];

function App() {
  const [currentPage, setCurrentPage] = useState('login');
  const [inventoryData, setInventoryData] = useState(initialInventory);
  const [activityLogs, setActivityLogs] = useState(initialLogs);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('All Categories');
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [currency, setCurrency] = useState('USD');
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('theme') || 'system';
  });

  // Apply Theme logic
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');

    if (theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      root.classList.add(systemTheme);
    } else {
      root.classList.add(theme);
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const handleGlobalRestock = () => {
    let itemsRestocked = 0;
    
    setInventoryData(prevData => {
      const newData = [...prevData];
      for (let i = 0; i < newData.length; i++) {
        const currentItem = newData[i];
        // Data Integrity: Parse ints, guard against NaN and negatives
        const currentStock = parseInt(currentItem.stock) || 0;
        const currentThreshold = parseInt(currentItem.threshold) || 0;

        if (currentStock < currentThreshold) {
          const newStockRaw = currentThreshold + 5 + Math.ceil(0.1 * currentThreshold);
          const newStockAmount = Math.max(0, Math.floor(newStockRaw));
          
          newData[i] = { 
            ...currentItem, 
            stock: newStockAmount 
          };
          itemsRestocked++;
        }
      }
      return newData;
    });

    if (itemsRestocked > 0) {
      const newLog = {
        id: Date.now(),
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
        user: 'Guy Grinberg',
        empId: 'EMP-001',
        action: 'System Restock',
        item: `${itemsRestocked} Items Optimized`,
        sku: 'MULTIPLE',
        change: '+Bulk',
        deviceId: 'DEV-WIN-992',
        actionColor: 'bg-blue-100 text-blue-700',
        changeColor: 'bg-green-100 text-green-700'
      };
      setActivityLogs(prev => [newLog, ...prev]);
      return true;
    }
    return false;
  };

  const handleAtlasAction = (action) => {
    switch(action.type) {
      case 'NAVIGATE':
        setCurrentPage(action.payload);
        break;
      case 'THEME':
        setTheme(action.payload);
        break;
      case 'CURRENCY':
        setCurrency(action.payload);
        break;
      case 'EXPORT':
        // Simulation for an export
        window.print();
        break;
      default:
        console.warn('Unknown action type from Atlas', action.type);
    }
  };

  if (currentPage === 'login') return <Login setCurrentPage={setCurrentPage} />;

  return (
    <div className={`${theme === 'dark' ? 'dark' : ''} flex h-screen bg-[#F3F4F6] dark:bg-slate-900 overflow-hidden font-sans transition-colors duration-300 relative`}>
      <Sidebar currentPage={currentPage} setCurrentPage={setCurrentPage} />

      {/* Scrollable Content Area */}
      <div className="flex-1 h-full overflow-y-auto bg-[#F3F4F6] dark:bg-slate-900 transition-colors duration-300">
        <ErrorBoundary>
          {currentPage === 'dashboard' && (
          <Dashboard 
            inventoryData={inventoryData} 
            salesDemandData={salesDemandData} 
            setCurrentPage={setCurrentPage} 
            handleGlobalRestock={handleGlobalRestock} 
            isDemoMode={isDemoMode}
            currency={currency}
          />
        )}
        {currentPage === 'products' && (
          <Inventory 
            inventoryData={inventoryData} 
            setInventoryData={setInventoryData} 
            activeCategoryFilter={activeCategoryFilter}
            setActiveCategoryFilter={setActiveCategoryFilter}
            currency={currency}
          />
        )}
        {currentPage === 'promotions' && (
          <Promotions inventoryData={inventoryData} setCurrentPage={setCurrentPage} currency={currency} />
        )}
        {currentPage === 'logs' && (
          <ActivityLogs activityLogs={activityLogs} setCurrentPage={setCurrentPage} />
        )}
        {currentPage === 'admin' && (
          <Admin setCurrentPage={setCurrentPage} />
        )}
        {currentPage === 'categories' && (
          <Categories 
            inventoryData={inventoryData} 
            setCurrentPage={setCurrentPage} 
            setActiveCategoryFilter={setActiveCategoryFilter}
            currency={currency}
            isDemoMode={isDemoMode}
          />
        )}
        {currentPage === 'reports' && (
          <Reports currency={currency} isDemoMode={isDemoMode} />
        )}
        {currentPage === 'settings' && (
          <Settings 
            isDemoMode={isDemoMode} 
            setIsDemoMode={setIsDemoMode} 
            currency={currency} 
            setCurrency={setCurrency} 
            theme={theme}
            setTheme={setTheme}
          />
        )}
        </ErrorBoundary>
      </div>

      {/* Atlas AI Assistant */}
      <AtlasChat 
        inventoryData={inventoryData}
        activityLogs={activityLogs}
        appState={{ theme, currency, isDemoMode, activePage: currentPage }}
        handleAction={handleAtlasAction}
      />
    </div>
  );
}

export default App;