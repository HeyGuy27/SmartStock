import React, { useRef, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Package, TrendingUp, DollarSign, ShieldAlert, Plus, ArrowLeft, Info } from 'lucide-react';
import Header from '../components/Header';
import AtlasMessageList from '../components/atlas/AtlasMessageList';
import AtlasInputBar from '../components/atlas/AtlasInputBar';
import RecentAtlasActions from '../components/atlas/RecentAtlasActions';
import ProductInsightModal from '../components/ProductInsightModal';
import { getAssistantStatus } from '../api';

// Broad shortcut categories regrouping the 6 existing preset actions (see useAtlasChat's
// processQuery) into 4 buckets that make sense for inventory management, in place of the generic
// "Create/Brainstorm/Blueprint/Describe" cards from the Figma reference. Each example carries both
// a labelKey (translated, for display) and a query (the exact English wording processQuery already
// matches against) — clicking a card must always send the English query, regardless of UI
// language, or the keyword-matching fallback silently breaks in Hebrew mode.
const CARDS = [
  {
    key: 'forecast',
    labelKey: 'cards.forecast.label',
    icon: TrendingUp,
    examples: [
      { labelKey: 'cards.forecast.examples.categoryDistribution', query: 'Show category stock distribution' },
      { labelKey: 'cards.forecast.examples.salesTrend', query: "What's the sales trend?" },
    ],
  },
  {
    key: 'restock',
    labelKey: 'cards.restock.label',
    icon: Package,
    examples: [
      { labelKey: 'cards.restock.examples.calculateLevels', query: 'Calculate restock levels' },
      { labelKey: 'cards.restock.examples.howMuchReorder', query: 'How much should I reorder?' },
    ],
  },
  {
    key: 'promotions',
    labelKey: 'cards.promotions.label',
    icon: DollarSign,
    examples: [
      { labelKey: 'cards.promotions.examples.suggestClearance', query: 'Suggest a clearance promotion' },
      { labelKey: 'cards.promotions.examples.whichNeedDiscount', query: 'Which items need a discount?' },
    ],
  },
  {
    key: 'audit',
    labelKey: 'cards.audit.label',
    icon: ShieldAlert,
    examples: [
      { labelKey: 'cards.audit.examples.healthScore', query: "What's my warehouse health score?" },
      { labelKey: 'cards.audit.examples.auditData', query: 'Audit my inventory data' },
    ],
  },
];

const ShortcutCard = ({ card, highlighted, onPick }) => {
  const { t } = useTranslation('atlas');
  const Icon = card.icon;
  return (
    <div
      className={`text-start p-6 rounded-2xl border transition-colors ${
        highlighted
          ? 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800'
          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
      }`}
    >
      <button
        onClick={() => onPick(t(card.examples[0].labelKey))}
        className="w-full flex items-center gap-3 mb-4 hover:opacity-80 transition-opacity cursor-pointer"
      >
        <Icon className={`w-7 h-7 ${highlighted ? 'text-orange-600 dark:text-orange-400' : 'text-blue-600 dark:text-blue-400'}`} />
        <span className="font-semibold text-lg text-slate-800 dark:text-white">{t(card.labelKey)}</span>
      </button>
      <div className="flex flex-col gap-2">
        {card.examples.map((example) => (
          <button
            key={example.query}
            onClick={() => onPick(t(example.labelKey))}
            className="text-start text-sm text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 bg-slate-50 dark:bg-slate-900/50 hover:bg-blue-50 dark:hover:bg-blue-900/20 px-4 py-3 rounded-xl transition-colors"
          >
            {t(example.labelKey)}
          </button>
        ))}
      </div>
    </div>
  );
};

