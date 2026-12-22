import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import useModalDismiss from '../hooks/useModalDismiss';

// Products have no real barcode/UPC field — the SKU itself is the scannable payload, encoded as a
// QR code (more robust to scan off a screen than a 1D barcode, no external generator needed).
// Note: product.id IS the SKU (it is the products table primary key, e.g. "SKU-E12"), so encoding
// product.id and scanning by id (InventoryCounting/SalesDesk handleScan) is encoding/scanning the SKU.
export default function ProductQrModal({ open, product, onClose }) {
  const onBackdropMouseDown = useModalDismiss(onClose, open);
  const { t } = useTranslation('modals');
  const [dataUrl, setDataUrl] = useState(null);

  useEffect(() => {
    if (!open || !product) return;
    let cancelled = false;
    QRCode.toDataURL(product.id, { width: 240, margin: 2 }).then((url) => {
      if (!cancelled) setDataUrl(url);
    });
    return () => { cancelled = true; };
  }, [open, product]);

  if (!open || !product) return null;

  return (
    <div onMouseDown={onBackdropMouseDown} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-sm shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <QrCode size={20} /> {t('productQr.title')}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-6 flex flex-col items-center gap-3">
          <p className="font-bold text-slate-800 dark:text-slate-200 text-center">{product.name}</p>
          <p className="text-xs font-mono text-slate-400 dark:text-slate-500">{product.id}</p>
          <div className="bg-white p-3 rounded-xl border border-slate-200 dark:border-slate-700 mt-2">
            {dataUrl ? (
              <img src={dataUrl} alt={t('productQr.qrAlt', { id: product.id })} width={240} height={240} />
            ) : (
              <div className="w-[240px] h-[240px] flex items-center justify-center text-slate-400 text-sm">{t('productQr.generating')}</div>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center max-w-xs">
            {t('productQr.instructions')}
          </p>
        </div>
      </div>
    </div>
  );
}
