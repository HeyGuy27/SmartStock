import React, { useEffect, useState } from 'react';
import { useTranslation, Trans } from 'react-i18next';
import {
  Search,
  Bell,
  User,
  LayoutDashboard,
  Box,
  Tags,
  FileText,
  Settings,
  ChevronDown,
  TicketPercent,
  Download,
  Upload,
  Filter,
  Plus,
  Minus,
  Edit2,
  Trash2,
  X,
  AlertTriangle,
  History,
  Zap,
  CheckCircle2,
  ShoppingCart,
  PackagePlus,
  Sparkles,
  Loader2,
  QrCode
} from 'lucide-react';
import Header from '../components/Header';
import ProductInsightModal from '../components/ProductInsightModal';
import SortableTh from '../components/SortableTh';
import StockDecreaseReasonModal from '../components/StockDecreaseReasonModal';
import ProductQrModal from '../components/ProductQrModal';
import ImportCsvModal from '../components/ImportCsvModal';
import { apiFetch, mapProductFromApi, getCategories } from '../api';
import { formatMoney as sharedFormatMoney } from '../utils/formatMoney';
import { categoryBadgeClasses } from '../utils/categoryColors';
import useModalDismiss from '../hooks/useModalDismiss';
import { useAuth } from '../AuthContext';

const STATUS_RANK = { 'Out of Stock': 0, 'Low Stock': 1, 'In Stock': 2 };

const RESTOCK_ACTIONS = new Set(['Auto Restock', 'Restock', 'System Restock']);

