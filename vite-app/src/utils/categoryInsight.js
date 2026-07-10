// Rule-based, data-driven replacement for a hardcoded aiInsight string per category.
// Priority order (most operationally urgent first): out-of-stock > low overall health >
// low-stock item > dead-stock risk > steady-state fallback.
export function getCategoryInsight(catName, stats, formatMoneyFn, t) {
  const { outOfStockCount, outOfStockItem, lowStockCount, lowStockItem, deadStockRisk, skus, value } = stats;
  const totalItems = skus;
  const healthyItems = totalItems - (lowStockCount || 0) - (outOfStockCount || 0);
  const healthPercentage = totalItems > 0 ? Math.round((healthyItems / totalItems) * 100) : 0;

  if (outOfStockCount === 1) {
    return t('categoryInsight.singleOutOfStock', {
      itemName: outOfStockItem.name,
      itemId: outOfStockItem.id,
      catNameLower: catName.toLowerCase(),
    });
  }
  if (outOfStockCount > 1) {
    return t('categoryInsight.multipleOutOfStock', {
      count: outOfStockCount,
      catName,
      itemName: outOfStockItem.name,
      itemId: outOfStockItem.id,
    });
  }
  if (healthPercentage < 50) {
    return t('categoryInsight.lowHealth', {
      healthPercentage,
      catName,
      totalItems,
    });
  }
  if (lowStockCount === 1) {
    return t('categoryInsight.singleLowStock', {
      itemName: lowStockItem.name,
      itemId: lowStockItem.id,
    });
  }
  if (lowStockCount > 1) {
    return t('categoryInsight.multipleLowStock', {
      count: lowStockCount,
      catName,
      itemName: lowStockItem.name,
      itemId: lowStockItem.id,
    });
  }
  if (deadStockRisk) {
    return t('categoryInsight.deadStockRisk', {
      itemName: deadStockRisk.name,
      itemId: deadStockRisk.id,
      days: deadStockRisk.daysUnsold,
    });
  }
  return t('categoryInsight.healthy', {
    catName,
    healthPercentage,
    totalItems,
    value: formatMoneyFn(value),
  });
}
