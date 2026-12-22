import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Users, Settings, Link as LinkIcon, Building2,
  Search, Bell, ShieldCheck, Plus, CheckCircle2,
  AlertCircle, RefreshCw, SlidersHorizontal, UserPlus,
  PlayCircle, Check, Brain, Trash2
} from 'lucide-react';
import Header from '../components/Header';
import AddUserModal from '../components/AddUserModal';
import ConfirmModal from '../components/ConfirmModal';
import { updateAppSettings, getUsers, deleteUser, retrainAiModel } from '../api';
import { categoryBadgeClasses } from '../utils/categoryColors';
import { useAuth } from '../AuthContext';
import UserAvatar from '../components/UserAvatar';

const mockIntegrations = [
  { id: 1, name: 'Shopify Store', type: 'E-commerce', status: 'Connected', lastSync: '5 mins ago', icon: '🛍️' },
  { id: 2, name: 'POS Terminals', type: 'Retail Hardware', status: 'Warning', active: 3, offline: 1, icon: '💳' },
  { id: 3, name: 'ERP System', type: 'Enterprise', status: 'Syncing', icon: '🏢' }
];

const mockBranches = [
  { id: 1, name: 'HQ Branch', isDefault: true, manager: 'Guy Grinberg', totalSkus: 12450, capacity: '85%' },
  { id: 2, name: 'Downtown Store', isDefault: false, manager: 'Mike Ross', totalSkus: 3200, capacity: '60%' },
  { id: 3, name: 'Eastside Warehouse', isDefault: false, manager: 'Sarah Chen', totalSkus: 45000, capacity: '92%' }
];

