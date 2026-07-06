// Single source of truth for supplier lead time by category. Previously this existed only as a
// hardcoded ternary in vite-app/src/App.jsx, used purely for cosmetic purchase-order text — now
// it's the real window the AI-driven restock recommendation sums expected demand over.
export const LEAD_TIME_DAYS_BY_CATEGORY = { Electronics: 14, Lifestyles: 7 };
export const DEFAULT_LEAD_TIME_DAYS = 10; // Accessories + anything else

export function getLeadTimeDays(category) {
  return LEAD_TIME_DAYS_BY_CATEGORY[category] ?? DEFAULT_LEAD_TIME_DAYS;
}
