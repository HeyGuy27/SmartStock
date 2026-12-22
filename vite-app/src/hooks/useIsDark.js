import { useEffect, useState } from 'react';

// True when the root element carries the `dark` class (App.jsx owns theme
// state incl. system preference). For surfaces that can't use Tailwind
// dark: variants, e.g. Recharts SVG colors.
export default function useIsDark() {
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setIsDark(root.classList.contains('dark'));
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return isDark;
}
