import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation, Trans } from 'react-i18next';
import {
  Package,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Plus,
  Trash2,
  PackageSearch,
  Pencil,
} from 'lucide-react';
import Header from '../components/Header';
import ConfirmModal from '../components/ConfirmModal';
import AddCategoryModal from '../components/AddCategoryModal';
import MoveProductsModal from '../components/MoveProductsModal';
import EditCategoryModal from '../components/EditCategoryModal';
import { formatMoney } from '../utils/formatMoney';
import { getCategoryInsight } from '../utils/categoryInsight';
import { colorTokensFor, iconFor } from '../utils/categoryColors';
import { getCategories, deleteCategory, apiFetch } from '../api';

export default function Categories({ inventoryData, setCurrentPage, setActiveCategoryFilter, currency, exchangeRateUsdToIls, isDemoMode, deadStockDays = 90, onMutated }) {
  const { t } = useTranslation('categories');
  const [categories, setCategories] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [aiAvailable, setAiAvailable] = useState(null);

  const refreshCategories = () => {
    getCategories().then(setCategories).catch((err) => setLoadError(err.message));
  };

  useEffect(() => {
    refreshCategories();
    apiFetch('/ai/status').then((r) => setAiAvailable(r.available === true)).catch(() => setAiAvailable(false));
  }, []);

  const handleMutated = () => {
    refreshCategories();
    onMutated && onMutated();
  };

  const categoryStats = useMemo(() => {
    const stats = {};
    categories.forEach((c) => {
      stats[c.name] = { skus: 0, value: 0, items: [], lowStockCount: 0, outOfStockCount: 0, deadStockRisk: null, lowStockItem: null, outOfStockItem: null };
    });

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
  }, [inventoryData, deadStockDays, categories]);

  const totalValue = useMemo(
    () => Object.values(categoryStats).reduce((sum, s) => sum + s.value, 0),
    [categoryStats]
  );

  const handleManageItems = (category) => {
    setActiveCategoryFilter(category);
    setCurrentPage('products');
  };

  const handlePromoteCategory = () => {
    setCurrentPage('promotions');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCategory(deleteTarget);
      setDeleteTarget(null);
      handleMutated();
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const deleteTargetCount = deleteTarget ? (categoryStats[deleteTarget]?.skus ?? 0) : 0;

  return (
    <div className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900">
      <Header pageTitleSearchPlaceholder={t('page.searchPlaceholder')} />

      {/* Main Content */}
      <div className="flex-1 overflow-auto p-8 space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

        {/* Title Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight flex items-center gap-3">
              {t('page.title')}
              {aiAvailable !== null && (
              <span className={`${aiAvailable ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400'} text-xs px-2.5 py-1 rounded-full font-bold uppercase tracking-wider flex items-center gap-1`}>
                <Sparkles className="w-3 h-3" /> {t(aiAvailable ? 'page.aiForecastingBadge' : 'page.aiForecastingUnavailableBadge')}
              </span>
              )}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium">{t('page.subtitle')}</p>
          </div>
          <button
            onClick={() => setIsAddOpen(true)}
            className="bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold px-5 py-3 rounded-xl transition-colors shadow-sm flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> {t('page.addCategory')}
          </button>
        </div>

        {loadError && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm rounded-lg px-4 py-3">
            {loadError}
          </div>
        )}

        {/* Categories Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {categories.map((cat) => {
            const catName = cat.name;
            const stats = categoryStats[catName] || { skus: 0, value: 0, lowStockCount: 0, outOfStockCount: 0, deadStockRisk: null, lowStockItem: null, outOfStockItem: null };
            const Icon = iconFor(cat.icon);
            const cT = colorTokensFor(cat.color);

            const totalItems = stats.skus;
            const healthyItems = totalItems - stats.lowStockCount - stats.outOfStockCount;
            const healthPercentage = totalItems > 0 ? Math.round((healthyItems / totalItems) * 100) : 0;
            const salesShare = totalValue > 0 ? Math.round((stats.value / totalValue) * 100) : 0;
            const isProtected = catName === 'Uncategorized';

            return (
              <div key={catName} className="bg-white dark:bg-slate-800 rounded-2xl p-8 shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col transition-all hover:shadow-md group">

                {/* Header Card */}
                <div className="flex justify-between items-start mb-6">
                  <div className={`w-14 h-14 ${cT.bg} ${cT.text} rounded-2xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform`}>
                    <Icon className="w-7 h-7" />
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <div className="bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 shadow-inner">
                      <TrendingUp className="w-3.5 h-3.5" />
                      {t('page.salesShare', { percent: salesShare })}
                    </div>
                    {!cat.trainedForForecast && (
                      <div className="bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800/50">
                        {t('page.forecastsPending')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-2xl font-black text-slate-800 dark:text-slate-200 tracking-tight">{catName}</h2>
                  {!isProtected && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setEditTarget(cat)}
                        title={t('page.editCategoryTooltip')}
                        className="p-2 text-slate-300 dark:text-slate-600 hover:text-[#1e3a8a] dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(catName)}
                        title={t('page.deleteCategoryTooltip')}
                        className="p-2 text-slate-300 dark:text-slate-600 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-700">
                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">{t('page.totalSkus')}</p>
                    <p className="text-2xl font-black text-slate-800 dark:text-slate-200">{stats.skus}</p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-700">
                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">{t('page.totalValue')}</p>
                    <p className="text-2xl font-black text-[#1e3a8a] dark:text-blue-400">
                      {formatMoney(stats.value, currency, exchangeRateUsdToIls)}
                    </p>
                  </div>
                </div>

                <div className="mb-6">
                  <div className="flex justify-between items-end mb-2">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t('page.inventoryHealth')}</span>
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
                        <span className="text-slate-500 dark:text-slate-400">
                          <Trans
                            t={t}
                            i18nKey="page.outOfStockLine"
                            values={{ name: stats.outOfStockItem.name }}
                            components={{ bold: <span className="font-bold text-red-600 dark:text-red-400" /> }}
                          />
                        </span>
                      </div>
                    </div>
                  )}
                  {stats.lowStockItem && !stats.outOfStockItem && (
                    <div className="flex items-start gap-2 text-sm">
                      <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-slate-700 dark:text-slate-300">{stats.lowStockItem.id}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          <Trans
                            t={t}
                            i18nKey="page.lowStockLine"
                            values={{ name: stats.lowStockItem.name }}
                            components={{ bold: <span className="font-bold text-orange-600 dark:text-orange-400" /> }}
                          />
                        </span>
                      </div>
                    </div>
                  )}
                  {stats.deadStockRisk && (
                    <div className="flex items-start gap-2 text-sm">
                      <AlertTriangle className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-slate-700 dark:text-slate-300">{stats.deadStockRisk.id}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          <Trans
                            t={t}
                            i18nKey="page.deadStockRiskLine"
                            values={{ days: stats.deadStockRisk.daysUnsold }}
                            components={{ bold: <span className="font-bold text-purple-600 dark:text-purple-400" /> }}
                          />
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-auto bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 border border-blue-100 dark:border-blue-800/50 p-4 rounded-2xl mb-6 relative overflow-hidden">
                  <div className="flex items-center gap-2 mb-2 relative z-10">
                    <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-bold text-blue-800 dark:text-blue-300 uppercase tracking-wider">{t('page.aiStrategicInsight')}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300 relative z-10 leading-snug">
                    {getCategoryInsight(catName, stats, (v) => formatMoney(v, currency, exchangeRateUsdToIls), t)}
                  </p>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => handleManageItems(catName)}
                    title={t('page.manageTooltip')}
                    className="flex-1 bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 hover:border-[#1e3a8a] dark:hover:border-blue-400 hover:text-[#1e3a8a] dark:hover:text-blue-400 text-slate-600 dark:text-slate-300 font-bold py-3 text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Package className="w-4 h-4" /> {t('page.manageButton')}
                  </button>
                  <button
                    onClick={() => setMoveTarget(catName)}
                    title={t('page.moveTooltip')}
                    className="bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 hover:border-[#1e3a8a] dark:hover:border-blue-400 hover:text-[#1e3a8a] dark:hover:text-blue-400 text-slate-600 dark:text-slate-300 font-bold px-4 py-3 rounded-xl transition-colors cursor-pointer"
                  >
                    <PackageSearch className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handlePromoteCategory()}
                    title={t('page.promoteTooltip')}
                    className="bg-[#f97316] hover:bg-[#ea580c] text-white font-bold px-5 py-3 rounded-xl transition-colors shadow-sm cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4 rtl:-scale-x-100" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <AddCategoryModal
        open={isAddOpen}
        products={inventoryData}
        onClose={() => setIsAddOpen(false)}
        onCreated={handleMutated}
      />

      <MoveProductsModal
        open={!!moveTarget}
        targetCategory={moveTarget}
        products={inventoryData}
        onClose={() => setMoveTarget(null)}
        onMoved={handleMutated}
      />

      <EditCategoryModal
        open={!!editTarget}
        category={editTarget}
        products={inventoryData}
        onClose={() => setEditTarget(null)}
        onSaved={handleMutated}
      />

      <ConfirmModal
        open={!!deleteTarget}
        title={t('page.deleteModal.title', { name: deleteTarget })}
        message={
          deleteTargetCount > 0
            ? t('page.deleteModal.messageWithProducts', { count: deleteTargetCount })
            : t('page.deleteModal.messageEmpty')
        }
        confirmLabel={deleting ? t('page.deleteModal.deletingLabel') : t('page.deleteModal.confirmLabel')}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </div>
  );
}
