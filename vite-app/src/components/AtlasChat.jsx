import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Draggable from 'react-draggable';
import { X, Bot } from 'lucide-react';
import useAtlasChat from '../hooks/useAtlasChat';
import AtlasMessageList from './atlas/AtlasMessageList';
import AtlasInputBar from './atlas/AtlasInputBar';
import ProductInsightModal from './ProductInsightModal';

// react-draggable's `bounds="parent"` is computed for absolute/relative-positioned draggables —
// paired with `position: fixed` + `inset-0` (the mobile full-screen panel) it miscomputes the
// element's offsetParent bounds and introduces a stray transform, leaving a visible gap at one
// edge instead of a true edge-to-edge panel. Dragging a full-screen panel is meaningless anyway,
// so below `lg` the panel skips Draggable entirely rather than fighting that bug.
function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1024px)');
    const onChange = (e) => setIsDesktop(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

// Floating, draggable chat widget — mounted once globally (App.jsx) so it's available on every
// page. All conversation state/logic lives in useAtlasChat; this component is chrome only
// (collapsed launcher button vs. expanded panel, drag behavior, sizing, header controls).
const AtlasChat = ({ inventoryData, activityLogs, appState, handleAction, deadStockDays = 90 }) => {
  const { t, i18n } = useTranslation('atlas');
  const isRtl = i18n.language === 'he';
  const [isOpen, setIsOpen] = useState(false);
  const draggableIconRef = useRef(null);
  const draggableChatRef = useRef(null);
  // Admins reach Atlas on mobile via the full-page tab (Sidebar's "Atlas" nav item, admin-only) —
  // this widget stays desktop-only for them there to avoid redundant clutter. Workers have no such
  // page (Sidebar hides it for their role), so the floating widget is their *only* path to Atlas —
  // it must stay visible and usable on mobile for them specifically.
  const showOnMobile = appState?.role !== 'admin';
  const isDesktop = useIsDesktop();

  const atlas = useAtlasChat({ inventoryData, activityLogs, appState, handleAction, deadStockDays });
  const {
    messages, inputValue, setInputValue, isThinking, textSizeIndex, setTextSizeIndex, textSizeClass,
    TEXT_SIZES, messagesEndRef, hasDeadStock, handleSend, handleOptionClick, handleConfirmAction,
    handleCancelAction, handleKeyDown, renderText, insightSku, closeInsight,
  } = atlas;

  return (
    <>
      {!isOpen && (
        <Draggable key={i18n.language} nodeRef={draggableIconRef} bounds="parent" defaultPosition={{ x: isRtl ? 20 : -20, y: -20 }}>
          <div ref={draggableIconRef} className={`${showOnMobile ? '' : 'hidden lg:block'} fixed bottom-0 end-0 z-50 p-4 cursor-move pointer-events-none`}>
            <button
              onClick={() => setIsOpen(true)}
              className="pointer-events-auto bg-white dark:bg-slate-800 text-[#232633] dark:text-slate-100 ps-3 pe-4 py-2.5 rounded-full border border-[#e4e6f2] dark:border-slate-700 shadow-[0_8px_24px_rgba(45,50,100,0.14)] hover:bg-[#f8f9fd] dark:hover:bg-slate-700 transition-colors flex items-center gap-2 relative group cursor-pointer"
            >
              <span className="w-6 h-6 rounded-full grid place-items-center shrink-0" style={{ background: 'conic-gradient(from 210deg, #4f5bff, #b9bdf5, #4f5bff)' }}><Bot size={14} className="text-white" /></span><span className="text-sm font-semibold">Atlas</span>
              {hasDeadStock ? (
                <span className="absolute -top-1 -end-1 flex h-4 w-4">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#e5484d] opacity-60"></span>
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-[#e5484d] border border-white dark:border-slate-900"></span>
                </span>
              ) : (
                <span className="absolute -top-1 -end-1 flex h-4 w-4">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#b9bdf5] opacity-70"></span>
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-[#4f5bff]"></span>
                </span>
              )}

              {/* Tooltip */}
              <div className="absolute end-full me-4 top-1/2 -translate-y-1/2 bg-slate-800 text-white text-xs px-3 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none hidden md:block">
                {t('widget.openTooltip')}
                <div className="absolute top-1/2 -end-1 -translate-y-1/2 border-4 border-transparent border-s-slate-800"></div>
              </div>
            </button>
          </div>
        </Draggable>
      )}

      {isOpen && (() => {
        const panelBody = (
          <>
            {/* Header */}
            <div className={`chat-header ${isDesktop ? 'cursor-move' : ''} bg-[#232633] p-4 flex items-center justify-between text-white`}>
              <div className="flex items-center gap-3">
                <div className="bg-white/10 p-2 rounded-full">
                  <Bot size={20} className="text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm">{t('widget.title')}</h3>
                  <p className="text-xs text-blue-100 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-green-400"></span>
                    {t('widget.online')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setTextSizeIndex(i => Math.max(0, i - 1))}
                  disabled={textSizeIndex === 0}
                  title={t('widget.decreaseTextSize')}
                  className="text-blue-100 hover:text-white text-xs font-bold w-7 h-7 flex items-center justify-center hover:bg-white/10 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  A-
                </button>
                <button
                  onClick={() => setTextSizeIndex(i => Math.min(TEXT_SIZES.length - 1, i + 1))}
                  disabled={textSizeIndex === TEXT_SIZES.length - 1}
                  title={t('widget.increaseTextSize')}
                  className="text-blue-100 hover:text-white text-sm font-bold w-7 h-7 flex items-center justify-center hover:bg-white/10 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  A+
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="text-blue-100 hover:text-white p-1 hover:bg-white/10 rounded-md transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50 dark:bg-slate-900/50">
              <AtlasMessageList
                messages={messages}
                isThinking={isThinking}
                textSizeClass={textSizeClass}
                renderText={renderText}
                messagesEndRef={messagesEndRef}
                onOptionClick={handleOptionClick}
                onConfirm={handleConfirmAction}
                onCancel={handleCancelAction}
              />
            </div>

            {/* Input Area */}
            <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700">
              <AtlasInputBar
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                onSend={handleSend}
                disabled={isThinking}
                textSizeClass={textSizeClass}
                showFooter
              />
            </div>
          </>
        );

        if (!isDesktop) {
          // No Draggable below `lg` — see useIsDesktop's comment above for why.
          return (
            <div className={`${showOnMobile ? 'flex' : 'hidden'} fixed inset-0 z-50 w-full h-full bg-white dark:bg-slate-900 rounded-none shadow-2xl flex-col border-0 overflow-hidden font-sans`}>
              {panelBody}
            </div>
          );
        }

        return (
          <Draggable key={i18n.language} nodeRef={draggableChatRef} bounds="parent" defaultPosition={{ x: 0, y: -20 }} handle=".chat-header">
            {/* w-[780px]/h-[820px] are the desktop default; max-w/max-h clamp them on smaller
                screens/resolutions instead of overflowing off-screen (the old version had no width
                clamp at all — a fixed 780px was over half the screen on a laptop-sized window).
                `resize` adds a native browser drag-handle in the bottom-right corner so it can also
                be resized by hand; min-w/min-h stop it from being shrunk down to something unusable. */}
            <div ref={draggableChatRef} className="fixed bottom-4 end-4 z-50 w-[780px] max-w-[92vw] h-[820px] max-h-[85vh] min-w-[360px] min-h-[420px] resize bg-white dark:bg-slate-900 rounded-2xl shadow-2xl flex flex-col border border-slate-200 dark:border-slate-700 overflow-hidden font-sans">
              {panelBody}
            </div>
          </Draggable>
        );
      })()}
      <ProductInsightModal sku={insightSku} onClose={closeInsight} />
    </>
  );
};

export default AtlasChat;
