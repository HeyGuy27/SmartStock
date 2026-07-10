import React, { useRef } from 'react';
import { Package, TrendingUp, DollarSign, ShieldAlert, Plus } from 'lucide-react';
import Header from '../components/Header';
import useAtlasChat from '../hooks/useAtlasChat';
import AtlasMessageList from '../components/atlas/AtlasMessageList';
import AtlasInputBar from '../components/atlas/AtlasInputBar';

// Broad shortcut categories regrouping the 6 existing preset actions (see useAtlasChat's
// processQuery) into 4 buckets that make sense for inventory management, in place of the generic
// "Create/Brainstorm/Blueprint/Describe" cards from the Figma reference. Each example is the exact
// wording processQuery already matches against, so clicking one behaves identically to the old
// preset buttons once sent.
const CARDS = [
  {
    key: 'forecast',
    label: 'Forecast',
    icon: TrendingUp,
    examples: ['Show category stock distribution', "What's the sales trend?"],
  },
  {
    key: 'restock',
    label: 'Restock',
    icon: Package,
    examples: ['Calculate restock levels', 'How much should I reorder?'],
  },
  {
    key: 'promotions',
    label: 'Promotions',
    icon: DollarSign,
    examples: ['Suggest a clearance promotion', 'Which items need a discount?'],
  },
  {
    key: 'audit',
    label: 'Audit',
    icon: ShieldAlert,
    examples: ["What's my warehouse health score?", 'Audit my inventory data'],
  },
];

const ShortcutCard = ({ card, highlighted, onPick }) => {
  const Icon = card.icon;
  return (
    <div
      className={`text-left p-6 rounded-2xl border transition-colors ${
        highlighted
          ? 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800'
          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
      }`}
    >
      <button
        onClick={() => onPick(card.examples[0])}
        className="w-full flex items-center gap-3 mb-4 hover:opacity-80 transition-opacity cursor-pointer"
      >
        <Icon className={`w-7 h-7 ${highlighted ? 'text-orange-600 dark:text-orange-400' : 'text-blue-600 dark:text-blue-400'}`} />
        <span className="font-semibold text-lg text-slate-800 dark:text-white">{card.label}</span>
      </button>
      <div className="flex flex-col gap-2">
        {card.examples.map((example) => (
          <button
            key={example}
            onClick={() => onPick(example)}
            className="text-left text-sm text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 bg-slate-50 dark:bg-slate-900/50 hover:bg-blue-50 dark:hover:bg-blue-900/20 px-4 py-3 rounded-xl transition-colors"
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  );
};

const AtlasPage = ({ inventoryData, activityLogs, appState, handleAction, deadStockDays = 90 }) => {
  const inputRef = useRef(null);
  const atlas = useAtlasChat({ inventoryData, activityLogs, appState, handleAction, deadStockDays });
  const {
    messages, inputValue, setInputValue, isThinking, textSizeIndex, setTextSizeIndex, textSizeClass,
    TEXT_SIZES, messagesEndRef, hasDeadStock, deadStockCount, handleSend, handleOptionClick,
    handleConfirmAction, handleCancelAction, handleKeyDown, renderText, resetConversation,
  } = atlas;

  const hasUserEngaged = messages.some((m) => m.sender === 'user');

  const pickExample = (text) => {
    setInputValue(text);
    inputRef.current?.focus();
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#F3F4F6] dark:bg-slate-900 transition-colors duration-300">
      <Header />
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between px-6 py-3 max-w-[1075px] mx-auto">
          <h2 className="font-semibold text-slate-800 dark:text-white">Atlas</h2>
          <div className="flex items-center gap-1">
            {hasUserEngaged && (
              <button
                onClick={resetConversation}
                className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors mr-1"
              >
                <Plus className="w-3.5 h-3.5" /> New chat
              </button>
            )}
            <button
              onClick={() => setTextSizeIndex((i) => Math.max(0, i - 1))}
              disabled={textSizeIndex === 0}
              title="Decrease text size"
              className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 text-xs font-bold w-7 h-7 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              A-
            </button>
            <button
              onClick={() => setTextSizeIndex((i) => Math.min(TEXT_SIZES.length - 1, i + 1))}
              disabled={textSizeIndex === TEXT_SIZES.length - 1}
              title="Increase text size"
              className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 text-sm font-bold w-7 h-7 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              A+
            </button>
          </div>
        </div>
      </div>
      <div className="flex-1 overflow-auto font-sans">
        {!hasUserEngaged ? (
          <div className="flex flex-col items-center justify-start min-h-full px-6 pt-12 pb-12">
            {/* SmartStock brand mark — same composition as Sidebar.jsx's logo, sized up */}
            <div className="bg-orange-500 p-5 rounded-3xl mb-8">
              <Package className="text-white w-14 h-14" />
            </div>
            <h1 className="text-5xl font-bold text-slate-800 dark:text-white mb-3 text-center">Your Atlas for inventory</h1>
            <p className="text-lg text-slate-500 dark:text-slate-400 mb-10 text-center max-w-xl">
              Ask about stock, restocking, promotions, or audits — Atlas has full context on your warehouse.
            </p>

            {hasDeadStock && (
              <button
                onClick={() => pickExample(`Show me the ${deadStockCount} dead stock items and suggest a clearance promo`)}
                className="mb-8 flex items-center gap-2 text-sm bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 px-4 py-2 rounded-full hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-colors"
              >
                <ShieldAlert className="w-4 h-4" /> {deadStockCount} items sitting too long — audit now
              </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 w-full max-w-[940px] mb-10">
              {CARDS.map((card) => (
                <ShortcutCard
                  key={card.key}
                  card={card}
                  highlighted={card.key === 'audit' && hasDeadStock}
                  onPick={pickExample}
                />
              ))}
            </div>

            <div className="w-full max-w-[940px]">
              <AtlasInputBar
                inputRef={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                onSend={handleSend}
                disabled={isThinking}
                textSizeClass={textSizeClass}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            <div className="flex-1 overflow-y-auto p-6">
              <div className="max-w-[1075px] mx-auto space-y-4">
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
            </div>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="max-w-[1075px] mx-auto">
                <AtlasInputBar
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onSend={handleSend}
                  disabled={isThinking}
                  textSizeClass={textSizeClass}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AtlasPage;
