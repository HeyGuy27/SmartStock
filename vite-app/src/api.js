const TOKEN_KEY = 'smartstock_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const res = await fetch(`/api${path}`, { ...options, headers });

  if (res.status === 401) {
    setToken(null);
    throw new Error('Session expired — please log in again');
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }

  if (res.status === 204) return null;
  return res.json();
}

export async function login(email, password) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Login failed');
  setToken(body.token);
  return body.user;
}

export function logout() {
  setToken(null);
}

export function getSimulationStatus() {
  return apiFetch('/simulation/status');
}

export function startSimulation(tickIntervalMs) {
  return apiFetch('/simulation/start', { method: 'POST', body: JSON.stringify({ tickIntervalMs }) });
}

export function stopSimulation() {
  return apiFetch('/simulation/stop', { method: 'POST' });
}

export function setSimulationSpeed(tickIntervalMs) {
  return apiFetch('/simulation/speed', { method: 'POST', body: JSON.stringify({ tickIntervalMs }) });
}

export function clearActivityLogs() {
  return apiFetch('/activity-logs', { method: 'DELETE' });
}

export function getRecentSales(limit = 20) {
  return apiFetch(`/sales/recent?limit=${limit}`);
}

export function recordSale(payload) {
  return apiFetch('/sales', { method: 'POST', body: JSON.stringify(payload) });
}

export function recordReturn(payload) {
  return apiFetch('/returns', { method: 'POST', body: JSON.stringify(payload) });
}

export function retrainAiModel() {
  return apiFetch('/ai/retrain', { method: 'POST' });
}

export function getProductForecast(sku) {
  return apiFetch(`/forecast/product/${encodeURIComponent(sku)}`);
}

export function getPeriodReports(type) {
  return apiFetch(`/reports/periods?type=${type}`);
}

export function getRotationReport(type) {
  return apiFetch(`/reports/rotation?type=${type}`);
}

export function getProductSalesHistory(sku) {
  return apiFetch(`/reports/product/${encodeURIComponent(sku)}`);
}

export function getProductsTrend() {
  return apiFetch('/forecast/products-trend');
}

export function getDashboardAiInsight() {
  return apiFetch('/dashboard/ai-insight');
}

export function getAppSettings() {
  return apiFetch('/settings');
}

export function updateAppSettings(patch) {
  return apiFetch('/settings', { method: 'PATCH', body: JSON.stringify(patch) });
}

export function getAlerts(unreadOnly = true, limit = 300) {
  return apiFetch(`/alerts?unread=${unreadOnly}&limit=${limit}`);
}

export function markAlertRead(id) {
  return apiFetch(`/alerts/${id}/read`, { method: 'PATCH' });
}

export function clearAllAlerts() {
  return apiFetch('/alerts', { method: 'DELETE' });
}

export function markAllAlertsRead() {
  return apiFetch('/alerts/read-all', { method: 'PATCH' });
}

