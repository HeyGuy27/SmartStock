// Rule-based, data-driven replacement for a hardcoded aiInsight string per category.
// Priority order (most operationally urgent first): out-of-stock > low overall health >
// low-stock item > dead-stock risk > steady-state fallback.
export function getCategoryInsight(catName, stats, formatMoneyFn) {
  const { outOfStockCount, outOfStockItem, lowStockCount, lowStockItem, deadStockRisk, skus, value } = stats;
  const totalItems = skus;
  const healthyItems = totalItems - (lowStockCount || 0) - (outOfStockCount || 0);
  const healthPercentage = totalItems > 0 ? Math.round((healthyItems / totalItems) * 100) : 0;

  if (outOfStockCount === 1) {
    return `${outOfStockItem.name} (${outOfStockItem.id}) is out of stock — restock immediately to avoid lost ${catName.toLowerCase()} sales.`;
  }
  if (outOfStockCount > 1) {
    return `${outOfStockCount} items in ${catName} are out of stock, including ${outOfStockItem.name} (${outOfStockItem.id}) — prioritize restocking this category.`;
  }
  if (healthPercentage < 50) {
    return `Inventory health is at ${healthPercentage}% — over half of ${catName}'s ${totalItems} SKUs are low or out of stock. Consider raising reorder thresholds.`;
  }
  if (lowStockCount === 1) {
    return `${lowStockItem.name} (${lowStockItem.id}) is running low — schedule a restock before it stocks out.`;
  }
  if (lowStockCount > 1) {
    return `${lowStockCount} items in ${catName} are running low on stock, including ${lowStockItem.name} (${lowStockItem.id}).`;
  }
  if (deadStockRisk) {
    return `${deadStockRisk.name} (${deadStockRisk.id}) hasn't sold in ${deadStockRisk.daysUnsold} days — consider a clearance discount to recover value.`;
  }
  return `${catName} is in good shape: ${healthPercentage}% inventory health across ${totalItems} SKUs worth ${formatMoneyFn(value)}.`;
}
