import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Camera, ScanLine } from 'lucide-react';
import jsQR from 'jsqr';
import useModalDismiss from '../hooks/useModalDismiss';

const SCAN_COOLDOWN_MS = 1500;

// Real camera-based QR scanning — no simulated hardware needed here, unlike RFID/robots. Decodes
// frames continuously so a "scan to tally" flow (see InventoryCounting.jsx) can keep the camera
// open across many consecutive scans, matching how a real handheld scanner is used during a count.
export default function BarcodeScannerModal({ open, onScan, onClose, feedback, feedbackIsError, title, hint }) {
  const onBackdropMouseDown = useModalDismiss(onClose, open);
  const { t } = useTranslation('modals');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastScanRef = useRef({ code: null, time: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    let cancelled = false;

    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
        rafRef.current = requestAnimationFrame(tick);
      })
      .catch((err) => {
        setError(err.name === 'NotAllowedError'
          ? t('barcodeScanner.permissionDenied')
          : t('barcodeScanner.cameraError', { message: err.message }));
      });

    function tick() {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code) {
          const now = Date.now();
          const last = lastScanRef.current;
          if (code.data !== last.code || now - last.time > SCAN_COOLDOWN_MS) {
            lastScanRef.current = { code: code.data, time: now };
            onScan(code.data);
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    }

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div onMouseDown={onBackdropMouseDown} className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-md shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <ScanLine size={20} /> {title || t('barcodeScanner.title')}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-5">
          {error ? (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm rounded-lg px-4 py-3 flex items-start gap-2">
              <Camera size={16} className="mt-0.5 shrink-0" /> {error}
            </div>
          ) : (
            <div className="relative rounded-xl overflow-hidden bg-black aspect-video">
              <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
              <canvas ref={canvasRef} className="hidden" />
              <div className="absolute inset-8 border-2 border-white/70 rounded-lg pointer-events-none" />
            </div>
          )}
          {feedback ? (
            <p className={`text-sm font-semibold text-center mt-3 ${feedbackIsError ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>{feedback}</p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 text-center">
              {hint || t('barcodeScanner.hint')}
            </p>
          )}
          <button
            onClick={onClose}
            className="w-full mt-4 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-lg text-sm font-bold transition-colors"
          >
            {t('barcodeScanner.done')}
          </button>
        </div>
      </div>
    </div>
  );
}
