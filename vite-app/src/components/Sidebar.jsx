import React from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard, User, Package, Tag, Percent, History, FileText, Settings, LogOut, Bell, ClipboardList, Bot, ShoppingCart, X } from 'lucide-react';
import { categoryBadgeClasses } from '../utils/categoryColors';

const Sidebar = ({ currentPage, setCurrentPage, currentUser, onLogout, isOpen, onClose }) => {
  const { t } = useTranslation('common');
  // Items with no `roles` are visible to everyone; a `roles` allowlist restricts to those roles
  // only (default-deny — an unrecognized/missing role never sees a roles-restricted item).
  const menu = [
    { group: 'MAIN', items: [{ id: 'dashboard', labelKey: 'sidebar.nav.dashboard', icon: LayoutDashboard }, { id: 'atlas', labelKey: 'sidebar.nav.atlas', icon: Bot, roles: ['admin'] }, { id: 'admin', labelKey: 'sidebar.nav.admin', icon: User, roles: ['admin'] }] },
    { group: 'INVENTORY', items: [{ id: 'products', labelKey: 'sidebar.nav.products', icon: Package }, { id: 'salesDesk', labelKey: 'sidebar.nav.salesDesk', icon: ShoppingCart }, { id: 'categories', labelKey: 'sidebar.nav.categories', icon: Tag, roles: ['admin'] }, { id: 'counting', labelKey: 'sidebar.nav.stockCounts', icon: ClipboardList }] },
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
        className={`fixed inset-y-0 start-0 z-50 w-64 bg-white dark:bg-slate-900 border-e border-slate-200 dark:border-slate-800 h-full flex flex-col p-6 transition-transform duration-300 lg:transition-colors lg:duration-300 transform ${isOpen ? 'translate-x-0' : 'max-lg:-translate-x-full max-lg:rtl:translate-x-full'} lg:translate-x-0 lg:static lg:z-auto`}
      >
        <div className="flex items-center justify-between mb-10">
          <button
            onClick={() => goTo('dashboard')}
            className="flex items-center gap-2 text-start hover:opacity-80 transition-opacity cursor-pointer"
          >
            <div className="bg-orange-500 p-1.5 rounded-lg"><Package className="text-white w-5 h-5" /></div>
            <span className="text-xl font-bold text-slate-800 dark:text-white">SmartStock</span>
          </button>
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 space-y-8 overflow-y-auto">
          {visibleMenu.map(g => (
            <div key={g.group}>
              <p className="text-[10px] font-bold text-slate-400 tracking-widest mb-4 uppercase">{t(`sidebar.group.${g.group}`)}</p>
              <div className="space-y-2">
                {g.items.map(item => (
                  <button
                    key={item.id}
                    onClick={() => goTo(item.id)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all cursor-pointer ${currentPage === item.id ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                  >
                    <item.icon className="w-5 h-5" /> <span className="text-sm font-medium">{t(item.labelKey)}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Persistent User Profile */}
        <div className="mt-auto pt-6 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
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
