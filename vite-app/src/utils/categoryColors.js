import { Monitor, HeartPulse, Watch, Package, Tag, Shirt, Box, Gem, Coffee, Dumbbell } from 'lucide-react';

// Shared color/icon palette for categories — used by both Categories.jsx (cards) and
// Inventory.jsx (badges/dropdowns), so a category's visual identity is defined in exactly one
// place instead of being duplicated across pages. Categories carry a `color`/`icon` key (stored
// in the categories table) that indexes into these maps; anything unrecognized falls back to a
// neutral slate/tag look rather than breaking.
export const COLOR_TOKENS = {
  blue: { bg: 'bg-blue-50 dark:bg-blue-900/20', text: 'text-blue-600 dark:text-blue-300', border: 'border-blue-200 dark:border-blue-800/50', fill: 'bg-blue-500' },
  teal: { bg: 'bg-teal-50 dark:bg-teal-900/20', text: 'text-teal-600 dark:text-teal-300', border: 'border-teal-200 dark:border-teal-800/50', fill: 'bg-teal-500' },
  orange: { bg: 'bg-orange-50 dark:bg-orange-900/20', text: 'text-orange-600 dark:text-orange-300', border: 'border-orange-200 dark:border-orange-800/50', fill: 'bg-orange-500' },
  purple: { bg: 'bg-purple-50 dark:bg-purple-900/20', text: 'text-purple-600 dark:text-purple-300', border: 'border-purple-200 dark:border-purple-800/50', fill: 'bg-purple-500' },
  pink: { bg: 'bg-pink-50 dark:bg-pink-900/20', text: 'text-pink-600 dark:text-pink-300', border: 'border-pink-200 dark:border-pink-800/50', fill: 'bg-pink-500' },
  emerald: { bg: 'bg-emerald-50 dark:bg-emerald-900/20', text: 'text-emerald-600 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-800/50', fill: 'bg-emerald-500' },
  amber: { bg: 'bg-amber-50 dark:bg-amber-900/20', text: 'text-amber-600 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-800/50', fill: 'bg-amber-500' },
  slate: { bg: 'bg-slate-50 dark:bg-slate-900/20', text: 'text-slate-600 dark:text-slate-300', border: 'border-slate-200 dark:border-slate-700', fill: 'bg-slate-400' },
};

export const ICON_MAP = {
  monitor: Monitor,
  'heart-pulse': HeartPulse,
  watch: Watch,
  package: Package,
  tag: Tag,
  shirt: Shirt,
  box: Box,
  gem: Gem,
  coffee: Coffee,
  dumbbell: Dumbbell,
};

// Tailwind's own -500 hex values (-400 for slate, to match the fallback gray already used in
// Dashboard.jsx before this map existed) — needed anywhere a chart library wants a literal color
// string instead of a CSS class (Recharts, etc).
export const HEX_TOKENS = {
  blue: '#3b82f6',
  teal: '#14b8a6',
  orange: '#f97316',
  purple: '#a855f7',
  pink: '#ec4899',
  emerald: '#10b981',
  amber: '#f59e0b',
  slate: '#94a3b8',
};

export function colorTokensFor(colorKey) {
  return COLOR_TOKENS[colorKey] || COLOR_TOKENS.slate;
}

export function hexFor(colorKey) {
  return HEX_TOKENS[colorKey] || HEX_TOKENS.slate;
}

export function iconFor(iconKey) {
  return ICON_MAP[iconKey] || Tag;
}

// Inventory.jsx category badges are a single combined class string rather than the
// bg/text/border/fill breakdown Categories.jsx's cards use.
export function categoryBadgeClasses(colorKey) {
  const t = colorTokensFor(colorKey);
  return `${t.bg} ${t.text} ${t.border}`;
}

export const COLOR_KEYS = Object.keys(COLOR_TOKENS);
export const ICON_KEYS = Object.keys(ICON_MAP);
