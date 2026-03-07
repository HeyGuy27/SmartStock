import React from 'react';
import {
  ShoppingCart, RefreshCcw, Package, TrendingUp,
  AlertTriangle, ChevronRight, Bell, Plus, MoreHorizontal,
  Sparkles, Clock, Activity
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import Header from '../components/Header';

const Dashboard = ({ inventoryData, salesDemandData, setCurrentPage, handleGlobalRestock, isDemoMode, currency }) => {
  const [showToast, setShowToast] = React.useState(false);

  const onGlobalRestock = () => {
    const success = handleGlobalRestock();
    if (success) {
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    }
  };

  const formatMoney = (value) => {
    if (currency === 'ILS') return `₪${Math.round(value * 3.6).toLocaleString()}`;
    return `$${value.toLocaleString()}`;
  };

  let lowStockItems = inventoryData.filter(item => item.stock < item.threshold);
  const deadStockItems = inventoryData.filter(item => item.daysUnsold > 90);
  let capitalAtRisk = deadStockItems.reduce((acc, item) => acc + (item.revenuePotential || 0), 0);

  let activeSalesDemandData = [...salesDemandData];
  if (isDemoMode) {
    activeSalesDemandData = activeSalesDemandData.map(d => ({
      ...d,
      predicted: Math.round(d.predicted * 1.25)
    }));

    const extraAlerts = inventoryData.filter(item => item.stock >= item.threshold).slice(0, 2);
    lowStockItems = [...lowStockItems, ...extraAlerts];
  }

  const stats = [
    { title: 'Total Sales', value: formatMoney(12450), change: '+12%', color: 'bg-[#f97316]', icon: ShoppingCart },
    { title: 'Total Returns', value: formatMoney(450), change: '-2%', color: 'bg-[#1e3a8a]', icon: RefreshCcw },
    { title: 'Total Purchase', value: formatMoney(8100), change: '+5%', color: 'bg-[#14b8a6]', icon: Package },
    { title: 'Profit', value: formatMoney(3900), change: '+35%', color: 'bg-[#3b82f6]', icon: TrendingUp },
  ];

  const categoryData = [
    { name: 'Electronics', value: 45, color: '#3b82f6' },
    { name: 'Lifestyles', value: 25, color: '#14b8a6' },
    { name: 'Accessories', value: 30, color: '#f97316' },
  ];

  const topSelling = [
    { name: 'Classic Sunglasses', sku: 'SKU-099', sales: 120, growth: '+15%', img: '🕶️' },
    { name: 'Bluetooth Speaker', sku: 'SKU-104', sales: 85, growth: '+10%', img: '🔊' },
    { name: 'Fitness Band', sku: 'SKU-209', sales: 64, growth: '+8%', img: '⌚' },
  ];

  return (
    <div className="w-full font-sans pb-20 bg-[#F3F4F6] dark:bg-slate-900 transition-colors duration-300">
      <Header />

      <div className="p-8">
        {/* Inventory Warning Banner */}
        <div className={`${lowStockItems.length > 0 ? 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-900/50' : 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-900/50'} border rounded-[28px] p-6 mb-8 flex items-center justify-between animate-in slide-in-from-top duration-500 shadow-sm transition-colors`}>
          <div className="flex items-center gap-5">
            <div className={`w-14 h-14 ${lowStockItems.length > 0 ? 'bg-orange-100 dark:bg-orange-900/40' : 'bg-green-100 dark:bg-green-900/40'} rounded-2xl flex items-center justify-center`}>
              {lowStockItems.length > 0 ? <AlertTriangle className="text-orange-600 w-7 h-7" /> : <TrendingUp className="text-green-600 w-7 h-7" />}
            </div>
            <div>
              <h4 className={`font-bold text-lg ${lowStockItems.length > 0 ? 'text-orange-900 dark:text-orange-400' : 'text-green-900 dark:text-green-400'}`}>
                {lowStockItems.length > 0 ? 'Inventory Warning' : 'Optimal Levels'}
              </h4>
              <p className={lowStockItems.length > 0 ? 'text-orange-700 dark:text-orange-500/80' : 'text-green-700 dark:text-green-500/80'}>
                {lowStockItems.length > 0
                  ? `Action required: ${lowStockItems.length} items are performing below threshold.`
                  : 'All item stocks are performing at or above thresholds.'}
              </p>
            </div>
          </div>
          {lowStockItems.length > 0 && (
            <button onClick={onGlobalRestock} className="bg-white dark:bg-slate-800 text-orange-600 dark:text-orange-400 px-6 py-2.5 rounded-xl font-bold border border-orange-200 dark:border-orange-900/50 hover:bg-orange-100 dark:hover:bg-slate-700 transition-colors shadow-sm">
              Restock Now
            </button>
          )}
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          {stats.map((stat, i) => (
            <div key={i} className={`${stat.color} rounded-[28px] p-6 text-white shadow-xl shadow-slate-200/40 relative overflow-hidden group hover:translate-y-[-4px] transition-all`}>
              <div className="relative z-10">
                <p className="text-white/70 text-xs font-bold uppercase tracking-widest mb-1">{stat.title}</p>
                <h3 className="text-3xl font-bold mb-2">{stat.value}</h3>
                <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-medium">{stat.change} vs last month</span>
              </div>
              <stat.icon className="absolute right-[-10px] bottom-[-10px] w-24 h-24 text-white/10 group-hover:rotate-12 transition-transform" />
            </div>
          ))}
        </div>

        {/* Analytics Section (Charts) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-10">
          <div className="lg:col-span-2 bg-white dark:bg-slate-800 rounded-[32px] p-8 shadow-sm border border-slate-100/50 dark:border-slate-700 transition-colors duration-300">
            <div className="flex justify-between items-center mb-8">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                Sales & AI Demand Forecast {isDemoMode && <span className="text-[10px] bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full animate-pulse">Demo Active</span>}
              </h3>
            </div>
            <div style={{ height: '320px', width: '100%', minHeight: '320px' }}>
              <ResponsiveContainer width="100%" height="100%" debounce={1}>
                <AreaChart data={activeSalesDemandData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <Tooltip contentStyle={{ borderRadius: '20px', border: 'none', boxShadow: '0 25px 50px -12px rgb(0 0 0 / 0.15)' }} />
                  <Area type="monotone" dataKey="actual" stroke="#3b82f6" strokeWidth={4} fill="rgba(59, 130, 246, 0.05)" />
                  <Area type="monotone" dataKey="predicted" stroke="#f97316" strokeWidth={3} strokeDasharray="10 10" fill="transparent" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-[32px] p-8 shadow-sm border border-slate-100/50 dark:border-slate-700 flex flex-col transition-colors duration-300">
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-6">Top Categories</h3>
            <div style={{ height: '220px', width: '100%', minHeight: '220px' }}>
              <ResponsiveContainer width="100%" height="100%" debounce={1}>
                <PieChart>
                  <Pie data={categoryData} innerRadius={70} outerRadius={90} paddingAngle={8} dataKey="value">
                    {categoryData.map((entry, index) => <Cell key={index} fill={entry.color} cornerRadius={10} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-6 space-y-3">
              {categoryData.map(cat => (
                <div key={cat.name} className="flex justify-between items-center text-sm font-medium">
                  <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400"><div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }}></div>{cat.name}</span>
                  <span className="text-slate-800 dark:text-slate-200 font-bold">{cat.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Lists */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="bg-white dark:bg-slate-800 rounded-[32px] p-8 shadow-sm border border-slate-100/50 dark:border-slate-700 transition-colors duration-300">
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-8">Top Selling Products</h3>
            <div className="space-y-6">
              {topSelling.map((item, i) => (
                <div key={i} className="flex items-center justify-between group hover:bg-slate-50 dark:hover:bg-slate-700/50 p-2 rounded-2xl transition-all">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-slate-50 dark:bg-slate-700 rounded-2xl flex items-center justify-center text-3xl group-hover:scale-110 transition-transform">{item.img}</div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{item.name}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{item.sku}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-green-500 font-bold text-sm">{item.growth}</p>
                    <p className="text-[10px] text-slate-300 uppercase font-black tracking-widest">Trend</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-[32px] p-8 shadow-sm border border-slate-100/50 dark:border-slate-700 transition-colors duration-300">
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-8 flex items-center gap-2"><Clock className="w-5 h-5 text-orange-500" /> Dead Stock Risk</h3>
            <div className="space-y-6">
              {deadStockItems.length > 0 ? deadStockItems.map((item, i) => (
                <div key={i} className="flex flex-col gap-3 p-3 rounded-2xl border border-slate-50 dark:border-slate-700">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-white dark:bg-slate-700 rounded-xl flex items-center justify-center text-2xl shadow-sm">{item.img}</div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{item.name}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{item.id}</p>
                    </div>
                  </div>
                  <p className="text-xs text-orange-600 dark:text-orange-400 font-bold bg-orange-50 dark:bg-orange-900/20 px-2 py-1 rounded inline-block w-fit">{item.daysUnsold} days unsold</p>
                </div>
              )) : (
                <p className="text-slate-400 dark:text-slate-500 italic text-center py-10">No dead stock detected.</p>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-[32px] p-8 shadow-sm border border-slate-100/50 dark:border-slate-700 transition-colors duration-300">
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-8">Low Stock Monitor</h3>
            <div className="space-y-6">
              {lowStockItems.length > 0 ? lowStockItems.map((item, i) => (
                <div key={i} className="flex items-center justify-between p-2 rounded-2xl">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-red-50 dark:bg-red-900/20 rounded-2xl flex items-center justify-center text-3xl">{item.img}</div>
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-200">{item.name}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{item.id}</p>
                    </div>
                  </div>
                  <p className="text-red-500 dark:text-red-400 font-black text-sm">{item.stock} left</p>
                </div>
              )) : (
                <p className="text-green-500 dark:text-green-400 font-bold italic text-center py-10">All stock levels optimal.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;