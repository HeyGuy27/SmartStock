import React, { useCallback, useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getAssistantAudit, undoAssistantAction } from '../../api';

// Recent Atlas-initiated actions with Undo (admin-only API; renders nothing for workers
// or when Atlas hasn't changed anything yet).
const RecentAtlasActions = () => {
  const { t } = useTranslation('atlas');
  const [actions, setActions] = useState([]);
  const [error, setError] = useState(null);
  const [undoingId, setUndoingId] = useState(null);

  const load = useCallback(() => {
    getAssistantAudit(10)
      .then((res) => setActions(res.actions || []))
      .catch(() => setActions([])); // worker (403) or offline — hide silently
  }, []);

  useEffect(load, [load]);

  const handleUndo = async (id) => {
    setUndoingId(id);
    setError(null);
    try {
      await undoAssistantAction(id);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setUndoingId(null);
    }
  };

  if (!actions.length) return null;

  return (
    <div className="w-full max-w-[940px] mt-10 text-start bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-3">
        <History className="w-4 h-4 text-slate-500 dark:text-slate-400" />
        <h3 className="font-semibold text-sm text-slate-800 dark:text-white">{t('recentActions.title')}</h3>
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400 mb-2">{error}</p>}
      <ul className="flex flex-col divide-y divide-slate-100 dark:divide-slate-700">
        {actions.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="text-sm text-slate-700 dark:text-slate-200 truncate">
                {a.summary || a.action}
                {a.status === 'undone' && <span className="text-slate-400"> ({t('recentActions.undone')})</span>}
              </p>
              <p className="text-xs text-slate-400">{a.createdAt}{a.userName ? ` · ${a.userName}` : ''}</p>
            </div>
            {a.undoable && (
              <button
                onClick={() => handleUndo(a.id)}
                disabled={undoingId === a.id}
                className="flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 rtl:-scale-x-100" /> {t('recentActions.undo')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default RecentAtlasActions;
