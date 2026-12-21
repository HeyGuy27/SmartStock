import { useState, useRef, useEffect } from 'react';
import { useTranslation, Trans } from 'react-i18next';
import { ShieldAlert, Zap } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer, Cell } from 'recharts';
import { InlineMath, BlockMath } from 'react-katex';
import 'katex/dist/katex.min.css';
import { formatMoney } from '../utils/formatMoney';
import { queryAssistant, confirmAssistantAction } from '../api';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

// Shared bar-chart builder — used by both the old keyword-matcher's Visual Insights branch and
// the real LLM path (see buildChartForToolResult below), so a chart looks identical no matter
// which path produced the underlying data.
function buildBarChart(title, chartData) {
  if (!chartData || chartData.length === 0) return null;
  return (
    <div className="w-full">
      <div className="font-medium text-sm mb-2 text-slate-700 dark:text-slate-200">{title}</div>
      <div className="h-48 w-full bg-slate-50 dark:bg-slate-800 rounded p-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
            <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#8884d8" />
            <YAxis tick={{ fontSize: 10 }} stroke="#8884d8" />
            <RechartsTooltip
              contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '4px', color: '#f8fafc', fontSize: '12px' }}
              labelStyle={{ color: '#f8fafc' }}
              itemStyle={{ color: '#f8fafc' }}
            />
            <Bar dataKey="value" radius={[4, 4, 0, 0]}>
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// Given one { tool, data } read-only result, returns a chart element if that tool's data is
// chart-able, or null otherwise. Only get_category_distribution and get_demand_forecast are
// chart-able today — every other tool keeps its plain-text reply. `t` is threaded in from the
// hook (this is a module-level function, not a component, so it has no hook access of its own) —
// the chart titles are developer-authored labels, not LLM output, so they're translated like any
// other static string.
function buildChartForToolResult(tool, data, t) {
  if (!data || data.error) return null;

  if (tool === 'get_category_distribution' && data.categories) {
    const chartData = data.categories.map((c) => ({ name: c.category, value: c.totalStock }));
    return buildBarChart(t('charts.categoryDistribution'), chartData);
  }

  if (tool === 'get_demand_forecast') {
    if (data.multiple && data.products) {
      const chartData = data.products.map((p) => ({ name: p.name, value: p.predictedNext7 }));
      return buildBarChart(t('charts.demandMultiple', { term: data.term }), chartData);
    }
    if (data.predictedNext7 != null) {
      const chartData = [
        { name: 'Last 7 days', value: data.actualLast7 },
        { name: 'Next 7 days (predicted)', value: data.predictedNext7 },
      ];
      return buildBarChart(t('charts.demandSingle', { name: data.name }), chartData);
    }
  }

  return null;
}