const Admin = ({ appSettings, setAppSettings }) => {
  const { t } = useTranslation('admin');
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('team');
  const [deadStockDays, setDeadStockDays] = useState(appSettings?.deadStockDays ?? 90);
  const [defaultThreshold, setDefaultThreshold] = useState(appSettings?.defaultThreshold ?? 20);
  const [restockBufferPct, setRestockBufferPct] = useState(appSettings?.restockBufferPct ?? 10);
  const [savedField, setSavedField] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [users, setUsers] = useState([]);
  const [usersError, setUsersError] = useState('');
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [deleteUserTarget, setDeleteUserTarget] = useState(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [deleteUserError, setDeleteUserError] = useState('');
  const [isRetraining, setIsRetraining] = useState(false);
  const [retrainError, setRetrainError] = useState('');
  const [retrainStats, setRetrainStats] = useState(null);

  const loadUsers = () => {
    getUsers().then(setUsers).catch((err) => setUsersError(err.message));
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleConfirmDeleteUser = async () => {
    if (!deleteUserTarget) return;
    setIsDeletingUser(true);
    setDeleteUserError('');
    try {
      await deleteUser(deleteUserTarget.id);
      setDeleteUserTarget(null);
      loadUsers();
    } catch (err) {
      setDeleteUserError(err.message);
    } finally {
      setIsDeletingUser(false);
    }
  };

  const handleRetrain = async () => {
    setIsRetraining(true);
    setRetrainError('');
    setRetrainStats(null);
    try {
      const stats = await retrainAiModel();
      setRetrainStats(stats);
    } catch (err) {
      setRetrainError(err.message);
    } finally {
      setIsRetraining(false);
    }
  };

  const persistSettings = async (patch, fieldKey) => {
    setSettingsError('');
    try {
      const updated = await updateAppSettings(patch);
      setAppSettings?.(prev => ({ ...prev, ...updated }));
      setSavedField(fieldKey);
      setTimeout(() => setSavedField(''), 2000);
    } catch (err) {
      setSettingsError(err.message);
    }
  };

  const tabs = [
    { id: 'team', label: t('tabs.team'), icon: Users },
    { id: 'system', label: t('tabs.system'), icon: Settings },
    { id: 'integrations', label: t('tabs.integrations'), icon: LinkIcon },
    { id: 'branches', label: t('tabs.branches'), icon: Building2 }
  ];

  return (
    <div className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900">
      <Header pageTitleSearchPlaceholder={t('header.searchPlaceholder')} />
      <div className="flex-1 overflow-auto p-8 font-sans pb-20 animate-in fade-in slide-in-from-bottom-2 duration-300">
        {/* 2. Header Section */}
      <div className="flex justify-between items-end mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight">{t('title')}</h1>
            <span className="bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-300 text-[10px] font-black px-3 py-1 rounded-full flex items-center gap-1 uppercase tracking-wider">
              <ShieldCheck className="w-3 h-3" />
              {t('adminAccess')}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4" />
            {t('subtitle')}
          </p>
        </div>
      </div>

      {/* 3. Tabs Navigation */}
      <div className="flex gap-4 mb-8 border-b border-slate-200 dark:border-slate-700 pb-px overflow-x-auto flex-nowrap">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-6 py-3 font-bold text-sm transition-all relative shrink-0 ${
                isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
              {isActive && (
                <span className="absolute bottom-0 start-0 w-full h-0.5 bg-blue-600 rounded-t-full"></span>
              )}
            </button>
          );
        })}
      </div>

      {/* 4. Tab Content Area */}
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
        
        {/* TEAM MANAGEMENT TAB */}
        {activeTab === 'team' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">{t('users.heading')}</h2>
              <button
                onClick={() => setIsAddUserOpen(true)}
                className="bg-[#1e3a8a] text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm hover:bg-blue-900 transition-colors shadow-sm cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                {t('users.addUser')}
              </button>
            </div>

            {usersError && (
              <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-4 py-2.5 rounded-xl -mt-2">{t('users.loadError', { error: usersError })}</p>
            )}
            {deleteUserError && (
              <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-4 py-2.5 rounded-xl -mt-2">{t('users.deleteError', { error: deleteUserError })}</p>
            )}

            <div className="bg-white dark:bg-slate-800 rounded-[24px] shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
              <div className="overflow-x-auto w-full">
              <table className="w-full text-start min-w-[700px]">
                <thead className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700">
                  <tr>
                    <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">{t('users.table.user')}</th>
                    <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">{t('users.table.role')}</th>
                    <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">{t('users.table.email')}</th>
                    <th className="px-8 py-5 text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest text-end">{t('users.table.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                  {users.map(user => {
                    const isSelf = user.id === currentUser?.id;
                    return (
                      <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors group">
                        <td className="px-8 py-5">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-700 border-2 border-white dark:border-slate-800 shadow-sm overflow-hidden">
                              <UserAvatar name={user.name} src={user.avatar} textClassName="text-sm" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{user.name}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-8 py-5">
                          <span className={`text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded-full border ${categoryBadgeClasses('slate')}`}>
                            {user.role}
                          </span>
                        </td>
                        <td className="px-8 py-5">
                          <span className="text-sm text-slate-500 dark:text-slate-400">{user.email}</span>
                        </td>
                        <td className="px-8 py-5 text-end">
                          <button
                            onClick={() => setDeleteUserTarget(user)}
                            disabled={isSelf}
                            title={isSelf ? t('users.deleteSelfTooltip') : t('users.deleteTooltip')}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        )}

        <AddUserModal open={isAddUserOpen} onClose={() => setIsAddUserOpen(false)} onCreated={loadUsers} />

        <ConfirmModal
          open={!!deleteUserTarget}
          title={t('users.deleteConfirmTitle')}
          message={deleteUserTarget ? t('users.deleteConfirmMessage', { name: deleteUserTarget.name }) : ''}
          confirmLabel={t('users.deleteTooltip')}
          loading={isDeletingUser}
          onCancel={() => setDeleteUserTarget(null)}
          onConfirm={handleConfirmDeleteUser}
        />

        {/* SYSTEM CONFIGURATION TAB */}
        {activeTab === 'system' && (
          <div>
          {settingsError && (
            <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-4 py-2.5 rounded-xl mb-6">{t('system.saveError', { error: settingsError })}</p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col group hover:shadow-md transition-all">
              <div className="w-12 h-12 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">{t('system.inventoryDefaults.title')}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">{t('system.inventoryDefaults.description')}</p>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-2">
                    {t('system.inventoryDefaults.defaultThreshold')}
                    {savedField === 'defaultThreshold' && <span className="text-green-600 dark:text-green-400 normal-case flex items-center gap-1"><Check className="w-3 h-3" /> {t('system.saved')}</span>}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={defaultThreshold}
                    onChange={(e) => setDefaultThreshold(Number(e.target.value))}
                    onBlur={() => persistSettings({ defaultThreshold }, 'defaultThreshold')}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-slate-800 dark:text-slate-200 font-bold outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5">{t('system.inventoryDefaults.thresholdHint')}</p>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col group hover:shadow-md transition-all">
              <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <RefreshCw className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">{t('system.restockParams.title')}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">{t('system.restockParams.description')}</p>

              <div className="space-y-6">
                <div>
                  <div className="flex justify-between items-end mb-2">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                      {t('system.restockParams.restockBuffer')}
                      {savedField === 'restockBufferPct' && <span className="text-green-600 dark:text-green-400 normal-case flex items-center gap-1"><Check className="w-3 h-3" /> {t('system.saved')}</span>}
                    </label>
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">{restockBufferPct}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="15"
                    step="1"
                    value={restockBufferPct}
                    onChange={(e) => setRestockBufferPct(Number(e.target.value))}
                    onMouseUp={() => persistSettings({ restockBufferPct }, 'restockBufferPct')}
                    onTouchEnd={() => persistSettings({ restockBufferPct }, 'restockBufferPct')}
                    className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5">{t('system.restockParams.bufferHint')}</p>
                  <div className="flex justify-between text-xs font-bold text-slate-400 dark:text-slate-500 mt-2">
                    <span>0%</span>
                    <span>15%</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col md:col-span-2 group hover:shadow-md transition-all">
              <div className="w-12 h-12 bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">{t('system.deadStockRule.title')}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">{t('system.deadStockRule.description')}</p>

              <div className="space-y-6">
                <div>
                  <div className="flex justify-between items-end mb-2">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                      {t('system.deadStockRule.inactivityPeriod')}
                      {savedField === 'deadStockDays' && <span className="text-green-600 dark:text-green-400 normal-case flex items-center gap-1"><Check className="w-3 h-3" /> {t('system.saved')}</span>}
                    </label>
                    <span className="text-lg font-black text-orange-600 dark:text-orange-400">{t('system.deadStockRule.daysValue', { count: deadStockDays })}</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="180"
                    step="10"
                    value={deadStockDays}
                    onChange={(e) => setDeadStockDays(Number(e.target.value))}
                    onMouseUp={() => persistSettings({ deadStockDays }, 'deadStockDays')}
                    onTouchEnd={() => persistSettings({ deadStockDays }, 'deadStockDays')}
                    className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
                  />
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5">{t('system.deadStockRule.hint')}</p>
                  <div className="flex justify-between text-xs font-bold text-slate-400 dark:text-slate-500 mt-2">
                    <span>30</span>
                    <span>180</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col md:col-span-2 group hover:shadow-md transition-all">
              <div className="w-12 h-12 bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <Brain className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">{t('system.aiModel.title')}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">{t('system.aiModel.description')}</p>

              {retrainError && (
                <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-4 py-2.5 rounded-xl mb-4">{t('system.aiModel.retrainError', { error: retrainError })}</p>
              )}
              {retrainStats && (
                <p className="text-sm text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 px-4 py-2.5 rounded-xl mb-4 flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  {t('system.aiModel.retrainSuccess', { rows: retrainStats.rows_trained, mae: retrainStats.mae })}
                </p>
              )}

              <button
                onClick={handleRetrain}
                disabled={isRetraining}
                className="self-start bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-colors shadow-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isRetraining ? 'animate-spin' : ''}`} />
                {isRetraining ? t('system.aiModel.retraining') : t('system.aiModel.retrainNow')}
              </button>
            </div>
          </div>
          </div>
        )}

        {/* INTEGRATIONS TAB */}
        {activeTab === 'integrations' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {mockIntegrations.map(integration => (
              <div key={integration.id} className="bg-white dark:bg-slate-800 p-6 rounded-[24px] shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-all flex flex-col h-full">
                <div className="flex justify-between items-start mb-6">
                  <div className="text-3xl">{integration.icon}</div>
                  {integration.status === 'Connected' && (
                    <span className="flex items-center gap-1 text-[10px] font-bold text-green-700 dark:text-green-300 bg-green-100 dark:bg-green-900/40 px-2.5 py-1 rounded-full uppercase tracking-wider">
                      <CheckCircle2 className="w-3 h-3" /> {t('integrations.connected')}
                    </span>
                  )}
                  {integration.status === 'Warning' && (
                    <span className="flex items-center gap-1 text-[10px] font-bold text-orange-700 dark:text-orange-300 bg-orange-100 dark:bg-orange-900/40 px-2.5 py-1 rounded-full uppercase tracking-wider">
                      <AlertCircle className="w-3 h-3" /> {t('integrations.issueDetected')}
                    </span>
                  )}
                  {integration.status === 'Syncing' && (
                    <span className="flex items-center gap-1 text-[10px] font-bold text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/40 px-2.5 py-1 rounded-full uppercase tracking-wider">
                      <RefreshCw className="w-3 h-3 animate-spin" /> {t('integrations.syncing')}
                    </span>
                  )}
                </div>

                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">{integration.name}</h3>
                <p className="text-sm font-medium text-slate-400 dark:text-slate-500 mb-6">{integration.type}</p>

                <div className="mt-auto pt-6 border-t border-slate-100 dark:border-slate-700">
                  {integration.lastSync && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 flex justify-between">
                      <span className="font-bold uppercase tracking-wider">{t('integrations.lastSync')}</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">{integration.lastSync}</span>
                    </p>
                  )}
                  {integration.active !== undefined && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 flex justify-between items-center">
                      <span className="font-bold uppercase tracking-wider">{t('integrations.deviceStatus')}</span>
                      <span className="font-medium flex gap-2">
                        <span className="text-green-600 dark:text-green-400">{t('integrations.activeCount', { count: integration.active })}</span>
                        <span className="text-slate-300 dark:text-slate-600">|</span>
                        <span className="text-red-500 dark:text-red-400">{t('integrations.offlineCount', { count: integration.offline })}</span>
                      </span>
                    </p>
                  )}

                  <button
                    disabled
                    title={t('integrations.manageDisabledTitle')}
                    className="w-full bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-600 font-bold py-2.5 rounded-xl text-sm cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {integration.status === 'Syncing' ? t('integrations.managing') : t('integrations.manage')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* BRANCHES TAB */}
        {activeTab === 'branches' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">{t('branches.heading')}</h2>
              <button
                disabled
                title={t('branches.addBranchDisabledTitle')}
                className="bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500 px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
                {t('branches.addBranch')}
              </button>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500 -mt-4">{t('branches.mockNotice')}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {mockBranches.map(branch => (
                <div key={branch.id} className="bg-white dark:bg-slate-800 p-6 rounded-[24px] shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-all relative overflow-hidden group">
                  {branch.isDefault && (
                     <div className="absolute top-0 end-0 bg-blue-500 text-white text-[10px] font-black px-4 py-1.5 rounded-bl-xl uppercase tracking-wider z-10">
                        {t('branches.primaryNode')}
                     </div>
                  )}
                  <div className="flex items-start gap-4 mb-6 relative z-10">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${branch.isDefault ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                      <Building2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 leading-tight mb-1">{branch.name}</h3>
                      <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{t('branches.managerLabel', { manager: branch.manager })}</p>
                    </div>
                  </div>

                  <div className="space-y-4 mb-6 relative z-10">
                    <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900 p-3 rounded-xl">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t('branches.totalSkus')}</span>
                      <span className="text-sm font-black text-slate-800 dark:text-slate-200">{branch.totalSkus.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900 p-3 rounded-xl">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{t('branches.storageCap')}</span>
                      <span className="text-sm font-black text-slate-800 dark:text-slate-200">{branch.capacity}</span>
                    </div>
                  </div>

                  <button
                    disabled
                    title={t('branches.viewOperationsDisabledTitle')}
                    className="w-full bg-slate-50 dark:bg-slate-900/60 border-2 border-slate-100 dark:border-slate-700 text-slate-300 dark:text-slate-600 font-bold py-2.5 rounded-xl text-sm cursor-not-allowed relative z-10"
                  >
                    {t('branches.viewOperations')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
    </div>
  );
};

export default Admin;
