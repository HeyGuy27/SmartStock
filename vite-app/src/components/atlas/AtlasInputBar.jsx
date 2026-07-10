import React from 'react';
import { useTranslation } from 'react-i18next';
import { Send } from 'lucide-react';

// Textarea + send button, shared by the floating widget's pinned bar, the full-page hero
// (pre-engagement), and the full-page transcript view (post-engagement, pinned bar).
const AtlasInputBar = ({ value, onChange, onKeyDown, onSend, disabled, textSizeClass, placeholder, showFooter = false, inputRef = null }) => {
  const { t } = useTranslation('atlas');
  return (
    <div>
      <div className="flex items-end gap-2 bg-slate-100 dark:bg-slate-800 rounded-xl p-1.5 border border-slate-200 dark:border-slate-700 focus-within:ring-2 focus-within:ring-blue-500/50 focus-within:border-blue-500 transition-all">
        <textarea
          ref={inputRef}
          value={value}
          onChange={onChange}
          onKeyDown={onKeyDown}
          placeholder={placeholder || t('inputPlaceholder')}
          disabled={disabled}
          className={`flex-1 bg-transparent border-none ${textSizeClass} text-slate-700 dark:text-slate-200 resize-none max-h-24 min-h-[40px] px-3 py-2.5 focus:outline-none disabled:opacity-50`}
          rows={1}
        />
        <button
          onClick={onSend}
          disabled={!value.trim() || disabled}
          className="p-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed text-white rounded-lg transition-colors flex-shrink-0"
        >
          <Send size={16} />
        </button>
      </div>
      {showFooter && (
        <div className="mt-2 text-center text-[10px] text-slate-400">
          {t('poweredBy')}
        </div>
      )}
    </div>
  );
};

export default AtlasInputBar;
