import React from 'react';
import { Info } from 'lucide-react';

export default function InfoTooltip({ text }) {
  return (
    <span className="relative inline-flex group/tooltip">
      <Info className="w-4 h-4 text-slate-400 dark:text-slate-500 cursor-help" />
      <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-64 rounded-xl bg-slate-800 dark:bg-slate-700 text-white text-xs font-medium leading-relaxed px-3 py-2 opacity-0 group-hover/tooltip:opacity-100 transition-opacity shadow-lg z-20">
        {text}
      </span>
    </span>
  );
}
