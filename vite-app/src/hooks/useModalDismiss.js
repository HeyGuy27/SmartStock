import { useEffect, useCallback } from 'react';

// Consistent modal dismissal (QA 2026-12-22): Escape closes, and a mouse-down
// that starts AND ends on the backdrop itself closes — clicking inside the
// dialog never does. Returns the backdrop handler to spread on the overlay div.
export default function useModalDismiss(onClose, active = true) {
  useEffect(() => {
    if (!active || !onClose) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, active]);

  const onBackdropMouseDown = useCallback((e) => {
    if (e.target === e.currentTarget) onClose?.();
  }, [onClose]);

  return onBackdropMouseDown;
}
