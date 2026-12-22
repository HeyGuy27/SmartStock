import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, UserPlus, ShieldCheck, Wrench } from 'lucide-react';
import { createUser } from '../api';
import useModalDismiss from '../hooks/useModalDismiss';

export default function AddUserModal({ open, onClose, onCreated }) {
  const reset = () => {
    setName('');
    setEmail('');
    setPassword('');
    setRole('worker');
    setError('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };
  const onBackdropMouseDown = useModalDismiss(handleClose, open);
  const { t } = useTranslation('modals');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('worker');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;


  const handleSubmit = async () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setError(t('addUser.errorNameRequired'));
      return;
    }
    if (!trimmedEmail) {
      setError(t('addUser.errorEmailRequired'));
      return;
    }
    if (password.length < 8) {
      setError(t('addUser.errorPasswordLength'));
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await createUser({ name: trimmedName, email: trimmedEmail, password, role });
      reset();
      onCreated();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div onMouseDown={onBackdropMouseDown} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <UserPlus size={20} /> {t('addUser.title')}
          </h3>
          <button onClick={handleClose} className="p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer">
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300 text-sm rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('addUser.nameLabel')}</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('addUser.namePlaceholder')}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('addUser.emailLabel')}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('addUser.emailPlaceholder')}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('addUser.passwordLabel')}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('addUser.passwordPlaceholder')}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1e3a8a]/20"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block">{t('addUser.roleLabel')}</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRole('worker')}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 text-sm font-bold transition-colors cursor-pointer ${role === 'worker' ? 'border-[#1e3a8a] bg-blue-50 dark:bg-blue-900/30 text-[#1e3a8a] dark:text-blue-300' : 'border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-slate-300'}`}
              >
                <Wrench size={16} /> {t('addUser.roleWorker')}
              </button>
              <button
                type="button"
                onClick={() => setRole('admin')}
                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 text-sm font-bold transition-colors cursor-pointer ${role === 'admin' ? 'border-[#1e3a8a] bg-blue-50 dark:bg-blue-900/30 text-[#1e3a8a] dark:text-blue-300' : 'border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:border-slate-300'}`}
              >
                <ShieldCheck size={16} /> {t('addUser.roleAdmin')}
              </button>
            </div>
          </div>
        </div>

        <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex gap-3">
          <button
            onClick={handleClose}
            className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {t('addUser.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="flex-1 bg-[#1e3a8a] text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-blue-900 disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
          >
            {submitting ? t('addUser.creating') : t('addUser.create')}
          </button>
        </div>
      </div>
    </div>
  );
}
