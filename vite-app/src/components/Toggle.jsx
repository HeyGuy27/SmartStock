import React from 'react';
import { Check } from 'lucide-react';

export default function Toggle({ checked, onChange, activeClassName = 'peer-checked:bg-blue-500', iconClassName = 'text-blue-600' }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer shrink-0">
      <input
        type="checkbox"
        className="sr-only peer"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <div className={`w-11 h-6 bg-slate-200 dark:bg-slate-700 rounded-full transition-colors peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500/30 ${activeClassName}`}></div>
      <div className="absolute top-[2px] start-[2px] h-5 w-5 rounded-full bg-white shadow flex items-center justify-center transition-transform peer-checked:translate-x-full rtl:peer-checked:-translate-x-full pointer-events-none">
        {checked && <Check className={`w-3 h-3 ${iconClassName}`} strokeWidth={3} />}
      </div>
    </label>
  );
}