// Alert handling workflow: status is open|acknowledged|investigating|resolved; resolving
// requires payload.reason (damaged|theft_suspected|counting_error|supplier_shortfall|other),
// and reason 'other' requires payload.note.
export function updateAlertStatus(id, payload) {
  return apiFetch(`/alerts/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export function getAlertHistory(limit = 100) {
  return apiFetch(`/alerts/history?limit=${limit}`);
}

export function getActivityLogsForSku(sku, limit = 8) {
  return apiFetch(`/activity-logs?sku=${encodeURIComponent(sku)}&limit=${limit}`);
}

export function getPromotions() {
  return apiFetch('/promotions');
}

export function getAiPromotionRecommendations() {
  return apiFetch('/promotions/ai-recommendations');
}

export function applyPromotion(payload) {
  return apiFetch('/promotions/apply', { method: 'POST', body: JSON.stringify(payload) });
}

export function endPromotion(id) {
  return apiFetch(`/promotions/${id}/end`, { method: 'POST' });
}

export function reactivatePromotion(id) {
  return apiFetch(`/promotions/${id}/reactivate`, { method: 'POST' });
}

export function deletePromotion(id) {
  return apiFetch(`/promotions/${id}`, { method: 'DELETE' });
}

// Atlas's local LLM assistant (local-ai/assistant-service) — see local-ai/Atlas_Instructions.md.
// history is a short list of { role: 'user'|'assistant', content } turns for conversation memory.
// lang picks which Ollama model handles this request (see Atlas_Instructions.md's "Hebrew query
// understanding" section) — omit/leave as 'en' for the default model, unchanged behavior.
// Whether the local-LLM Atlas is configured in this deployment. The public demo runs with it
// disabled (no Ollama on Render), and the Atlas page explains that instead of hiding it.
export function getAssistantStatus() {
  return apiFetch('/assistant/status');
}

export function queryAssistant(message, history = [], lang = 'en') {
  return apiFetch('/assistant/query', { method: 'POST', body: JSON.stringify({ message, history, lang }) });
}

export function confirmAssistantAction(toolCall) {
  return apiFetch('/assistant/confirm', { method: 'POST', body: JSON.stringify({ toolCall }) });
}

// Atlas audit log (admin-only): recent Atlas-initiated actions, each undoable while the
// affected state hasn't changed since.
export function getAssistantAudit(limit = 10) {
  return apiFetch(`/assistant/audit?limit=${limit}`);
}

export function undoAssistantAction(id) {
  return apiFetch(`/assistant/audit/${id}/undo`, { method: 'POST' });
}

// Best-effort: asks assistant-service to start loading the language-appropriate Ollama model in
// the background, fired when the site's language toggle changes so a later Atlas message doesn't
// eat the ~20s cold-load. Never throws — a failure here must never break the language switch itself.
export function warmUpAssistant(lang) {
  return apiFetch('/assistant/warm-up', { method: 'POST', body: JSON.stringify({ lang }) }).catch(() => {});
}

export function submitStockCount(payload) {
  return apiFetch('/stock-counts', { method: 'POST', body: JSON.stringify(payload) });
}

export function getUsers() {
  return apiFetch('/users');
}

export function createUser(payload) {
  return apiFetch('/users', { method: 'POST', body: JSON.stringify(payload) });
}

export function deleteUser(id) {
  return apiFetch(`/users/${id}`, { method: 'DELETE' });
}

export function importInventoryCsv(csv) {
  return apiFetch('/inventory/import', { method: 'POST', body: JSON.stringify({ csv }) });
}

// Purchase orders: stock only moves on receive (backend logs an explained
// 'Restock' movement per item). Create may return warning.duplicateOpenSkus when a
// SKU is already on another open order — allowed, but the UI surfaces it.
export function getPurchaseOrders(status = null) {
  return apiFetch(`/purchase-orders${status ? `?status=${encodeURIComponent(status)}` : ''}`);
}

export function createPurchaseOrder(payload) {
  return apiFetch('/purchase-orders', { method: 'POST', body: JSON.stringify(payload) });
}

export function receivePurchaseOrder(id) {
  return apiFetch(`/purchase-orders/${id}/receive`, { method: 'POST' });
}

export function cancelPurchaseOrder(id) {
  return apiFetch(`/purchase-orders/${id}/cancel`, { method: 'POST' });
}

export function getCategories() {
  return apiFetch('/categories');
}

export function createCategory(payload) {
  return apiFetch('/categories', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateCategory(name, payload) {
  return apiFetch(`/categories/${encodeURIComponent(name)}`, { method: 'PATCH', body: JSON.stringify(payload) });
}

export function moveProductsToCategory(name, productIds) {
  return apiFetch(`/categories/${encodeURIComponent(name)}/products`, {
    method: 'PATCH',
    body: JSON.stringify({ productIds }),
  });
}

export function deleteCategory(name) {
  return apiFetch(`/categories/${encodeURIComponent(name)}`, { method: 'DELETE' });
}

export function mapSaleFromApi(s) {
  return {
    id: s.id,
    sku: s.sku_id,
    name: s.name,
    img: s.img,
    date: s.date,
    unitsSold: s.units_sold,
    isWeekend: !!s.is_weekend,
    isPromotion: !!s.is_promotion,
  };
}

export function mapProductFromApi(p) {
  return {
    id: p.id,
    name: p.name,
    hebrewName: p.hebrew_name,
    category: p.category,
    price: p.price,
    stock: p.stock,
    threshold: p.threshold,
    img: p.img,
    lastSoldDate: p.last_sold_date,
    daysUnsold: p.days_unsold,
    revenuePotential: p.revenue_potential,
  };
}

const ACTION_COLORS = {
  'Product Added': 'bg-blue-100 text-blue-700',
  'Restock': 'bg-purple-100 text-purple-700',
  'Inventory Update': 'bg-purple-100 text-purple-700',
  'System Restock': 'bg-blue-100 text-blue-700',
  'Auto Restock': 'bg-teal-100 text-teal-700',
  'Return': 'bg-amber-100 text-amber-700',
  'Refund Requested': 'bg-amber-100 text-amber-700',
  'Refund Approved': 'bg-green-100 text-green-700',
  'Refund Declined': 'bg-red-100 text-red-700',
  'Shrinkage': 'bg-red-100 text-red-700',
  'Reported Missing': 'bg-red-100 text-red-700',
  'Product Removed': 'bg-red-100 text-red-700',
  'New Sale': 'bg-green-100 text-green-700',
  'Stock Count': 'bg-slate-100 text-slate-700',
  'Purchase Order': 'bg-indigo-100 text-indigo-700',
};

export function actionColorFor(action) {
  return ACTION_COLORS[action] || 'bg-slate-100 text-slate-700';
}

export function changeColorFor(change) {
  if (typeof change === 'string' && change.trim().startsWith('-')) return 'bg-red-100 text-red-700';
  if (typeof change === 'string' && change.trim().startsWith('+')) return 'bg-green-100 text-green-700';
  return 'bg-slate-100 text-slate-700';
}

export function mapLogFromApi(l) {
  return {
    id: l.id,
    timestamp: l.timestamp,
    user: l.user,
    empId: l.emp_id,
    action: l.action,
    item: l.item,
    sku: l.sku,
    change: l.change,
    deviceId: l.device_id,
    actionColor: actionColorFor(l.action),
    changeColor: changeColorFor(l.change),
  };
}
