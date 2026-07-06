import React, { useMemo } from 'react';
import {
  Package,
  TrendingUp,
  AlertTriangle,
  Search,
  Bell,
  ChevronDown,
  Sparkles,
  ArrowRight,
  Monitor,
  HeartPulse,
  Watch
} from 'lucide-react';
import Header from '../components/Header';

const CATEGORY_CONFIG = {
  'Electronics': {
    icon: Monitor,
    color: 'blue',
    salesShare: '45%',
    aiInsight: "Predicted 15% growth next month. Recommend increasing safety stock for top 3 items."
  },
  'Lifestyles': {
    icon: HeartPulse,
    color: 'teal',
    salesShare: '30%',
    aiInsight: "Steady demand. Consider cross-selling water bottles with fitness bands."
  },
  'Accessories': {
    icon: Watch,
    color: 'orange',
    salesShare: '25%',
    aiInsight: "High stagnation detected. Recommend a category-wide 15% clearance sale."
  }
};

export default function Categories({ inventoryData, setCurrentPage, setActiveCategoryFilter, currency, isDemoMode, deadStockDays = 90 }) {
  const categoryStats = useMemo(() => {
    const stats = {
      'Electronics': { skus: 0, value: 0, items: [], lowStockCount: 0, outOfStockCount: 0, deadStockRisk: null, lowStockItem: null, outOfStockItem: null },
      'Lifestyles': { skus: 0, value: 0, items: [], lowStockCount: 0, outOfStockCount: 0, deadStockRisk: null, lowStockItem: null, outOfStockItem: null },
      'Accessories': { skus: 0, value: 0, items: [], lowStockCount: 0, outOfStockCount: 0, deadStockRisk: null, lowStockItem: null, outOfStockItem: null },
    };

    inventoryData.forEach(item => {
      const cat = item.category;
      if (!stats[cat]) return;

      const priceValue = (typeof item.price === 'string' ? parseFloat(item.price.replace('$', '')) : item.price) || 0;
      stats[cat].skus += 1;
      stats[cat].value += (priceValue * item.stock);
      stats[cat].items.push(item);

      if (item.stock === 0) {
        stats[cat].outOfStockCount += 1;
        stats[cat].outOfStockItem = item;
      } else if (item.stock < item.threshold) {
        stats[cat].lowStockCount += 1;
        stats[cat].lowStockItem = item;
      }

      if (item.daysUnsold >= deadStockDays) {
        if (!stats[cat].deadStockRisk || item.daysUnsold > stats[cat].deadStockRisk.daysUnsold) {
          stats[cat].deadStockRisk = item;
        }
      }
    });

    return stats;
  }, [inventoryData, deadStockDays]);

  const handleManageItems = (category) => {
    setActiveCategoryFilter(category);
    setCurrentPage('products');
  };

  const handlePromoteCategory = () => {
    setCurrentPage('promotions');
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#F3F4F6] dark:bg-slate-900">
      <Header pageTitleSearchPlaceholder="Search across categories..." />

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

        {/* Title Section */}
        <div>
          <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight flex items-center gap-3">
            Category Analytics
            <span className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> AI Forecasting Active
            </span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium">Strategic overview of warehouse departments and inventory health.</p>
        </div>

        {/* Categories Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {Object.entries(CATEGORY_CONFIG).map(([catName, config]) => {
            const stats = categoryStats[catName];
            const Icon = config.icon;

            const colorTokens = {
              'blue': { bg: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-600 dark:text-blue-300', border: 'border-blue-200 dark:border-blue-800/50', fill: 'bg-blue-500' },
              'teal': { bg: 'bg-teal-50 dark:bg-teal-900/20', text: 'text-teal-600 dark:text-teal-300', border: 'border-teal-200 dark:border-teal-800/50', fill: 'bg-teal-500' },
              'orange': { bg: 'bg-orange-50 dark:bg-orange-900/20', text: 'text-orange-600 dark:text-orange-300', border: 'border-orange-200 dark:border-orange-800/50', fill: 'bg-orange-500' }
            };
            const cT = colorTokens[config.color];

            const totalItems = stats.skus;
            const healthyItems = totalItems - stats.lowStockCount - stats.outOfStockCount;
            const healthPercentage = totalItems > 0 ? Math.round((healthyItems / totalItems) * 100) : 0;

            return (
              <div key={catName} className="bg-white dark:bg-slate-800 rounded-[32px] p-8 shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col transition-all hover:shadow-md group">

                {/* Header Card */}
                <div className="flex justify-between items-start mb-6">
                  <div className={`w-14 h-14 ${cT.bg} ${cT.text} rounded-2xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform`}>
                    <Icon className="w-7 h-7" />
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 shadow-inner">
                    <TrendingUp className="w-3.5 h-3.5" />
                    {config.salesShare} of Sales
                  </div>
                </div>

                <h2 className="text-2xl font-black text-slate-800 dark:text-slate-200 tracking-tight mb-2">{catName}</h2>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-700">
                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Total SKUs</p>
                    <p className="text-2xl font-black text-slate-800 dark:text-slate-200">{stats.skus}</p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-700">
                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Total Value</p>
                    <p className="text-2xl font-black text-[#1e3a8a] dark:text-blue-400">
                      {currency === 'ILS' ? `₪${Math.round(stats.value * 3.6).toLocaleString()}` : `$${stats.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    </p>
                  </div>
                </div>

                <div className="mb-6">
                  <div className="flex justify-between items-end mb-2">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Inventory Health</span>
                    <span className={`text-sm font-black ${healthPercentage < 50 ? 'text-orange-500 dark:text-orange-400' : 'text-green-500 dark:text-green-400'}`}>{healthPercentage}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${healthPercentage < 50 ? 'bg-orange-400' : 'bg-green-400'}`}
                      style={{ width: `${healthPercentage}%` }}
                    ></div>
                  </div>
                </div>

                <div className="space-y-3 mb-8">
                  {stats.outOfStockItem && (
                    <div className="flex items-start gap-2 text-sm">
                      <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-slate-700 dark:text-slate-300">{stats.outOfStockItem.id}</span>
                        <span className="text-slate-500 dark:text-slate-400"> ({stats.outOfStockItem.name}) is <span className="font-bold text-red-600 dark:text-red-400">Out of Stock</span>.</span>
                      </div>
                    </div>
                  )}
                  {stats.lowStockItem && !stats.outOfStockItem && (
                    <div className="flex items-start gap-2 text-sm">
                      <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-slate-700 dark:text-slate-300">{stats.lowStockItem.id}</span>
                        <span className="text-slate-500 dark:text-slate-400"> ({stats.lowStockItem.name}) is in <span className="font-bold text-orange-600 dark:text-orange-400">Low Stock</span>.</span>
                      </div>
                    </div>
                  )}
                  {stats.deadStockRisk && catName === 'Accessories' && (
                    <div className="flex items-start gap-2 text-sm">
                      <AlertTriangle className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-slate-700 dark:text-slate-300">{stats.deadStockRisk.id}</span>
                        <span className="text-slate-500 dark:text-slate-400"> Is a <span className="font-bold text-purple-600 dark:text-purple-400">Dead Stock Risk</span> ({stats.deadStockRisk.daysUnsold} days).</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-auto bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 border border-blue-100 dark:border-blue-800/50 p-4 rounded-2xl mb-6 relative overflow-hidden">
                  <div className="flex items-center gap-2 mb-2 relative z-10">
                    <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-bold text-blue-800 dark:text-blue-300 uppercase tracking-wider">AI Strategic Insight</span>
                  </div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300 relative z-10 leading-snug">
                    {config.aiInsight}
                  </p>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => handleManageItems(catName)}
                    className="flex-1 bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 hover:border-[#1e3a8a] dark:hover:border-blue-400 hover:text-[#1e3a8a] dark:hover:text-blue-400 text-slate-600 dark:text-slate-300 font-bold py-3 text-sm rounded-xl transition-colors flex items-center justify-center gap-2"
                  >
                    <Package className="w-4 h-4" /> Manage
                  </button>
                  <button
                    onClick={() => handlePromoteCategory()}
                    className="bg-[#f97316] hover:bg-[#ea580c] text-white font-bold px-5 py-3 rounded-xl transition-colors shadow-sm"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}