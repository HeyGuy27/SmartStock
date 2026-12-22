import React from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { X, Receipt, PieChart as PieChartIcon } from 'lucide-react';
import { getProductSalesHistory } from '../api';
import InfoTooltip from './InfoTooltip';
import RevenueProfitBarChart from './RevenueProfitBarChart';
import { formatMoney as sharedFormatMoney } from '../utils/formatMoney';
import useModalDismiss from '../hooks/useModalDismiss';

export default function ProductSalesModal({ sku, currency, exchangeRateUsdToIls, onClose }) {
  const onBackdropMouseDown = useModalDismiss(onClose, true);
  const { t } = useTranslation('modals');
  const [data, setData] = React.useState(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);

  const formatMoney = (value) => sharedFormatMoney(value, currency, exchangeRateUsdToIls);

  React.useEffect(() => {
    if (!sku) return;
    setLoading(true);
    setError('');
    setData(null);
    getProductSalesHistory(sku)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [sku]);

  if (!sku) return null;

  return (
    <div onMouseDown={onBackdropMouseDown} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Receipt size={20} className="text-[#1e3a8a] dark:text-blue-400" />
            {data ? `${data.img} ${data.name}` : t('productSales.defaultTitle')}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-5">
          {loading && (
            <p className="text-sm text-slate-400 dark:text-slate-500 text-center py-10">{t('productSales.loading')}</p>
          )}
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 text-center py-10">{t('productSales.loadError', { error })}</p>
          )}

          {data && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">{t('productSales.skuLabel')}</p>
                  <p className="text-sm font-mono font-bold text-slate-800 dark:text-slate-200">{data.sku}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">{t('productSales.categoryLabel')}</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{data.category}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">{t('productSales.priceLabel')}</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{formatMoney(data.price)}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3">
                  <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider">{t('productSales.marginLabel')}</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{data.allTime.margin}%</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4">
                  <p className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400 tracking-wider mb-1">{t('productSales.allTimeRevenue')}</p>
                  <p className="text-lg font-black text-slate-800 dark:text-slate-100">{formatMoney(data.allTime.revenue)}</p>
                </div>
                <div className="bg-teal-50 dark:bg-teal-900/20 rounded-xl p-4">
                  <p className="text-[10px] uppercase font-bold text-teal-600 dark:text-teal-400 tracking-wider mb-1">{t('productSales.allTimeProfit')}</p>
                  <p className="text-lg font-black text-slate-800 dark:text-slate-100">{formatMoney(data.allTime.profit)}</p>
                </div>
                <div className="bg-orange-50 dark:bg-orange-900/20 rounded-xl p-4">
                  <p className="text-[10px] uppercase font-bold text-orange-600 dark:text-orange-400 tracking-wider mb-1">{t('productSales.unitsSold')}</p>
                  <p className="text-lg font-black text-slate-800 dark:text-slate-100">{data.allTime.units.toLocaleString()}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900/50 rounded-xl p-4">
                <PieChartIcon size={16} className="text-slate-400 dark:text-slate-500 shrink-0" />
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  <Trans
                    i18nKey="productSales.categoryShareText"
                    ns="modals"
                    values={{ share: data.categoryShare, category: data.category }}
                    components={{ bold: <span className="font-bold text-slate-800 dark:text-slate-100" /> }}
                  />
                </p>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-2">
                  {t('productSales.quarterlyRevenueProfit')}
                  <InfoTooltip text={t('productSales.quarterlyTooltip')} />
                </p>
                <RevenueProfitBarChart data={data.quarters} xKey="label" formatMoney={formatMoney} height={220} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
