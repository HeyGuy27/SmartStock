import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  User,
  LayoutDashboard,
  Box,
  Tags,
  FileText,
  Settings,
  ChevronDown,
  Sparkles,
  TicketPercent,
  TrendingDown,
  ShoppingCart,
  X,
  History,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { BarChart, Bar, ResponsiveContainer, Tooltip } from 'recharts';
import Header from '../components/Header';
import ConfirmModal from '../components/ConfirmModal';
import { formatMoney as sharedFormatMoney } from '../utils/formatMoney';
import { getPromotions, getAiPromotionRecommendations, applyPromotion, endPromotion, reactivatePromotion, deletePromotion } from '../api';
import useModalDismiss from '../hooks/useModalDismiss';

export default function Promotions({ inventoryData, setCurrentPage, currency, exchangeRateUsdToIls, onMutated }) {
  useModalDismiss(() => setIsModalOpen(false), true);
  const { t } = useTranslation('promotions');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [promotionsData, setPromotionsData] = useState([]);
  const [summary, setSummary] = useState({ activePromotions: 0, promotionRevenue: 0, deadStockRiskValue: 0 });
  const [dismissedRecIds, setDismissedRecIds] = useState(() => new Set());
  const [newPromo, setNewPromo] = useState({ product: '', value: '', expiry: '' });
  const [actionError, setActionError] = useState('');
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const formatMoney = (value) => sharedFormatMoney(value, currency, exchangeRateUsdToIls);

  const loadPromotions = () => {
    getPromotions()
      .then(({ campaigns, summary }) => {
        setPromotionsData(campaigns);
        setSummary(summary);
        // Suppress AI recs for SKUs that already have an active campaign, even across reloads.
        setDismissedRecIds(prev => new Set([...prev, ...campaigns.filter(c => c.status === 'active').map(c => c.sku)]));
      })
      .catch(err => setActionError(err.message));
  };

  useEffect(() => { loadPromotions(); }, []);

  // Real AI-driven recommendations — GET /promotions/ai-recommendations sizes the discount off
  // the trained demand-forecast model's own predicted sell-through pace (see
  // routes/promotions.js's sizeClearanceDiscount), not just a hardcoded days-unsold ternary. Kept
  // as its own fetch (not inventoryData-derived) since it needs a real AI service round trip.
  const [aiRecsRaw, setAiRecsRaw] = useState([]);
  const [aiRecsError, setAiRecsError] = useState('');
  useEffect(() => {
    getAiPromotionRecommendations()
      .then(({ recommendations }) => setAiRecsRaw(recommendations))
      .catch(err => setAiRecsError(err.message));
  }, []);
  const aiRecommendations = aiRecsRaw.filter(rec => !dismissedRecIds.has(rec.id));

  const handleDismissRec = (id) => {
    setDismissedRecIds(prev => new Set(prev).add(id));
  };

  const handleApproveRec = async (rec) => {
    setActionError('');
    try {
      await applyPromotion({
        skus: [rec.id],
        campaignName: `${rec.product} Clearance`,
        discountPct: Number(rec.suggestDiscount.replace('%', '')),
        source: 'ai_recommendation',
      });
      handleDismissRec(rec.id);
      loadPromotions();
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleCreateCampaign = async () => {
    if (!newPromo.product || !newPromo.value) return;
    setActionError('');
    try {
      await applyPromotion({
        skus: [newPromo.product],
        discountPct: Number(newPromo.value),
        endsOn: newPromo.expiry || null,
        source: 'manual',
      });
      setNewPromo({ product: '', value: '', expiry: '' });
      setIsModalOpen(false);
      loadPromotions();
      onMutated?.();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleEndPromotion = async (id) => {
    setActionError('');
    try {
      await endPromotion(id);
      loadPromotions();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleReactivatePromotion = async (id) => {
    setActionError('');
    try {
      await reactivatePromotion(id);
      loadPromotions();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleDeletePromotion = async () => {
    setActionError('');
    setIsDeleting(true);
    try {
      await deletePromotion(deleteTargetId);
      setDeleteTargetId(null);
      loadPromotions();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      {/* Main Content */}
      <main className="flex-1 flex flex-col h-dvh overflow-hidden bg-white dark:bg-slate-900 transition-colors duration-300">
        <Header pageTitleSearchPlaceholder={t('header.searchPlaceholder')} />

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-auto p-6 space-y-8">

          {/* Page Title */}
          <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#1e3a8a] dark:text-white">{t('header.title')}</h1>
              <p className="text-slate-500 dark:text-slate-400 mt-1">{t('header.subtitle')}</p>
            </div>
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-[#f97316] hover:bg-[#ea580c] text-white px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-sm inline-flex items-center gap-2"
            >
              <TicketPercent size={18} /> {t('header.createButton')}
            </button>
          </div>

          {/* Summary Metrics (Top Row) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-slate-800 rounded-[20px] p-6 shadow-sm border border-slate-100 dark:border-slate-700 flex items-center gap-4 transition-colors duration-300">
              <div className="w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-[#1e3a8a] dark:text-blue-300">
                <TicketPercent size={24} />
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">{t('summary.activePromotions')}</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-200">{summary.activePromotions}</h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-[20px] p-6 shadow-sm border border-slate-100 dark:border-slate-700 flex items-center gap-4 transition-colors duration-300">
              <div className="w-12 h-12 rounded-full bg-green-50 dark:bg-green-900/30 flex items-center justify-center text-green-600 dark:text-green-300">
                <ShoppingCart size={24} />
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">{t('summary.promotionRevenue')}</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-200">{formatMoney(summary.promotionRevenue)}</h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-[20px] p-6 shadow-sm border border-slate-100 dark:border-slate-700 flex items-center gap-4 transition-colors duration-300">
              <div className="w-12 h-12 rounded-full bg-red-50 dark:bg-red-900/30 flex items-center justify-center text-red-500 dark:text-red-300">
                <TrendingDown size={24} />
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">{t('summary.deadStockRisk')}</p>
                <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-200">{formatMoney(summary.deadStockRiskValue)}</h3>
              </div>
            </div>
          </div>

          {actionError && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm rounded-lg px-4 py-3">
              {actionError}
            </div>
          )}

          {/* AI Recommendations Section */}
          <div className="bg-[#1e3a8a]/5 dark:bg-blue-900/10 border border-[#1e3a8a]/10 dark:border-blue-800/30 rounded-xl p-6 relative overflow-hidden">
            <div className="absolute top-0 start-0 w-1 h-full bg-[#f97316]"></div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-800 shadow-sm flex items-center justify-center text-[#f97316]">
                <Sparkles size={20} className="fill-[#f97316]/20" />
              </div>
              <h2 className="text-lg font-bold text-[#1e3a8a] dark:text-white">{t('aiSuggestions.title')}</h2>
            </div>

            <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
              {aiRecommendations.length > 0 ? aiRecommendations.map((rec) => (
                <div key={rec.id} className="min-w-[320px] max-w-[350px] bg-white dark:bg-slate-800 rounded-xl p-5 shadow-sm border border-slate-200 dark:border-slate-700 shrink-0 snap-start flex flex-col justify-between transition-colors duration-300">
                  <div>
                    <span className="inline-block px-2.5 py-1 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300 text-xs font-bold rounded-md mb-3 border border-red-100 dark:border-red-800/40">
                      {t('aiSuggestions.unsoldFor', { days: rec.daysUnsold })}
                    </span>
                    <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed font-medium">
                      {t('aiSuggestions.detectedThat')} <span className="font-bold text-slate-900 dark:text-slate-100">{rec.product} <span className="text-slate-400 dark:text-slate-500 font-mono font-normal">({rec.id})</span></span> {t('aiSuggestions.hasntSold', { days: rec.daysUnsold })} <span className="font-bold text-[#f97316]">{t('aiSuggestions.discountLabel', { discount: rec.suggestDiscount })}</span> {t('aiSuggestions.toClear', { units: rec.clearUnits })} <span className="font-bold text-green-600 dark:text-green-400">{formatMoney(rec.revenuePotential)}</span>.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 mt-5">
                    <button
                      onClick={() => handleApproveRec(rec)}
                      className="flex-1 bg-[#f97316] hover:bg-[#ea580c] text-white px-3 py-2 rounded-lg text-sm font-semibold transition-colors shadow-sm"
                    >
                      {t('aiSuggestions.approve')}
                    </button>
                    <button
                      onClick={() => handleDismissRec(rec.id)}
                      className="flex-1 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700/50 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-lg text-sm font-semibold transition-colors"
                    >
                      {t('aiSuggestions.dismiss')}
                    </button>
                  </div>
                </div>
              )) : (
                <div className="text-sm text-slate-500 dark:text-slate-400 italic p-4">
                  {aiRecsError ? t('aiSuggestions.unavailable') : t('aiSuggestions.empty')}
                </div>
              )}
            </div>
          </div>

          {/* Promotions Table */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-0 shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden transition-colors duration-300">
            <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">{t('table.title')}</h2>
            </div>

            <div className="overflow-x-auto w-full">
              <table className="w-full text-start border-collapse min-w-[900px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-semibold text-xs uppercase tracking-wider">
                    <th className="py-4 px-6">{t('table.campaignName')}</th>
                    <th className="py-4 px-6">{t('table.product')}</th>
                    <th className="py-4 px-6">{t('table.discount')}</th>
                    <th className="py-4 px-6">{t('table.duration')}</th>
                    <th className="py-4 px-6">{t('table.status')}</th>
                    <th className="py-4 px-6">{t('table.performance')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                  {promotionsData.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 px-6 text-center text-sm text-slate-400 dark:text-slate-500 italic">
                        {t('table.empty')}
                      </td>
                    </tr>
                  )}
                  {promotionsData.map((prm) => (
                    <tr key={prm.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="py-4 px-6">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{prm.name}</p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 font-mono mt-0.5">{prm.displayId}</p>
                      </td>
                      <td className="py-4 px-6 font-medium text-slate-600 dark:text-slate-300">
                        {prm.productName} <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">({prm.sku})</span>
                      </td>
                      <td className="py-4 px-6">
                        <span className="bg-orange-50 dark:bg-orange-900/30 text-[#ea580c] dark:text-orange-300 px-2.5 py-1 rounded-md text-sm font-bold border border-orange-100 dark:border-orange-800/40">
                          {prm.discount}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-sm text-slate-500 dark:text-slate-400">
                        {prm.start} - <br />{prm.end}
                      </td>
                      <td className="py-4 px-6">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${prm.status === 'active' ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800/40' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${prm.status === 'active' ? 'bg-green-500' : 'bg-slate-400'}`}></span>
                          {prm.status === 'active' ? t('table.active') : t('table.ended')}
                        </span>
                        {prm.status === 'active' ? (
                          <button
                            onClick={() => handleEndPromotion(prm.id)}
                            className="block mt-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline"
                          >
                            {t('table.endButton')}
                          </button>
                        ) : (
                          <div className="flex items-center gap-3 mt-1.5">
                            <button
                              onClick={() => handleReactivatePromotion(prm.id)}
                              className="flex items-center gap-1 text-xs font-semibold text-green-600 dark:text-green-400 hover:underline"
                            >
                              <RotateCcw size={12} /> {t('table.reactivate')}
                            </button>
                            <button
                              onClick={() => setDeleteTargetId(prm.id)}
                              title={t('table.deletePermanently')}
                              className="flex items-center gap-1 text-xs font-semibold text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-6 w-48">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t('table.uses', { count: prm.uses })}</span>
                        </div>
                        <div dir="ltr" className="h-8 w-full bg-slate-50 dark:bg-slate-900/50 rounded-md overflow-hidden p-1 border border-slate-100 dark:border-slate-700">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={prm.performance}>
                              <Tooltip contentStyle={{ display: 'none' }} cursor={{ fill: 'transparent' }} />
                              <Bar dataKey="value" fill={prm.uses > 0 ? '#1e3a8a' : '#cbd5e1'} radius={[2, 2, 2, 2]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      {/* Create Promotion Modal overlay */}
      {isModalOpen && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setIsModalOpen(false); }} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">{t('createModal.title')}</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('createModal.selectProduct')}</label>
                <select
                  value={newPromo.product}
                  onChange={(e) => setNewPromo(p => ({ ...p, product: e.target.value }))}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                >
                  <option value="">{t('createModal.selectProductPlaceholder')}</option>
                  {inventoryData.map(item => (
                    <option key={item.id} value={item.id}>{item.name} ({item.id})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('createModal.discountLabel')}</label>
                <input
                  type="number"
                  value={newPromo.value}
                  onChange={(e) => setNewPromo(p => ({ ...p, value: e.target.value }))}
                  placeholder={t('createModal.discountPlaceholder')}
                  min="1"
                  max="99"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('createModal.expiryLabel')}</label>
                <input
                  type="date"
                  value={newPromo.expiry}
                  onChange={(e) => setNewPromo(p => ({ ...p, expiry: e.target.value }))}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2.5 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20 text-slate-600 dark:text-slate-300"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2.5">{t('createModal.targetSystem')}</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input type="checkbox" defaultChecked className="w-4 h-4 rounded text-[#f97316] border-slate-300 dark:border-slate-600 focus:ring-[#f97316]" />
                    {t('createModal.inStorePos')}
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input type="checkbox" defaultChecked className="w-4 h-4 rounded text-[#f97316] border-slate-300 dark:border-slate-600 focus:ring-[#f97316]" />
                    {t('createModal.onlineStore')}
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 rounded text-[#f97316] border-slate-300 dark:border-slate-600 focus:ring-[#f97316]" />
                    {t('createModal.mobileApp')}
                  </label>
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex items-center justify-end gap-3 bg-slate-50 dark:bg-slate-900/50">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
              >
                {t('createModal.cancel')}
              </button>
              <button
                onClick={handleCreateCampaign}
                disabled={!newPromo.product || !newPromo.value}
                className="bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2 rounded-lg text-sm font-bold transition-colors shadow-sm"
              >
                {t('createModal.createCampaign')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTargetId !== null}
        title={t('deleteModal.title')}
        message={t('deleteModal.message')}
        confirmLabel={t('deleteModal.confirm')}
        loading={isDeleting}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={handleDeletePromotion}
      />
    </>
  );
}