// get_top_selling_products has no single chart-able shape (it's 4 separate rankings), so instead
// of a chart it renders each product name as a clickable chip that opens the same
// ProductInsightModal every other clickable product list in the app already uses (Dashboard's Top
// Selling/On the Rise widgets etc.) — added after live testing found users would naturally ask a
// free-text follow-up like "show me the graph for the least selling item," which the model can't
// reliably resolve back to the specific product it just named (a genuine multi-turn reference-
// resolution limit, not a tool-selection bug — see Atlas_Instructions.md). Turning the follow-up
// into a click sidesteps that limit entirely instead of trying to prompt-engineer around it.
function buildTopSellingChips(tool, data, onProductClick) {
  if (tool !== 'get_top_selling_products' || !data || data.error) return null;
  const sections = [
    ['Top Selling', data.topSelling],
    ['Least Selling', data.leastSelling],
    ['Most Profitable', data.mostProfitable],
    ['Least Profitable', data.leastProfitable],
  ];
  return (
    <div className="space-y-2.5">
      {sections.map(([label, items]) => (items && items.length > 0) && (
        <div key={label}>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{label}</div>
          <div className="flex flex-wrap gap-1.5">
            {items.map((p) => (
              <button
                key={`${label}-${p.sku}`}
                onClick={() => onProductClick(p.sku)}
                className="text-xs bg-slate-100 hover:bg-blue-50 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded-full transition-colors border border-slate-200 dark:border-slate-600"
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// All of Atlas's conversation state/logic, shared verbatim by the floating widget
// (components/AtlasChat.jsx) and the full-page tab (pages/AtlasPage.jsx) — each calls this hook
// independently, so they have separate conversations (not a shared live transcript) but identical
// behavior, with zero duplicated logic.
export default function useAtlasChat({ inventoryData, activityLogs, appState, handleAction, deadStockDays = 90 }) {
  const { t, i18n } = useTranslation('atlas');
  const deadStockCount = inventoryData.filter(item => item.daysUnsold > deadStockDays).length;
  const hasDeadStock = deadStockCount > 0;
  // Activity-log audits and marketing/promo suggestions belong to pages that are fully
  // worker-hidden in Sidebar.jsx (Activity Logs, Promotions) — gate the legacy client-side
  // processQuery path the same way the real backend gates the LLM tool-calling path
  // (assistant.js's ADMIN_ONLY_READ_TOOLS), since quick-option chip clicks call processQuery
  // directly and never touch that backend check at all.
  const isAdmin = appState?.role === 'admin';
  const ADMIN_ONLY_QUERIES = new Set(['Audit Logs', 'Smart Marketing', 'Create Clearance Promo']);
  const filterOptionsByRole = (options) => (isAdmin ? options : options.filter((o) => !ADMIN_ONLY_QUERIES.has(o.query)));

  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const TEXT_SIZES = ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl'];
  const [textSizeIndex, setTextSizeIndex] = useState(1); // default matches the previous fixed text-sm
  const textSizeClass = TEXT_SIZES[textSizeIndex];
  const messagesEndRef = useRef(null);
  // Which product's ProductInsightModal is open, if any — set by clicking a chip built by
  // buildTopSellingChips above. Owned here (not by the calling page) so both Atlas surfaces get
  // this for free with no extra wiring beyond rendering the modal with these two values.
  const [insightSku, setInsightSku] = useState(null);
  const closeInsight = () => setInsightSku(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (messages.length === 0 && inventoryData.length > 0) {
      if (hasDeadStock) {
        setMessages([
          {
            id: 1,
            sender: 'atlas',
            text: t('greeting.withDeadStock', { count: deadStockCount }),
            options: filterOptionsByRole([
              { labelKey: 'options.createClearancePromo', query: 'Create Clearance Promo' },
              { labelKey: 'options.checkHealthScore', query: 'Check Health Score' },
              { labelKey: 'options.auditData', query: 'Audit Data' },
              { labelKey: 'options.auditLogs', query: 'Audit Logs' },
            ])
          }
        ]);
      } else {
        setMessages([
          {
            id: 1,
            sender: 'atlas',
            text: t('greeting.default'),
            options: filterOptionsByRole([
              { labelKey: 'options.checkHealthScore', query: 'Check Health Score' },
              { labelKey: 'options.auditData', query: 'Audit Data' },
              { labelKey: 'options.auditLogs', query: 'Audit Logs' },
              { labelKey: 'options.smartMarketing', query: 'Smart Marketing' },
              { labelKey: 'options.calculateRestock', query: 'Calculate Restock' },
              { labelKey: 'options.categoryDistribution', query: 'Category Distribution' },
            ])
          }
        ]);
      }
    }
  }, [inventoryData, hasDeadStock, deadStockCount, messages.length]);

  // Unlike the old floating-only version, this always scrolls on new messages — a full-page
  // surface has no "isOpen" concept, it's either mounted (visible) or not.
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // textOverride: for jsx-type messages (e.g. a reply with a chart attached), the rendered
  // `content` isn't a plain string, but we still want the underlying reply text recorded on the
  // message so conversation history (built below in handleSend) doesn't lose it — otherwise the
  // model sees its own prior chart-bearing replies as if they never happened, and re-answers
  // already-answered questions on every later turn (confirmed via testing).
  const addMessage = (sender, content, type = 'text', options = null, toolCall = null, textOverride = null) => {
    setMessages(prev => [...prev, {
      id: Date.now() + Math.random(),
      sender,
      text: textOverride ?? (typeof content === 'string' ? content : ''),
      content: typeof content !== 'string' ? content : null,
      type,
      options,
      toolCall
    }]);
  };

  const resetConversation = () => setMessages([]);

  // Free-typed text goes through the local LLM assistant for real language understanding — if
  // it's unreachable/slow/errors, we fall straight back to the old keyword-matching processQuery
  // so the chat never just hangs or goes silent. Preset option buttons (handleOptionClick) keep
  // using processQuery directly — deterministic and instant, no dependency on Ollama being up.
  const handleSend = async () => {
    if (!inputValue.trim() || isThinking) return;
    const text = inputValue;
    // Any message carrying real text — not gated on type === 'text', since chart-bearing replies
    // are type 'jsx' but still record their underlying reply text (see addMessage's textOverride).
    // Confirmation cards and old fallback-matcher jsx messages with no text override stay excluded
    // since their `text` field is empty. Capped to the last 10 turns so the prompt doesn't grow
    // without bound.
    const history = messages
      .filter(m => m.text)
      .slice(-10)
      .map(m => ({ role: m.sender === 'user' ? 'user' : 'assistant', content: m.text }));
    addMessage('user', text);
    setInputValue('');
    setIsThinking(true);
    try {
      const res = await queryAssistant(text, history, i18n.language);
      if (res.fallback) {
        processQuery(text.toLowerCase());
      } else if (res.pendingConfirmation) {
        addMessage('atlas', res.reply, 'confirmation', null, res.pendingConfirmation.toolCall);
      } else {
        if (res.action) handleAction(res.action);
        // Real-LLM tool results already carry the raw structured data (see backend/routes/
        // assistant.js's /query) — chart-able tools (category distribution, demand forecast) get
        // the same Recharts visual the old keyword-matcher already builds, instead of plain text.
        const charts = [];
        if (Array.isArray(res.data)) {
          res.data.forEach((r, i) => {
            const chart = buildChartForToolResult(r.tool, r.data, t);
            if (chart) charts.push(<div key={i}>{chart}</div>);
            const chips = buildTopSellingChips(r.tool, r.data, setInsightSku);
            if (chips) charts.push(<div key={`chips-${i}`}>{chips}</div>);
          });
        } else if (res.tool) {
          const chart = buildChartForToolResult(res.tool, res.data, t);
          if (chart) charts.push(<div key="0">{chart}</div>);
          const chips = buildTopSellingChips(res.tool, res.data, setInsightSku);
          if (chips) charts.push(<div key="chips-0">{chips}</div>);
        }
        const replyText = res.reply || t('fallbackReply');
        if (charts.length > 0) {
          addMessage('atlas', (
            <div className="space-y-3">
              <div className="whitespace-pre-wrap leading-relaxed">{renderText(replyText)}</div>
              {charts}
            </div>
          ), 'jsx', null, null, replyText);
        } else {
          addMessage('atlas', replyText);
        }
      }
    } catch {
      processQuery(text.toLowerCase());
    } finally {
      setIsThinking(false);
    }
  };

  const handleOptionClick = (option, displayText) => {
    addMessage('user', displayText || option);
    processQuery(option.toLowerCase());
  };

  const handleConfirmAction = async (msgId, toolCall) => {
    setMessages(prev => prev.map(m => (m.id === msgId ? { ...m, toolCall: null } : m)));
    setIsThinking(true);
    try {
      const res = await confirmAssistantAction(toolCall);
      addMessage('atlas', res.success ? t('confirm.done') : t('confirm.failed', { error: res.error }));
    } catch (err) {
      addMessage('atlas', t('confirm.error', { message: err.message }));
    } finally {
      setIsThinking(false);
    }
  };

  const handleCancelAction = (msgId) => {
    setMessages(prev => prev.map(m => (m.id === msgId ? { ...m, toolCall: null } : m)));
    addMessage('atlas', t('confirm.cancelled'));
  };

  const processQuery = (query) => {
    // Determine if the user has explicitly requested NOT to navigate
    const isNavigationBlocked = query.includes("don't move") || query.includes("stay here") || query.includes("stay") || query.includes("just tell me");

    // Track if any analytical action fired, so we don't accidentally navigate or fallback if we already answered
    let analysisFired = false;

    const isLogQuery = query.includes('log') || query.includes('history');
    const isWarehouseQuery = query.includes('warehouse') || query.includes('stock') || query.includes('inventory');
    const isGenericAudit = query.includes('look okay') || query.includes('look ok') || query.includes('status') || query.includes('any issues') || query.includes('summarize');

    // 1. Health Score / Status Summary check (PRIORITY over navigation)
    // Only fire if explicitly asking for health/score, OR if it's a generic audit applied to warehouse/inventory, OR if it's a generic audit with NO mention of logs.
    if (query.includes('health') || query.includes('score') || query.includes('how is the warehouse') ||
      (isGenericAudit && isWarehouseQuery) ||
      (isGenericAudit && !isLogQuery)) {
      analysisFired = true;
      const totalItems = inventoryData.length;
      if (totalItems === 0) {
        addMessage('atlas', t('analysis.health.empty'));
      } else {
        const outOfStock = inventoryData.filter(item => item.stock === 0).length;
        const deadStock = inventoryData.filter(item => item.daysUnsold > 20).length;

        const outOfStockPenalty = (outOfStock / totalItems) * 50;
        const deadStockPenalty = (deadStock / totalItems) * 50;

        const healthScore = Math.max(0, Math.round(100 - outOfStockPenalty - deadStockPenalty));

        let analysis = `${t('analysis.health.title', { score: healthScore })}\n\n`;
        analysis += `• ${t('analysis.health.totalItems', { count: totalItems })}\n`;
        analysis += `• ${t('analysis.health.outOfStock', { count: outOfStock })}\n`;
        analysis += `• ${t('analysis.health.deadStock', { count: deadStock })}\n\n`;

        if (healthScore >= 80) analysis += t('analysis.health.excellent');
        else if (healthScore >= 50) analysis += t('analysis.health.needsAttention');
        else analysis += t('analysis.health.critical');

        addMessage('atlas', analysis);
      }
    }

    // 2. Data Quality Audit
    else if (query.includes('audit data') || query.includes('data quality')) {
      analysisFired = true;
      const anomalies = [];
      const names = new Set();

      inventoryData.forEach(item => {
        // Missing price
        if (!item.price || item.price === '$0.00' || item.price === 0) {
          anomalies.push(t('analysis.audit.missingPrice', { id: item.id, name: item.name }));
        }
        // Duplicate names
        if (names.has(item.name)) {
          anomalies.push(t('analysis.audit.duplicateName', { name: item.name }));
        }
        names.add(item.name);
        // Stock vs Threshold logic (e.g. stock is negative)
        if (item.stock < 0) {
          anomalies.push(t('analysis.audit.negativeStock', { id: item.id, name: item.name, stock: item.stock }));
        }
      });

      if (anomalies.length === 0) {
        addMessage('atlas', t('analysis.audit.clean'));
      } else {
        const anomalyText = anomalies.map(a => `• ${a}`).join('\n');
        addMessage('atlas', t('analysis.audit.foundIssues', { count: anomalies.length, list: anomalyText }));
      }
    }

    // 3. Logic Audit / Anomaly Detection (PRIORITY over navigation when asking a question)
    else if ((isGenericAudit && isLogQuery) || query.includes('audit log') || query.includes('anomalies') || query.includes('unusual') || (isLogQuery && query.includes('?'))) {
      analysisFired = true;

      if (!isAdmin) {
        addMessage('atlas', t('adminOnly'));
      }
      // If user is just asking if the logs "look okay" or "status?" -> check if >3 deletions in the last hour
      else if (isGenericAudit && isLogQuery) {
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        const recentDeletions = activityLogs.filter(log => {
          const logDate = new Date(log.timestamp.replace(' ', 'T'));
          const changeVal = parseInt(log.change.replace('+', ''));
          return logDate >= oneHourAgo && !isNaN(changeVal) && changeVal < 0;
        });

        if (recentDeletions.length > 3) {
          addMessage('atlas', t('analysis.logAudit.warning', { count: recentDeletions.length }));
        } else {
          addMessage('atlas', t('analysis.logAudit.ok'));
        }
      } else {
        // Default Logic Audit: Look for large negative changes / anomalies across the whole log
        const anomalies = activityLogs.filter(log => {
          const changeVal = parseInt(log.change.replace('+', ''));
          // detect sudden spikes or large deletions, e.g. more than 50 items removed at once
          return !isNaN(changeVal) && changeVal <= -50;
        });

        if (anomalies.length === 0) {
          addMessage('atlas', t('analysis.logAudit.clean'));
        } else {
          const alertContent = (
            <div className="space-y-2 text-sm">
              <div className="font-semibold text-red-600 dark:text-red-400 flex items-center mb-2">
                <ShieldAlert className="w-4 h-4 me-1" />
                {t('analysis.logAudit.spikesDetected')}
              </div>
              {anomalies.map(log => (
                <div key={log.id} className="p-2 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800 rounded">
                  <span className="font-medium">{log.timestamp}</span>: {t('analysis.logAudit.spikeLine', { user: log.user, item: log.item, change: log.change })}
                </div>
              ))}
            </div>
          );
          addMessage('atlas', alertContent, 'jsx');
        }
      }
    }

    // 4. User Identification / Specific log questions (PRIORITY)
    else if (query.includes('who') || query.includes('when last')) {
      analysisFired = true;
      if (!isAdmin) {
        addMessage('atlas', t('adminOnly'));
      } else if (activityLogs.length === 0) {
        addMessage('atlas', t('noLogsAvailable'));
      } else {
        // Assumes logs are pre-sorted by newest, grab the first one
        const latestLog = activityLogs[0];
        const time = new Date(latestLog.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const content = (
          <p className="text-sm">
            <Trans
              t={t}
              i18nKey="analysis.lastAction"
              values={{ user: latestLog.user, action: latestLog.action, item: latestLog.item, time }}
              components={{ user: <strong />, action: <strong /> }}
            />
          </p>
        );
        addMessage('atlas', content, 'jsx');
      }
    }

    // 5. Smart Marketing
    else if (query.includes('marketing') || query.includes('coupon') || (query.includes('promo') && query.includes('?'))) {
      analysisFired = true;
      const deadStockItems = inventoryData.filter(item => item.daysUnsold > 20);

      if (!isAdmin) {
        addMessage('atlas', t('adminOnly'));
      } else if (deadStockItems.length === 0) {
        addMessage('atlas', t('analysis.marketing.noneNeeded'));
      } else {
        const suggestions = deadStockItems.map(item => {
          // Optimal discount heuristics
          let discount = 10;
          if (item.daysUnsold > 90) discount = 40;
          else if (item.daysUnsold > 60) discount = 25;
          else if (item.daysUnsold > 30) discount = 15;

          // increase discount slightly if revenue potential is high to incentivize buying
          if (item.revenuePotential > 1000) discount += 5;

          return {
            id: item.id,
            name: item.name,
            daysUnsold: item.daysUnsold,
            revenuePotential: item.revenuePotential,
            suggestedDiscount: discount
          };
        });

        const content = (
          <div className="space-y-3">
            <div className="font-medium text-blue-700 dark:text-blue-300 flex items-center border-b pb-2 dark:border-slate-700">
              <Zap className="w-4 h-4 me-1" />
              {t('analysis.marketing.targetsTitle')}
            </div>
            {suggestions.map((item, idx) => (
              <div key={idx} className="flex flex-col gap-1 text-sm p-2 bg-slate-50 dark:bg-slate-800 rounded">
                <div className="font-semibold">{item.name} ({item.id})</div>
                <div className="text-slate-500 dark:text-slate-400">{t('analysis.marketing.unsoldLine', { days: item.daysUnsold, potential: formatMoney(item.revenuePotential, appState.currency, appState.exchangeRateUsdToIls) })}</div>
                <div className="text-emerald-600 dark:text-emerald-400 font-medium">{t('analysis.marketing.suggestedDiscount', { percent: item.suggestedDiscount })}</div>
              </div>
            ))}
          </div>
        );
        addMessage('atlas', content, 'jsx');
      }
    }

    // 6. Calculate Restock (Math Formula)
    else if (query.includes('restock') || query.includes('formula') || query.includes('calculate restock') || query.includes('how much to order') || query.includes('order amount')) {
      analysisFired = true;
      // Check if user is asking for a specific item/category
      let matchedItem = null;
      // Search for item by name or category
      for (const item of inventoryData) {
        if (query.includes(item.name.toLowerCase()) || query.includes(item.category.toLowerCase())) {
          matchedItem = item;
          break;
        }
      }

      if (matchedItem) {
        const threshold = matchedItem.threshold;
        const recommendedStockRaw = threshold + 5 + Math.ceil(0.1 * threshold);
        const recommendedStock = Math.max(0, Math.floor(recommendedStockRaw));
        const neededUnits = Math.max(0, recommendedStock - matchedItem.stock);

        const content = (
          <div className="space-y-3">
            <p className="text-sm">
              <Trans t={t} i18nKey="analysis.restock.currentStock" values={{ name: matchedItem.name, stock: matchedItem.stock }} components={{ bold: <strong /> }} />
            </p>
            <div className="p-3 bg-white dark:bg-slate-800 rounded-lg shadow-inner overflow-x-auto my-2">
              <BlockMath math={`S_{new} = ${threshold} + 5 + \\lceil 0.1 \\cdot ${threshold} \\rceil = ${recommendedStock}`} />
            </div>
            <p className="text-sm">
              <Trans t={t} i18nKey="analysis.restock.orderUnits" values={{ units: neededUnits, level: recommendedStock }} components={{ bold: <strong /> }} />
            </p>
          </div>
        );
        addMessage('atlas', content, 'jsx');
      } else {
        // Generic Restock response (if no specific item mentioned)
        const imminentStockouts = inventoryData.filter(item => item.stock <= item.threshold);

        const content = (
          <div className="space-y-3">
            <p className="text-sm">
              {t('analysis.restock.genericIntro')}
            </p>
            <div className="p-3 bg-white dark:bg-slate-800 rounded-lg shadow-inner overflow-x-auto my-2">
              <BlockMath math="S_{new} = T + 5 + \lceil 0.1 \cdot T \rceil" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <Trans t={t} i18nKey="analysis.restock.formulaLegend" components={{ mathS: <InlineMath math="S_{new}" />, mathT: <InlineMath math="T" /> }} />
            </p>

            {imminentStockouts.length > 0 && (
              <div className="mt-4 p-3 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-md">
                <div className="font-medium text-orange-700 dark:text-orange-400 text-sm mb-2 flex items-center">
                  <ShieldAlert className="w-4 h-4 me-2" />
                  {t('analysis.restock.imminentTitle')}
                </div>
                <ul className="text-xs space-y-1">
                  {imminentStockouts.map(item => (
                    <li key={item.id}>• {t('analysis.restock.imminentLine', { name: item.name, stock: item.stock, threshold: item.threshold })}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
        addMessage('atlas', content, 'jsx');
      }
    }

    // 7. Visual Insights
    else if (query.includes('trend') || query.includes('distribution') || query.includes('category')) {
      analysisFired = true;
      // Calculate category distribution
      const categoryCounts = inventoryData.reduce((acc, item) => {
        acc[item.category] = (acc[item.category] || 0) + item.stock;
        return acc;
      }, {});

      const chartData = Object.keys(categoryCounts).map(cat => ({
        name: cat,
        value: categoryCounts[cat]
      }));

      if (chartData.length === 0) {
        addMessage('atlas', t('noChartData'));
      } else {
        addMessage('atlas', buildBarChart(t('charts.categoryDistribution'), chartData), 'jsx');
      }
    }

    // 7.5. Dead Stock Analysis
    const isDeadStockQuery = query.includes('dead stock') || (query.includes('unsold') && (query.includes('long') || query.includes('days')));

    if (isDeadStockQuery) {
      analysisFired = true;
      const deadStock = inventoryData.filter(item => (parseInt(item.daysUnsold) || 0) > 90);

      if (deadStock.length === 0) {
        addMessage('atlas', t('analysis.deadStock.none'));
      } else {
        const topThree = deadStock.slice(0, 3).map(i => i.name).join(', ');
        addMessage('atlas',
          t('analysis.deadStock.found', { count: deadStock.length, items: topThree }),
          'text',
          filterOptionsByRole([
            { labelKey: 'options.smartMarketing', query: 'Smart Marketing' },
            { labelKey: 'options.auditData', query: 'Audit Data' },
          ])
        );
      }
    }

    // 8. Navigation intent separated from analysis
    if (!analysisFired) {
      if (isNavigationBlocked) {
        // Evaluate as a specific text search or fallback, bypassing navigation
        fallbackHandler(query);
      } else {
        // Standard Navigation paths
        if (query.includes('inventory') || query.includes('products') || query.includes('stock')) {
          handleAction({ type: 'NAVIGATE', payload: 'products' });
          addMessage('atlas', t('navigation.inventory'));
        }
        else if (query.includes('sales') || query.includes('report') || query.includes('revenue')) {
          handleAction({ type: 'NAVIGATE', payload: 'reports' });
          addMessage('atlas', t('navigation.sales'));
        }
        else if (query.includes('dashboard') || query.includes('home')) {
          handleAction({ type: 'NAVIGATE', payload: 'dashboard' });
          addMessage('atlas', t('navigation.dashboard'));
        }
        else if ((query.includes('log') || query.includes('history')) && !query.includes('?')) {
          handleAction({ type: 'NAVIGATE', payload: 'logs' });
          addMessage('atlas', t('navigation.logs'));
        }
        else if (query.includes('promo') || query.includes('marketing') || query.includes('discount') || query.includes('clearance')) {
          handleAction({ type: 'NAVIGATE', payload: 'promotions' });
          addMessage('atlas', t('navigation.promotions'));
        }
        else if (query.includes('categor') || query.includes('tag')) {
          handleAction({ type: 'NAVIGATE', payload: 'categories' });
          addMessage('atlas', t('navigation.categories'));
        }
        else if (query.includes('admin') || query.includes('user') || query.includes('employee')) {
          handleAction({ type: 'NAVIGATE', payload: 'admin' });
          addMessage('atlas', t('navigation.admin'));
        }
        else if (query.includes('setting') || query.includes('config') || query.includes('preference')) {
          handleAction({ type: 'NAVIGATE', payload: 'settings' });
          addMessage('atlas', t('navigation.settings'));
        }
        else {
          fallbackHandler(query);
        }
      }
    }

  };
  const fallbackHandler = (query) => {
    // Check if user mentioned a specific product name before falling back
    let matchedItem = null;
    for (const item of inventoryData) {
      if (query.includes(item.name.toLowerCase())) {
        matchedItem = item;
        break;
      }
    }

    if (matchedItem) {
      const threshold = matchedItem.threshold;
      const recommendedStockRaw = threshold + 5 + Math.ceil(0.1 * threshold);
      const recommendedStock = Math.max(0, Math.floor(recommendedStockRaw));
      const neededUnits = Math.max(0, recommendedStock - matchedItem.stock);

      const content = (
        <div className="space-y-3">
          <p className="text-sm">
            <Trans t={t} i18nKey="analysis.restock.currentStock" values={{ name: matchedItem.name, stock: matchedItem.stock }} components={{ bold: <strong /> }} />
          </p>
          <div className="p-3 bg-white dark:bg-slate-800 rounded-lg shadow-inner overflow-x-auto my-2">
            <BlockMath math={`S_{new} = ${threshold} + 5 + \\lceil 0.1 \\cdot ${threshold} \\rceil = ${recommendedStock}`} />
          </div>
          <p className="text-sm">
            <Trans t={t} i18nKey="analysis.restock.orderUnits" values={{ units: neededUnits, level: recommendedStock }} components={{ bold: <strong /> }} />
          </p>
        </div>
      );
      addMessage('atlas', content, 'jsx');
      return;
    }

    // Fallback
    addMessage('atlas', t('fallback'), 'text', [
      { labelKey: 'options.auditData', query: 'Audit Data' },
      { labelKey: 'options.calculateRestock', query: 'Calculate Restock' },
      { labelKey: 'options.categoryDistribution', query: 'Category Distribution' },
    ]);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Utility to parse basic markdown-like bold syntax (**text**) for simple text messages
  const renderText = (text) => {
    if (!text) return null;
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-semibold text-slate-800 dark:text-slate-100">{part.slice(2, -2)}</strong>;
      }
      return <span key={i}>{part}</span>;
    });
  };

  return {
    messages,
    inputValue,
    setInputValue,
    isThinking,
    textSizeIndex,
    setTextSizeIndex,
    textSizeClass,
    TEXT_SIZES,
    messagesEndRef,
    hasDeadStock,
    deadStockCount,
    handleSend,
    handleOptionClick,
    handleConfirmAction,
    handleCancelAction,
    handleKeyDown,
    renderText,
    resetConversation,
    insightSku,
    closeInsight,
  };
}
