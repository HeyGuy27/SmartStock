import React from 'react';
import { useTranslation } from 'react-i18next';
import { Bot } from 'lucide-react';

// Pure transcript renderer, shared by the floating widget (AtlasChat.jsx) and the full-page tab
// (pages/AtlasPage.jsx). No knowledge of floating vs. full-page — the parent wraps this in its own
// sized/scrollable container.
const AtlasMessageList = ({ messages, isThinking, textSizeClass, renderText, messagesEndRef, onOptionClick, onConfirm, onCancel }) => {
  const { t } = useTranslation('atlas');
  return (
    <>
      {messages.map((msg) => (
        <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>

          {msg.sender === 'atlas' && (
            <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center me-2 flex-shrink-0 mt-1">
              <Bot size={14} className="text-blue-600 dark:text-blue-400" />
            </div>
          )}

          <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${textSizeClass} flex flex-col gap-2 ${msg.sender === 'user'
            ? 'bg-blue-600 text-white rounded-tr-sm shadow-sm'
            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-700 shadow-sm rounded-tl-sm'
            }`}>
            {/* Render content depending on type */}
            {msg.type === 'jsx' ? msg.content : (
              <div className="whitespace-pre-wrap leading-relaxed">
                {renderText(msg.text)}
              </div>
            )}

            {/* Render quick options if any */}
            {msg.options && (
              <div className="flex flex-wrap gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-700 border-dashed">
                {msg.options.map((opt, i) => (
                  <button
                    key={i}
                    onClick={() => onOptionClick(opt.query, t(opt.labelKey))}
                    className="text-xs bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 px-2.5 py-1.5 rounded-full transition-colors border border-slate-200 dark:border-slate-600"
                  >
                    {t(opt.labelKey)}
                  </button>
                ))}
              </div>
            )}

            {/* A write tool call Atlas wants permission to actually execute */}
            {msg.type === 'confirmation' && msg.toolCall && (
              <div className="flex gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-700 border-dashed">
                <button
                  onClick={() => onConfirm(msg.id, msg.toolCall)}
                  className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-full font-semibold transition-colors"
                >
                  {t('confirmButton')}
                </button>
                <button
                  onClick={() => onCancel(msg.id)}
                  className="text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-full transition-colors border border-slate-200 dark:border-slate-600"
                >
                  {t('cancelButton')}
                </button>
              </div>
            )}

          </div>
        </div>
      ))}
      {isThinking && (
        <div className="flex justify-start">
          <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center me-2 flex-shrink-0 mt-1">
            <Bot size={14} className="text-blue-600 dark:text-blue-400" />
          </div>
          <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${textSizeClass} bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-100 dark:border-slate-700 shadow-sm rounded-tl-sm italic`}>
            {t('thinking')}
          </div>
        </div>
      )}
      <div ref={messagesEndRef} />
    </>
  );
};

export default AtlasMessageList;