export default function Inventory({ setCurrentPage, inventoryData, setInventoryData, activeCategoryFilter = 'All Categories', setActiveCategoryFilter, currency, exchangeRateUsdToIls, onMutated, recentSales = [], activityLogs = [], defaultThreshold = 20 }) {
  useModalDismiss(() => { setIsAddModalOpen(false); setDeleteItemLocation(null); setEditItem(null); }, true);
  const { t } = useTranslation('inventory');
  const { currentUser } = useAuth();
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    getCategories().then(setCategories).catch(() => {});
  }, []);

  const categoryBadgeFor = (categoryName) => {
    const cat = categories.find((c) => c.name === categoryName);
    return categoryBadgeClasses(cat?.color);
  };
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [deleteItemLocation, setDeleteItemLocation] = useState(null); // stores item ID to delete
  const [restockSuccess, setRestockSuccess] = useState(null); // stores item ID for success animation
  const [restockPendingIds, setRestockPendingIds] = useState(() => new Set()); // item IDs awaiting the AI-driven restock response
  const [searchQuery, setSearchQuery] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [newProduct, setNewProduct] = useState({ name: '', hebrewName: '', sku: '', category: '', stock: '', threshold: String(defaultThreshold), price: '' });
  const [insightSku, setInsightSku] = useState(null);
  const [stockStatusFilter, setStockStatusFilter] = useState('All');
  const [editItem, setEditItem] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', hebrewName: '', category: '', price: '', threshold: '' });
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [sortBy, setSortBy] = useState(null);
  const [sortDir, setSortDir] = useState('desc');
  const [decreaseModal, setDecreaseModal] = useState(null); // { id, itemName, previousStock, newStock }
  const [isSavingDecrease, setIsSavingDecrease] = useState(false);
  const [qrModalItem, setQrModalItem] = useState(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const statusOf = (item) => {
    if (item.stock === 0) return 'Out of Stock';
    if (item.stock < item.threshold) return 'Low Stock';
    return 'In Stock';
  };

  // Filter Data based on activeCategoryFilter, searchQuery, and stockStatusFilter
  const filteredData = inventoryData.filter(item => {
    const matchesCategory = activeCategoryFilter === 'All Categories' || item.category === activeCategoryFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch = !searchQuery || item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
    const matchesStatus = stockStatusFilter === 'All' || statusOf(item) === stockStatusFilter;
    return matchesCategory && matchesSearch && matchesStatus;
  });

  const sortedData = sortBy ? [...filteredData].sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    switch (sortBy) {
      case 'name': return a.name.localeCompare(b.name) * dir;
      case 'category': return a.category.localeCompare(b.category) * dir;
      case 'stock': return (a.stock - b.stock) * dir;
      case 'price': return (Number(a.price) - Number(b.price)) * dir;
      case 'status': return (STATUS_RANK[statusOf(a)] - STATUS_RANK[statusOf(b)]) * dir;
      default: return 0;
    }
  }) : filteredData;

  const handleSort = (key) => {
    if (sortBy === key) setSortDir(d => (d === 'desc' ? 'asc' : 'desc'));
    else { setSortBy(key); setSortDir('desc'); }
  };

  const openEditModal = (item) => {
    setEditForm({ name: item.name, hebrewName: item.hebrewName || '', category: item.category, price: item.price, threshold: item.threshold });
    setEditItem(item);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editItem) return;
    setIsSavingEdit(true);
    setActionError('');
    try {
      const updated = await apiFetch(`/inventory/${editItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editForm.name.trim(),
          hebrewName: editForm.hebrewName.trim(),
          category: editForm.category,
          price: Number(editForm.price) || 0,
          threshold: Number(editForm.threshold) || 0,
        }),
      });
      setInventoryData(prev => prev.map(i => (i.id === editItem.id ? mapProductFromApi(updated) : i)));
      setEditItem(null);
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Handle Quick Stepper (+/-) — optimistic update, reverted if the API call fails
  const applyStockChange = async (id, previousStock, newStock, decreaseReason, decreaseNote) => {
    setInventoryData(prevData => prevData.map(i => (i.id === id ? { ...i, stock: newStock } : i)));
    setActionError('');
    try {
      await apiFetch(`/inventory/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stock: newStock, ...(decreaseReason ? { decreaseReason, decreaseNote } : {}) }),
      });
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
      setInventoryData(prevData => prevData.map(i => (i.id === id ? { ...i, stock: previousStock } : i)));
    }
  };

  // Increases fire immediately as before; decreases open a reason modal first, so a legitimate
  // correction can be told apart from suspected theft (see StockDecreaseReasonModal).
  const updateStock = async (id, change) => {
    const item = inventoryData.find(i => i.id === id);
    if (!item) return;
    const previousStock = item.stock;
    const newStock = Math.max(0, previousStock + change);
    if (newStock === previousStock) return;
    if (change < 0) {
      setDecreaseModal({ id, itemName: item.name, previousStock, newStock });
      return;
    }
    await applyStockChange(id, previousStock, newStock);
  };

  const handleConfirmDecrease = async (reason, note) => {
    if (!decreaseModal) return;
    setIsSavingDecrease(true);
    await applyStockChange(decreaseModal.id, decreaseModal.previousStock, decreaseModal.newStock, reason, note);
    setIsSavingDecrease(false);
    setDecreaseModal(null);
  };

  // AI-driven restock: the server sizes the reorder from the forecasting model (see
  // backend/lib/restockRecommendation.js), so the quantity isn't known until it responds —
  // no optimistic update, just a pending state while the AI round-trip is in flight.
  // The UI orders a purchase order ({ mode: 'purchase-order' }) instead of adding stock
  // instantly; stock moves when the order is received on the Purchase Orders page. The
  // instant behavior remains for Atlas/simulator callers that send no mode.
  const handleQuickRestock = async (id) => {
    setActionError('');
    setActionNotice('');
    setRestockPendingIds(prev => new Set(prev).add(id));
    try {
      const result = await apiFetch(`/inventory/${id}/restock`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'purchase-order' }),
      });
      const warning = result.warning?.duplicateOpenSkus?.length > 0
        ? ` ${t('restockOrder.duplicateWarning', { skus: result.warning.duplicateOpenSkus.join(', ') })}`
        : '';
      setActionNotice(
        t('restockOrder.placed', { id: result.purchaseOrder.id, qty: result.restockMeta.recommendedQty }) + warning,
      );
      onMutated?.();
      setRestockSuccess(id);
      setTimeout(() => setRestockSuccess(null), 2000);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setRestockPendingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  // Handle Delete Confirmation
  const handleDeleteConfirm = async () => {
    if (!deleteItemLocation) return;
    const id = deleteItemLocation;
    setDeleteItemLocation(null);
    setActionError('');
    try {
      await apiFetch(`/inventory/${id}`, { method: 'DELETE' });
      setInventoryData(prevData => prevData.filter(item => item.id !== id));
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
    }
  };

  // Handle Add Product form submit
  const handleAddProduct = async (e) => {
    e.preventDefault();
    setActionError('');
    setIsSavingProduct(true);
    try {
      const created = await apiFetch('/inventory', {
        method: 'POST',
        body: JSON.stringify({
          id: newProduct.sku.trim(),
          name: newProduct.name.trim(),
          hebrewName: newProduct.hebrewName.trim(),
          category: newProduct.category,
          stock: Number(newProduct.stock) || 0,
          threshold: Number(newProduct.threshold) || 0,
          price: Number(newProduct.price) || 0,
          img: '📦',
        }),
      });
      setInventoryData(prevData => [...prevData, mapProductFromApi(created)]);
      setIsAddModalOpen(false);
      setNewProduct({ name: '', hebrewName: '', sku: '', category: '', stock: '', threshold: '', price: '' });
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setIsSavingProduct(false);
    }
  };

  // Determine Status Badge
  const getStatusBadge = (stock, threshold) => {
    if (stock === 0) {
      return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap bg-[#fdecec] text-[#c62f2f]">{t('status.outOfStock')}</span>;
    }
    if (stock < threshold) {
      return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap bg-[#fdf3e0] text-[#b54708]">{t('status.lowStock')}</span>;
    }
    return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap bg-[#e5f6ee] text-[#1e9e6a]">{t('status.inStock')}</span>;
  };

  // Currency Formatter Helper (price may arrive as a numeric value from the API or a legacy '$120.00' string)
  const formatMoney = (price) => {
    if (price === null || price === undefined || price === '') return '';
    const val = typeof price === 'string' ? parseFloat(price.replace(/[^0-9.-]+/g, '')) : price;
    if (isNaN(val)) return String(price);
    return sharedFormatMoney(val, currency, exchangeRateUsdToIls, 2);
  };

  const recentRestocks = activityLogs.filter(log => RESTOCK_ACTIONS.has(log.action)).slice(0, 15);

  // Export in the exact import format, so an exported file can be edited in a
  // spreadsheet and imported back (round-trip).
  const downloadCSV = () => {
    const escape = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = ['sku', 'name', 'category', 'price', 'stock', 'threshold', 'hebrewName'];
    const rows = sortedData.map(item => [
      item.id, item.name, item.category, item.price, item.stock, item.threshold, item.hebrewName || '',
    ].map(escape));
    const csvContent = [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob(['﻿' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'SmartStock_Inventory_Export.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <>
      {/* Main Content */}
      <main className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900 transition-colors duration-300">
        <Header pageTitleSearchPlaceholder={t('header.searchPlaceholder')} />
        {actionError && (
          <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200 text-sm font-semibold px-6 py-2 text-center flex items-center justify-between">
            <span>{actionError}</span>
            <button onClick={() => setActionError('')} className="text-red-400 hover:text-red-600 font-bold px-2">×</button>
          </div>
        )}
        {actionNotice && (
          <div className="bg-[#e5f6ee] dark:bg-emerald-900/30 text-[#146c43] dark:text-emerald-200 text-sm font-semibold px-6 py-2 text-center flex items-center justify-between">
            <span>{actionNotice}</span>
            <button onClick={() => setActionNotice('')} className="font-bold px-2 cursor-pointer">×</button>
          </div>
        )}

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-auto p-6 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#232633] dark:text-slate-100 flex items-center gap-3">
                {t('actionBar.title')}
                <span className="bg-[#eef0ff] dark:bg-indigo-900/40 text-[#4f5bff] dark:text-indigo-300 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                  {t('actionBar.itemCount', { count: inventoryData.length })}
                </span>
              </h1>
              <p className="text-[#6f7494] dark:text-slate-400 mt-1 text-sm">{t('actionBar.subtitle')}</p>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                onClick={() => setIsImportModalOpen(true)}
                className="ss-btn-ghost px-4 py-2 text-sm inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Upload size={16} /> {t('actionBar.importCsv')}
              </button>
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="ss-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Plus size={16} /> {t('actionBar.addProduct')}
              </button>
            </div>
          </div>

          {/* Live Activity Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Live Sales Feed */}
            <div className="ss-card p-5">
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-green-500" /> {t('liveSalesFeed.title')}
                </h3>
                {recentSales.length > 0 && (
                  <span className="text-[10px] font-black text-green-600 dark:text-green-400 uppercase tracking-wider flex items-center gap-1">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span> {t('liveSalesFeed.live')}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-1 mb-4">
                <Sparkles className="w-3 h-3" /> {t('liveSalesFeed.description')}
              </p>
              <div className="space-y-1 max-h-72 overflow-y-auto">
                {recentSales.length > 0 ? recentSales.map(sale => (
                  <div key={sale.id} className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors">
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{sale.img}</span>
                      <div>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{sale.name}</p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{sale.sku} · {sale.date}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {sale.isPromotion && (
                        <span className="text-[9px] font-black uppercase bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 px-1.5 py-0.5 rounded">{t('liveSalesFeed.promo')}</span>
                      )}
                      <span className="text-sm font-black text-red-500 dark:text-red-400">-{sale.unitsSold}</span>
                    </div>
                  </div>
                )) : (
                  <p className="text-sm text-slate-400 dark:text-slate-500 italic text-center py-8">
                    {t('liveSalesFeed.empty')}
                  </p>
                )}
              </div>
            </div>

            {/* Recent Restocks */}
            <div className="ss-card p-5">
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <PackagePlus className="w-5 h-5 text-teal-500" /> {t('recentRestocks.title')}
                </h3>
              </div>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mb-4">{t('recentRestocks.description')}</p>
              <div className="space-y-1 max-h-72 overflow-y-auto">
                {recentRestocks.length > 0 ? recentRestocks.map(log => (
                  <div key={log.id} className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors">
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{log.item}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">{log.sku} · {log.timestamp}</p>
                    </div>
                    <span className="text-sm font-black text-teal-600 dark:text-teal-400">{log.change}</span>
                  </div>
                )) : (
                  <p className="text-sm text-slate-400 dark:text-slate-500 italic text-center py-8">{t('recentRestocks.empty')}</p>
                )}
              </div>
            </div>
          </div>

          {/* Stock-status filter tabs (same state as the select below) */}
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('filters.stockStatusLabel')}>
            {[
              { value: 'All', label: t('filters.all') },
              { value: 'Low Stock', label: t('status.lowStock') },
              { value: 'Out of Stock', label: t('status.outOfStock') },
              { value: 'In Stock', label: t('status.inStock') },
            ].map(tab => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStockStatusFilter(tab.value)}
                aria-pressed={stockStatusFilter === tab.value}
                className={`rounded-full px-4 py-1.5 text-[13px] transition-colors cursor-pointer ${stockStatusFilter === tab.value ? 'bg-[#232633] text-white font-semibold border border-[#232633]' : 'bg-transparent text-[#555a75] dark:text-slate-300 border border-[#d9dcef] dark:border-slate-600 hover:bg-white dark:hover:bg-slate-800'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Filters Section */}
          <div className="ss-card p-4 flex flex-col md:flex-row gap-4 items-center transition-colors duration-300">
            <div className="relative flex-1 w-full">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={16} />
              <input
                type="text"
                placeholder={t('filters.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 ps-9 pe-4 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:border-[#232633] transition-colors"
              />
            </div>
            
            <button
              onClick={downloadCSV}
              className="ss-btn-ghost px-4 py-2 text-sm inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Download size={16} /> {t('filters.downloadCsv')}
            </button>

            <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                <Filter size={16} /> {t('filters.label')}
              </div>
              <select
                value={activeCategoryFilter}
                onChange={(e) => setActiveCategoryFilter && setActiveCategoryFilter(e.target.value)}
                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:border-[#232633] min-w-[140px] transition-colors"
              >
                <option value="All Categories">{t('filters.allCategories')}</option>
                {categories.map((c) => <option key={c.name}>{c.name}</option>)}
              </select>
              <select
                value={stockStatusFilter}
                onChange={(e) => setStockStatusFilter(e.target.value)}
                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-sm rounded-lg py-2 px-3 focus:outline-none focus:ring-2 focus:border-[#232633] min-w-[140px] transition-colors"
              >
                <option value="All">{t('filters.stockStatusLabel')}</option>
                <option value="In Stock">{t('status.inStock')}</option>
                <option value="Low Stock">{t('status.lowStock')}</option>
                <option value="Out of Stock">{t('status.outOfStock')}</option>
              </select>
            </div>
          </div>

          {/* Smart Product Table */}
          <div className="ss-card overflow-hidden transition-colors duration-300">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-start border-collapse min-w-[1000px]">
                <thead>
                  <tr className="border-b border-[#eef0f8] dark:border-slate-700 text-[#8b90b3] dark:text-slate-400 font-semibold text-[10.5px] uppercase tracking-[0.09em]">
                    <SortableTh label={t('table.columns.productInfo')} sortKey="name" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="py-4 px-6 w-[40%]" />
                    <SortableTh label={t('table.columns.category')} sortKey="category" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="py-4 px-6" />
                    <SortableTh label={t('table.columns.stockLevel')} sortKey="stock" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="py-4 px-6" />
                    <SortableTh label={t('table.columns.price')} sortKey="price" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="py-4 px-6" />
                    <SortableTh label={t('table.columns.status')} sortKey="status" activeSort={sortBy} activeDir={sortDir} onSort={handleSort} className="py-4 px-6 text-center" />
                    <th className="py-4 px-6 text-end">{t('table.columns.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2f3fa] dark:divide-slate-700/50">
                  {sortedData.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => setInsightSku(item.id)}
                      title={t('table.rowTitle')}
                      className={`transition-colors duration-500 group cursor-pointer ${restockSuccess === item.id ? 'bg-green-50 dark:bg-green-900/20' : 'hover:bg-[#f8f9fd] dark:hover:bg-slate-700/30'}`}
                    >
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-[9px] bg-[#f0f1fa] dark:bg-slate-700 flex items-center justify-center text-xl shrink-0">
                            {item.img}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200 text-sm group-hover:underline">{item.name}</p>
                            <p className="text-xs font-mono text-slate-400 dark:text-slate-500 mt-0.5">{item.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6">
                        <span className={`inline-flex items-center justify-center px-2.5 py-0.5 text-[11px] font-semibold rounded-full whitespace-nowrap ${categoryBadgeFor(item.category)}`}>
                          {item.category}
                        </span>
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-slate-800 dark:text-slate-200 text-base w-8">{item.stock}</span>
                            {/* Quick Update Stepper */}
                            <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden shadow-sm opacity-0 group-hover:opacity-100 transition-opacity bg-white dark:bg-slate-800">
                              <button
                                onClick={(e) => { e.stopPropagation(); updateStock(item.id, -1); }}
                                className="px-2 py-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
                              >
                                <Minus size={14} />
                              </button>
                              <div className="w-[1px] h-4 bg-slate-200 dark:bg-slate-700"></div>
                              <button
                                onClick={(e) => { e.stopPropagation(); updateStock(item.id, 1); }}
                                className="px-2 py-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                          </div>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium uppercase tracking-wider">{t('table.thresholdAbbr', { threshold: item.threshold })}</p>
                        </div>
                      </td>
                      <td className="py-4 px-6 font-semibold text-slate-700 dark:text-slate-300">{formatMoney(item.price)}</td>
                      <td className="py-4 px-6 text-center">
                        {getStatusBadge(item.stock, item.threshold)}
                      </td>
                      <td className="py-4 px-6 text-end">
                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          {item.stock < item.threshold && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleQuickRestock(item.id); }}
                              disabled={restockPendingIds.has(item.id)}
                              className="p-1.5 text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-900/40 rounded-lg transition-colors border border-transparent hover:border-orange-200 dark:hover:border-orange-800 shadow-sm flex items-center gap-1 disabled:opacity-50 disabled:cursor-wait"
                              title={t('table.actionsCell.quickRestock')}
                            >
                              {restockPendingIds.has(item.id) ? (
                                <Loader2 size={16} className="animate-spin" />
                              ) : restockSuccess === item.id ? (
                                <CheckCircle2 size={16} className="text-green-500" />
                              ) : (
                                <Zap size={16} />
                              )}
                            </button>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); setQrModalItem(item); }}
                            className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-600 shadow-sm"
                            title={t('table.actionsCell.viewQrCode')}
                          >
                            <QrCode size={16} />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); openEditModal(item); }}
                            className="p-1.5 text-slate-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:text-[#1e3a8a] dark:hover:text-blue-400 rounded-lg transition-colors border border-transparent hover:border-blue-100 dark:hover:border-blue-800 shadow-sm"
                            title={t('table.actionsCell.editProduct')}
                          >
                            <Edit2 size={16} />
                          </button>
                          {currentUser?.role === 'admin' && (
                            <button
                              onClick={(e) => { e.stopPropagation(); setDeleteItemLocation(item.id); }}
                              className="p-1.5 text-slate-400 hover:bg-red-50 dark:hover:bg-red-900/30 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors border border-transparent hover:border-red-100 dark:hover:border-red-800 shadow-sm"
                              title={t('table.actionsCell.deleteProduct')}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {sortedData.length === 0 && (
                    <tr>
                      <td colSpan="6" className="py-16 text-center">
                        <div className="flex flex-col items-center justify-center">
                          <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800/50 rounded-2xl flex items-center justify-center text-slate-400 dark:text-slate-500 mb-4 shadow-inner border border-slate-100 dark:border-slate-700">
                            <Box className="w-8 h-8" />
                          </div>
                          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-1">{t('table.emptyState.title')}</h3>
                          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 max-w-sm">{t('table.emptyState.description')}</p>
                          <button
                            onClick={() => { setSearchQuery(''); setActiveCategoryFilter('All Categories'); }}
                            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-6 py-2.5 rounded-xl transition-colors shadow-sm"
                          >
                            {t('table.emptyState.clearFilters')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      {/* Create Product Modal overlay */}
      {isAddModalOpen && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setIsAddModalOpen(false); }} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[calc(100dvh-2rem)]">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Box size={20} className="text-[#1e3a8a] dark:text-blue-400" /> {t('addProduct.title')}
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddProduct} className="flex flex-col min-h-0 flex-1">
            <div className="p-6 overflow-y-auto space-y-5 flex-1 min-h-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('addProduct.fields.productName')}</label>
                  <input
                    type="text"
                    required
                    value={newProduct.name}
                    onChange={(e) => setNewProduct(p => ({ ...p, name: e.target.value }))}
                    placeholder={t('addProduct.fields.productNamePlaceholder')}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:border-[#232633]"
                  />
                </div>

                {/* Hebrew name field is hidden per instructor guidance (2026-07-13) — the app is
                    English-only for now. `newProduct.hebrewName` state/submit logic is untouched;
                    uncomment to restore the field. */}
                {false && (
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('addProduct.fields.hebrewName')}</label>
                    <input
                      type="text"
                      dir="rtl"
                      value={newProduct.hebrewName}
                      onChange={(e) => setNewProduct(p => ({ ...p, hebrewName: e.target.value }))}
                      placeholder={t('addProduct.fields.hebrewNamePlaceholder')}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:border-[#232633]"
                    />
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t('addProduct.fields.hebrewNameHint')}</p>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('addProduct.fields.sku')}</label>
                  <input
                    type="text"
                    required
                    value={newProduct.sku}
                    onChange={(e) => setNewProduct(p => ({ ...p, sku: e.target.value }))}
                    placeholder={t('addProduct.fields.skuPlaceholder')}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg py-2.5 px-3 text-sm font-mono focus:outline-none focus:ring-2 focus:border-[#232633]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('addProduct.fields.category')}</label>
                  <select
                    required
                    value={newProduct.category}
                    onChange={(e) => setNewProduct(p => ({ ...p, category: e.target.value }))}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:border-[#232633]"
                  >
                    <option value="">{t('addProduct.fields.categoryPlaceholder')}</option>
                    {categories.map((c) => <option key={c.name}>{c.name}</option>)}
                  </select>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-700 sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('addProduct.fields.initialStock')}</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={newProduct.stock}
                      onChange={(e) => setNewProduct(p => ({ ...p, stock: e.target.value }))}
                      placeholder={t('addProduct.fields.initialStockPlaceholder')}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:border-[#232633]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-orange-700 dark:text-orange-400 mb-1.5">{t('addProduct.fields.minThreshold')}</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={newProduct.threshold}
                      onChange={(e) => setNewProduct(p => ({ ...p, threshold: e.target.value }))}
                      placeholder={t('addProduct.fields.minThresholdPlaceholder')}
                      className="w-full bg-orange-50/50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800/40 text-slate-800 dark:text-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('addProduct.fields.unitPrice')}</label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={newProduct.price}
                      onChange={(e) => setNewProduct(p => ({ ...p, price: e.target.value }))}
                      placeholder={t('addProduct.fields.unitPricePlaceholder')}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:border-[#232633]"
                    />
                  </div>
                </div>

              </div>
            </div>

            <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex items-center justify-end gap-3 bg-slate-50 dark:bg-slate-900/50">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
              >
                {t('addProduct.cancel')}
              </button>
              <button
                type="submit"
                disabled={isSavingProduct}
                className="ss-btn-primary px-6 py-2.5 text-sm inline-flex items-center gap-2"
              >
                {isSavingProduct ? t('addProduct.saving') : t('addProduct.save')}
              </button>
            </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal overlay */}
      {deleteItemLocation && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setDeleteItemLocation(null); }} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-sm shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-600 dark:text-red-400 mx-auto mb-4">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-2">{t('deleteModal.title')}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                <Trans
                  t={t}
                  i18nKey="deleteModal.confirmMessage"
                  values={{ name: deleteItemLocation }}
                  components={{ bold: <span className="font-bold text-slate-700 dark:text-slate-200" /> }}
                />
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setDeleteItemLocation(null)}
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  {t('deleteModal.cancel')}
                </button>
                <button
                  onClick={handleDeleteConfirm}
                  className="flex-1 bg-red-600 text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-red-700 transition-colors shadow-sm"
                >
                  {t('deleteModal.delete')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ProductInsightModal sku={insightSku} onClose={() => setInsightSku(null)} />

      <StockDecreaseReasonModal
        open={!!decreaseModal}
        itemName={decreaseModal?.itemName}
        quantity={decreaseModal ? decreaseModal.previousStock - decreaseModal.newStock : 0}
        onConfirm={handleConfirmDecrease}
        onCancel={() => setDecreaseModal(null)}
        loading={isSavingDecrease}
      />

      <ProductQrModal
        open={!!qrModalItem}
        product={qrModalItem}
        onClose={() => setQrModalItem(null)}
      />

      <ImportCsvModal
        open={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImported={async () => {
          try {
            const products = await apiFetch('/inventory');
            setInventoryData(products.map(mapProductFromApi));
          } catch { /* list refreshes on next navigation */ }
          onMutated?.();
        }}
      />

      {/* Edit Product Modal overlay */}
      {editItem && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setEditItem(null); }} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[calc(100dvh-2rem)]">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Edit2 size={18} className="text-[#1e3a8a] dark:text-blue-400" /> {t('editModal.title', { name: editItem.name })}
              </h3>
              <button
                onClick={() => setEditItem(null)}
                className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="flex flex-col min-h-0 flex-1">
              <div className="p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('editModal.fields.productName')}</label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm(f => ({ ...f, name: e.target.value }))}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:border-[#232633]"
                  />
                </div>
                {/* Hebrew name field is hidden per instructor guidance (2026-07-13) — the app is
                    English-only for now. `editForm.hebrewName` state/submit logic is untouched;
                    uncomment to restore the field. */}
                {false && (
                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('editModal.fields.hebrewName')}</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={editForm.hebrewName}
                    onChange={(e) => setEditForm(f => ({ ...f, hebrewName: e.target.value }))}
                    placeholder={t('editModal.fields.hebrewNamePlaceholder')}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:border-[#232633]"
                  />
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{t('editModal.fields.hebrewNameHint')}</p>
                </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('editModal.fields.category')}</label>
                    <select
                      value={editForm.category}
                      onChange={(e) => setEditForm(f => ({ ...f, category: e.target.value }))}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:border-[#232633]"
                    >
                      {categories.map((c) => <option key={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5 text-orange-700 dark:text-orange-400">{t('editModal.fields.threshold')}</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={editForm.threshold}
                      onChange={(e) => setEditForm(f => ({ ...f, threshold: e.target.value }))}
                      className="w-full bg-orange-50/50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-800/40 rounded-lg py-2.5 px-3 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('editModal.fields.price')}</label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={editForm.price}
                      onChange={(e) => setEditForm(f => ({ ...f, price: e.target.value }))}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:border-[#232633]"
                    />
                  </div>
                </div>
              </div>
              <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex items-center justify-end gap-3 bg-slate-50 dark:bg-slate-900/50">
                <button
                  type="button"
                  onClick={() => setEditItem(null)}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
                >
                  {t('editModal.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="ss-btn-primary px-6 py-2.5 text-sm"
                >
                  {isSavingEdit ? t('editModal.saving') : t('editModal.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </>
  );
}
