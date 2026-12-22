import React from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard, User, Package, Tag, Percent, History, FileText, Settings, LogOut, Bell, ClipboardList, Bot, ShoppingCart, X, PackageCheck } from 'lucide-react';
import { categoryBadgeClasses } from '../utils/categoryColors';

const Sidebar = ({ currentPage, setCurrentPage, currentUser, onLogout, isOpen, onClose }) => {
  const { t } = useTranslation('common');
  // Items with no `roles` are visible to everyone; a `roles` allowlist restricts to those roles
  // only (default-deny — an unrecognized/missing role never sees a roles-restricted item).
  const menu = [
    { group: 'MAIN', items: [{ id: 'dashboard', labelKey: 'sidebar.nav.dashboard', icon: LayoutDashboard }, { id: 'atlas', labelKey: 'sidebar.nav.atlas', icon: Bot, roles: ['admin'] }, { id: 'admin', labelKey: 'sidebar.nav.admin', icon: User, roles: ['admin'] }] },
    { group: 'INVENTORY', items: [{ id: 'products', labelKey: 'sidebar.nav.products', icon: Package }, { id: 'salesDesk', labelKey: 'sidebar.nav.salesDesk', icon: ShoppingCart }, { id: 'purchaseOrders', labelKey: 'sidebar.nav.purchaseOrders', icon: PackageCheck }, { id: 'categories', labelKey: 'sidebar.nav.categories', icon: Tag, roles: ['admin'] }, { id: 'counting', labelKey: 'sidebar.nav.stockCounts', icon: ClipboardList }] },
    { group: 'MARKETING', items: [{ id: 'promotions', labelKey: 'sidebar.nav.promotions', icon: Percent, roles: ['admin'] }] },
    { group: 'REPORTS', items: [{ id: 'alerts', labelKey: 'sidebar.nav.alerts', icon: Bell }, { id: 'logs', labelKey: 'sidebar.nav.activityLogs', icon: History, roles: ['admin'] }, { id: 'reports', labelKey: 'sidebar.nav.salesReport', icon: FileText, roles: ['admin'] }, { id: 'settings', labelKey: 'sidebar.nav.settings', icon: Settings, roles: ['admin'] }] },
  ];

  const visibleMenu = menu
    .map(g => ({ ...g, items: g.items.filter(item => !item.roles || item.roles.includes(currentUser?.role)) }))
    .filter(g => g.items.length > 0);

  const goTo = (id) => {
    setCurrentPage(id);
    onClose?.();
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={onClose}
        />
      )}
      <div
        className={`fixed inset-y-0 start-0 z-50 w-56 bg-[#ECEEF5] dark:bg-slate-900 border-e border-[#dde0ee] dark:border-slate-800 h-full flex flex-col px-3.5 py-5 transition-transform duration-300 lg:transition-colors lg:duration-300 transform ${isOpen ? 'translate-x-0' : 'max-lg:-translate-x-full max-lg:rtl:translate-x-full'} lg:translate-x-0 lg:static lg:z-auto`}
      >
        <div className="flex items-center justify-between mb-8 px-2">
          <button
            onClick={() => goTo('dashboard')}
            className="flex items-center gap-2 text-start hover:opacity-80 transition-opacity cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full grid place-items-center shrink-0" style={{ background: 'conic-gradient(from 210deg, #4f5bff, #b9bdf5, #4f5bff)' }}><Package className="text-white w-4 h-4" /></div>
            <span className="text-base font-bold text-[#232633] dark:text-white tracking-tight">SmartStock</span>
          </button>
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto">
          {visibleMenu.map(g => (
            <div key={g.group}>
              <p className="text-[10.5px] font-semibold text-[#8b90b3] tracking-[0.12em] mb-2 px-2.5 uppercase">{t(`sidebar.group.${g.group}`)}</p>
              <div className="space-y-0.5">
                {g.items.map(item => (
                  <button
                    key={item.id}
                    onClick={() => goTo(item.id)}
                    className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-[9px] transition-all cursor-pointer ${currentPage === item.id ? 'bg-white dark:bg-slate-800 text-[#232633] dark:text-white font-semibold shadow-[0_1px_3px_rgba(35,38,51,0.08)]' : 'text-[#555a75] dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800'}`}
                  >
                    <item.icon className="w-[18px] h-[18px] shrink-0" /> <span className="text-sm font-medium">{t(item.labelKey)}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Persistent User Profile */}
        <div className="mt-auto pt-4 border-t border-[#dde0ee] dark:border-slate-800 px-1 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0">
            <img src={currentUser?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentUser?.name || 'Guest'}`} alt={t('sidebar.profileAlt')} className="w-full h-full object-cover" />
          </div>
          <div className="flex flex-col overflow-hidden flex-1">
            <span className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">{currentUser?.name || t('sidebar.guest')}</span>
            <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border w-fit mt-0.5 ${categoryBadgeClasses('slate')}`}>
              {currentUser?.role || ''}
            </span>
          </div>
          <button
            onClick={onLogout}
            title={t('sidebar.logout')}
            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4 rtl:-scale-x-100" />
          </button>
        </div>
      </div>
    </>
  );
};

export default Sidebar;