// `atlas` is useAtlasChat()'s return value, owned by App.jsx (not called here) so the conversation
// survives this page unmounting when you navigate away and back — see the comment in App.jsx next
// to where the hook is called for why.
const AtlasPage = ({ atlas }) => {
  const { t } = useTranslation('atlas');
  const inputRef = useRef(null);
  const {
    messages, inputValue, setInputValue, isThinking, textSizeIndex, setTextSizeIndex, textSizeClass,
    TEXT_SIZES, messagesEndRef, hasDeadStock, deadStockCount, handleSend, handleOptionClick,
    handleConfirmAction, handleCancelAction, handleKeyDown, renderText, resetConversation,
    insightSku, closeInsight,
  } = atlas;

  const hasUserEngaged = messages.some((m) => m.sender === 'user');
  // Lets you peek at the hero/shortcut-cards screen without losing the current conversation —
  // distinct from "New chat", which actually clears it. Keyed off messages.length (not a wrapped
  // send handler) so it clears on every path a message can be sent from the hero — button click,
  // Enter key, etc. — without having to intercept each one individually.
  const [forceHero, setForceHero] = useState(false);
  // Public demo runs without the local LLM (no Ollama on Render). Say so plainly at the top of
  // the page instead of letting visitors judge Atlas by its keyword fallback.
  const [llmAvailable, setLlmAvailable] = useState(true);
  useEffect(() => {
    getAssistantStatus()
      .then((status) => setLlmAvailable(status.llmAvailable !== false))
      .catch(() => {});
  }, []);
  useEffect(() => { setForceHero(false); }, [messages.length]);
  const showHero = !hasUserEngaged || forceHero;

  const pickExample = (text) => {
    setInputValue(text);
    inputRef.current?.focus();
  };

  return (
    <div className="flex-1 flex flex-col h-dvh overflow-hidden bg-[#ECEEF5] dark:bg-slate-900 transition-colors duration-300">
      <Header />
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between px-6 py-3 max-w-[1075px] mx-auto">
          <h2 className="font-semibold text-slate-800 dark:text-white">{t('page.title')}</h2>
          <div className="flex items-center gap-1">
            {hasUserEngaged && !forceHero && (
              <button
                onClick={() => setForceHero(true)}
                className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:-scale-x-100" /> {t('page.back')}
              </button>
            )}
            {hasUserEngaged && (
              <button
                onClick={resetConversation}
                className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors me-1"
              >
                <Plus className="w-3.5 h-3.5" /> {t('page.newChat')}
              </button>
            )}
            <button
              onClick={() => setTextSizeIndex((i) => Math.max(0, i - 1))}
              disabled={textSizeIndex === 0}
              title={t('widget.decreaseTextSize')}
              className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 text-xs font-bold w-7 h-7 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              A-
            </button>
            <button
              onClick={() => setTextSizeIndex((i) => Math.min(TEXT_SIZES.length - 1, i + 1))}
              disabled={textSizeIndex === TEXT_SIZES.length - 1}
              title={t('widget.increaseTextSize')}
              className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 text-sm font-bold w-7 h-7 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              A+
            </button>
          </div>
        </div>
      </div>
      {!llmAvailable && (
        <div className="border-b border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20">
          <div className="flex items-start gap-3 px-6 py-3 max-w-[1075px] mx-auto">
            <Info className="w-5 h-5 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="text-sm">
              <p className="font-semibold text-amber-800 dark:text-amber-200">{t('demoNote.title')}</p>
              <p className="text-amber-700 dark:text-amber-300">{t('demoNote.body')}</p>
            </div>
          </div>
        </div>
      )}
      <div className="flex-1 overflow-auto font-sans">
        {showHero ? (
          <div className="flex flex-col items-center justify-start min-h-full px-6 pt-12 pb-12">
            {/* SmartStock brand mark — same composition as Sidebar.jsx's logo, sized up */}
            <div className="bg-orange-500 p-5 rounded-3xl mb-8">
              <Package className="text-white w-14 h-14" />
            </div>
            <h1 className="text-5xl font-bold text-slate-800 dark:text-white mb-3 text-center">{t('page.heroTitle')}</h1>
            <p className="text-lg text-slate-500 dark:text-slate-400 mb-10 text-center max-w-xl">
              {t('page.heroSubtitle')}
            </p>

            {hasDeadStock && (
              <button
                onClick={() => pickExample(`Show me the ${deadStockCount} dead stock items and suggest a clearance promo`)}
                className="mb-8 flex items-center gap-2 text-sm bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 px-4 py-2 rounded-full hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-colors"
              >
                <ShieldAlert className="w-4 h-4" /> {t('page.deadStockBanner', { count: deadStockCount })}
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
            <RecentAtlasActions />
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
      <ProductInsightModal sku={insightSku} onClose={closeInsight} />
    </div>
  );
};

export default AtlasPage;
