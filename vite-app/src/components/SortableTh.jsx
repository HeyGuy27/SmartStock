import React from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';

export default function SortableTh({ label, sortKey, activeSort, activeDir, onSort, className = '' }) {
  const isActive = activeSort === sortKey;
  return (
    <th
      onClick={() => onSort(sortKey)}
      className={`cursor-pointer select-none hover:text-slate-600 dark:hover:text-slate-300 transition-colors ${className}`}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        {isActive && (activeDir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
      </span>
    </th>
  );
}
