export const COLORS = {
  orange: '#f97316',
  darkBlue: '#1e3a8a',
  teal: '#14b8a6',
  brightBlue: '#3b82f6',
};

export const initialInventory = [
  { id: 'SKU-104', name: 'Bluetooth Speaker', category: 'Electronics', stock: 3, threshold: 10, price: '$59.00', img: '🔊', lastSoldDate: '2023-10-21', daysUnsold: 3, revenuePotential: 177 },
  { id: 'SKU-209', name: 'Fitness Band', category: 'Electronics', stock: 8, threshold: 15, price: '$35.00', img: '⌚', lastSoldDate: '2023-10-22', daysUnsold: 2, revenuePotential: 280 },
  { id: 'SKU-311', name: 'Water Bottle', category: 'Lifestyles', stock: 0, threshold: 20, price: '$24.00', img: '💧', lastSoldDate: '2023-10-10', daysUnsold: 14, revenuePotential: 0 },
  { id: 'SKU-099', name: 'Classic Sunglasses', category: 'Accessories', stock: 120, threshold: 30, price: '$15.00', img: '🕶️', lastSoldDate: '2023-06-26', daysUnsold: 120, revenuePotential: 1800 },
  { id: 'SKU-112', name: 'Leather Wallet', category: 'Accessories', stock: 12, threshold: 20, price: '$45.00', img: '👛', lastSoldDate: '2023-07-21', daysUnsold: 95, revenuePotential: 540 },
];

export const salesDemandData = [
  { name: 'Week 1', actual: 20, predicted: 15 },
  { name: 'Week 2', actual: 40, predicted: 35 },
  { name: 'Week 3', actual: 62, predicted: 65 },
  { name: 'Week 4', actual: 58, predicted: 85 },
  { name: 'Week 5', actual: null, predicted: 95 },
];