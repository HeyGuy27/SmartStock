import React, { useState } from 'react';
import {
  User, Bell, Monitor, Shield, Search, ChevronDown, CheckCircle2,
  BellRing, Mail, Smartphone, Moon, Sun, MonitorSmartphone,
  Globe, Key, SmartphoneNfc, LogOut, Check, Banknote, Sparkles
} from 'lucide-react';
import Header from '../components/Header';

export default function Settings({ isDemoMode, setIsDemoMode, currency, setCurrency, theme, setTheme }) {
  const [activeTab, setActiveTab] = useState('profile');
  const [showToast, setShowToast] = useState(false);

  const handleSave = () => {
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const tabs = [
    { id: 'profile', label: 'Profile Settings', icon: User },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'display', label: 'Display & Appearance', icon: Monitor },
    { id: 'security', label: 'Security & Access', icon: Shield }
  ];

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#F3F4F6] dark:bg-slate-900 relative transition-colors duration-300">
      <Header />

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto p-8 animate-in fade-in slide-in-from-bottom-2 duration-300">

        {/* Title Section */}
        <div className="mb-8">
          <h1 className="text-3xl font-black text-slate-800 dark:text-white tracking-tight flex items-center gap-3">
            Account Settings
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-2 font-medium">Manage your personal preferences, notifications, and security.</p>
        </div>

        <div className="flex flex-col lg:flex-row gap-8 pb-20">
          {/* Settings Sidebar */}
          <div className="w-full lg:w-64 shrink-0 space-y-2">
            {tabs.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-5 py-4 rounded-2xl transition-all font-bold text-sm ${isActive
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 border border-slate-100 dark:border-slate-700 hover:border-slate-200 dark:hover:border-slate-600 shadow-sm'
                    }`}
                >
                  <Icon className="w-5 h-5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Settings Content Area */}
          <div className="flex-1">

            {/* PROFILE TAB */}
            {activeTab === 'profile' && (
              <div className="bg-white rounded-[32px] p-8 shadow-sm border border-slate-200 animate-in fade-in duration-300">
                <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                  <User className="w-6 h-6 text-blue-500" /> Personal Information
                </h2>

                <div className="flex items-center gap-8 mb-10 pb-10 border-b border-slate-100">
                  <div className="relative group">
                    <div className="w-24 h-24 rounded-full bg-slate-100 border-4 border-white shadow-xl overflow-hidden shrink-0">
                      <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Guy" alt="Guy Grinberg" className="w-full h-full object-cover" />
                    </div>
                    <div className="absolute inset-0 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                      <span className="text-white text-xs font-bold">Edit Photo</span>
                    </div>
                  </div>
                  <div>
                    <button className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2.5 rounded-xl font-bold text-sm transition-colors mb-2">Change Avatar</button>
                    <p className="text-xs text-slate-500">JPG, GIF or PNG. 1MB max.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Full Name</label>
                    <input type="text" defaultValue="Guy Grinberg" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-800 font-medium outline-none focus:ring-2 focus:ring-blue-500/20" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">System Role</label>
                    <input type="text" defaultValue="Inventory Manager" disabled className="w-full bg-slate-100 border border-slate-200 rounded-xl px-4 py-3 text-slate-500 font-medium outline-none cursor-not-allowed" />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Email Address</label>
                    <input type="email" defaultValue="guy.grinberg@smartstock.com" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-slate-800 font-medium outline-none focus:ring-2 focus:ring-blue-500/20" />
                  </div>
                </div>
              </div>
            )}

            {/* NOTIFICATIONS TAB */}
            {activeTab === 'notifications' && (
              <div className="bg-white rounded-[32px] p-8 shadow-sm border border-slate-200 animate-in fade-in duration-300">
                <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                  <Bell className="w-6 h-6 text-orange-500" /> Notification Preferences
                </h2>

                <div className="space-y-6">
                  {[
                    { title: "Low Stock Alerts", desc: "Get notified when items drop below safety thresholds.", icon: BellRing, color: "text-orange-500", bg: "bg-orange-50", defaultChecked: true },
                    { title: "Daily Sales Summary", desc: "Receive an end-of-day digest of crucial sales metrics.", icon: Mail, color: "text-blue-500", bg: "bg-blue-50", defaultChecked: true },
                    { title: "Dead Stock Updates", desc: "Weekly reporting on stagnant inventory risks.", icon: Smartphone, color: "text-purple-500", bg: "bg-purple-50", defaultChecked: false }
                  ].map((item, i) => (
                    <div key={i} className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50 transition-colors">
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${item.bg} ${item.color}`}>
                          <item.icon className="w-6 h-6" />
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-800">{item.title}</h4>
                          <p className="text-sm text-slate-500">{item.desc}</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" className="sr-only peer" defaultChecked={item.defaultChecked} />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* DISPLAY TAB */}
            {activeTab === 'display' && (
              <div className="bg-white rounded-[32px] p-8 shadow-sm border border-slate-200 animate-in fade-in duration-300">
                <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                  <Monitor className="w-6 h-6 text-teal-500" /> Interface Preferences
                </h2>

                <div className="space-y-8">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4">Color Theme</label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <button 
                        onClick={() => setTheme('light')}
                        className={`flex items-center gap-3 p-4 rounded-2xl border-2 font-bold justify-center relative transition-colors ${theme === 'light' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400' : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-600 dark:text-slate-300'}`}
                      >
                        <Sun className="w-5 h-5" /> Light
                        {theme === 'light' && (
                          <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-blue-500 flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" />
                          </div>
                        )}
                      </button>
                      <button 
                        onClick={() => setTheme('dark')}
                        className={`flex items-center gap-3 p-4 rounded-2xl border-2 font-bold justify-center relative transition-colors ${theme === 'dark' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400' : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-600 dark:text-slate-300'}`}
                      >
                        <Moon className="w-5 h-5" /> Dark
                        {theme === 'dark' && (
                          <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-blue-500 flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" />
                          </div>
                        )}
                      </button>
                      <button 
                        onClick={() => setTheme('system')}
                        className={`flex items-center gap-3 p-4 rounded-2xl border-2 font-bold justify-center relative transition-colors ${theme === 'system' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400' : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-600 dark:text-slate-300'}`}
                      >
                        <MonitorSmartphone className="w-5 h-5" /> System
                        {theme === 'system' && (
                          <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-blue-500 flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" />
                          </div>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-4">Regional & Financial</label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="relative">
                        <Globe className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
                        <select className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 pl-12 pr-4 text-slate-800 font-bold outline-none focus:ring-2 focus:ring-blue-500/20 appearance-none">
                          <option>English (United States)</option>
                          <option>Hebrew (Israel)</option>
                        </select>
                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" pointerEvents="none" />
                      </div>

                      <div className="relative">
                        <Banknote className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
                        <select
                          value={currency}
                          onChange={(e) => setCurrency(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 pl-12 pr-4 text-slate-800 font-bold outline-none focus:ring-2 focus:ring-blue-500/20 appearance-none"
                        >
                          <option value="USD">USD ($)</option>
                          <option value="ILS">ILS (₪)</option>
                        </select>
                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" pointerEvents="none" />
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-2 pt-6 border-t border-slate-100">
                    <div className="flex items-center justify-between p-4 rounded-2xl border-2 border-orange-200 bg-orange-50 transition-colors">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-orange-100 text-orange-600">
                          <Sparkles className="w-6 h-6" />
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-800">Enable Demo Mode</h4>
                          <p className="text-sm text-slate-500">Market Shift Simulation: Spikes demand by 25% and triggers volatility alerts.</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={isDemoMode}
                          onChange={(e) => setIsDemoMode(e.target.checked)}
                        />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-500"></div>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SECURITY TAB */}
            {activeTab === 'security' && (
              <div className="bg-white rounded-[32px] p-8 shadow-sm border border-slate-200 animate-in fade-in duration-300">
                <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                  <Shield className="w-6 h-6 text-red-500" /> Security & Access
                </h2>

                <div className="mb-10 pb-10 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-800">Account Password</h3>
                      <p className="text-sm text-slate-500 mt-1">Last changed 3 months ago.</p>
                    </div>
                    <button className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 px-5 py-2.5 rounded-xl font-bold text-sm transition-colors flex items-center gap-2 shadow-sm">
                      <Key className="w-4 h-4" /> Change Password
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="font-bold text-slate-800 mb-4">Active Sessions</h3>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 bg-slate-50">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-white rounded-xl shadow-sm border border-slate-100 flex items-center justify-center text-blue-500">
                          <Monitor className="w-6 h-6" />
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-800 flex items-center gap-2">Windows PC (DEV-WIN-992) <span className="bg-green-100 text-green-700 text-[10px] font-black px-2 py-0.5 rounded uppercase">Current</span></h4>
                          <p className="text-xs text-slate-500 mt-0.5">HQ Branch • IP: 192.168.1.105</p>
                        </div>
                      </div>
                      <button className="p-2 text-slate-400 hover:text-red-500 transition-colors" title="Revoke Access">
                        <LogOut className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-100 hover:border-slate-200 transition-all">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-center text-slate-500">
                          <SmartphoneNfc className="w-6 h-6" />
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-800">iPhone 14 Pro</h4>
                          <p className="text-xs text-slate-500 mt-0.5">Remote Access • Last active 2 hours ago</p>
                        </div>
                      </div>
                      <button className="p-2 text-slate-400 hover:text-red-500 transition-colors" title="Revoke Access">
                        <LogOut className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </div>

              </div>
            )}

          </div>
        </div>

      </div>

      {/* Floating Save Button */}
      <div className="absolute bottom-8 right-8 z-50">
        <button
          onClick={handleSave}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-8 py-4 rounded-[20px] shadow-lg shadow-blue-600/30 transition-all flex items-center gap-2 hover:-translate-y-1"
        >
          <CheckCircle2 className="w-5 h-5" /> Save Changes
        </button>
      </div>

      {/* Toast UX Notification */}
      {showToast && (
        <div className="fixed bottom-28 right-8 bg-slate-900 text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5 duration-300 z-50">
          <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center shrink-0">
            <Check className="w-4 h-4 text-white" />
          </div>
          <div>
            <h4 className="font-bold text-sm">Settings Saved</h4>
            <span className="text-xs text-slate-400">Your preferences have been successfully updated.</span>
          </div>
        </div>
      )}
    </div>
  );
}