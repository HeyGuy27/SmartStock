import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enCommon from './locales/en/common.json';
import enCharts from './locales/en/charts.json';
import enModals from './locales/en/modals.json';
import enDashboard from './locales/en/dashboard.json';
import enInventory from './locales/en/inventory.json';
import enReports from './locales/en/reports.json';
import enCategories from './locales/en/categories.json';
import enAdmin from './locales/en/admin.json';
import enAlerts from './locales/en/alerts.json';
import enActivityLogs from './locales/en/activityLogs.json';
import enInventoryCounting from './locales/en/inventoryCounting.json';
import enPromotions from './locales/en/promotions.json';
import enLogin from './locales/en/login.json';
import enSettings from './locales/en/settings.json';
import enAtlas from './locales/en/atlas.json';
import enSalesDesk from './locales/en/salesDesk.json';
import enPurchaseOrders from './locales/en/purchaseOrders.json';
import enLanding from './locales/en/landing.json';

import heCommon from './locales/he/common.json';
import heCharts from './locales/he/charts.json';
import heModals from './locales/he/modals.json';
import heDashboard from './locales/he/dashboard.json';
import heInventory from './locales/he/inventory.json';
import heReports from './locales/he/reports.json';
import heCategories from './locales/he/categories.json';
import heAdmin from './locales/he/admin.json';
import heAlerts from './locales/he/alerts.json';
import heActivityLogs from './locales/he/activityLogs.json';
import heInventoryCounting from './locales/he/inventoryCounting.json';
import hePromotions from './locales/he/promotions.json';
import heLogin from './locales/he/login.json';
import heSettings from './locales/he/settings.json';
import heAtlas from './locales/he/atlas.json';
import heSalesDesk from './locales/he/salesDesk.json';
import hePurchaseOrders from './locales/he/purchaseOrders.json';
import heLanding from './locales/he/landing.json';

// Static/bundled resources — the app is small-medium and single-build, so this avoids any
// async-loading/flash-of-untranslated-content complexity an http-backend would add for no benefit.
// Hebrew pluralization needs no extra plugin: i18next resolves _one/_other via Intl.PluralRules
// automatically once lng is 'he'.
const resources = {
  en: {
    common: enCommon, charts: enCharts, modals: enModals, dashboard: enDashboard,
    inventory: enInventory, reports: enReports, categories: enCategories, admin: enAdmin,
    alerts: enAlerts, activityLogs: enActivityLogs, inventoryCounting: enInventoryCounting,
    promotions: enPromotions, login: enLogin, settings: enSettings, atlas: enAtlas,
    salesDesk: enSalesDesk, purchaseOrders: enPurchaseOrders, landing: enLanding,
  },
  he: {
    common: heCommon, charts: heCharts, modals: heModals, dashboard: heDashboard,
    inventory: heInventory, reports: heReports, categories: heCategories, admin: heAdmin,
    alerts: heAlerts, activityLogs: heActivityLogs, inventoryCounting: heInventoryCounting,
    promotions: hePromotions, login: heLogin, settings: heSettings, atlas: heAtlas,
    salesDesk: heSalesDesk, purchaseOrders: hePurchaseOrders, landing: heLanding,
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: localStorage.getItem('language') === 'he' ? 'he' : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes
  returnEmptyString: false,
});

export default i18n;
