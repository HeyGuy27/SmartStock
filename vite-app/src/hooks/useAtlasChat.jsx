import { useState, useRef, useEffect } from 'react';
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
// chart-able today — every other tool keeps its plain-text reply.
function buildChartForToolResult(tool, data) {
  if (!data || data.error) return null;

  if (tool === 'get_category_distribution' && data.categories) {
    const chartData = data.categories.map((c) => ({ name: c.category, value: c.totalStock }));
    return buildBarChart('Current Stock by Category', chartData);
  }

  if (tool === 'get_demand_forecast') {
    if (data.multiple && data.products) {
      const chartData = data.products.map((p) => ({ name: p.name, value: p.predictedNext7 }));
      return buildBarChart(`Predicted units next week — "${data.term}"`, chartData);
    }
    if (data.predictedNext7 != null) {
      const chartData = [
        { name: 'Last 7 days', value: data.actualLast7 },
        { name: 'Next 7 days (predicted)', value: data.predictedNext7 },
      ];
      return buildBarChart(`${data.name} — actual vs. predicted`, chartData);
    }
  }

  return null;
}

// All of Atlas's conversation state/logic, shared verbatim by the floating widget
// (components/AtlasChat.jsx) and the full-page tab (pages/AtlasPage.jsx) — each calls this hook
// independently, so they have separate conversations (not a shared live transcript) but identical
// behavior, with zero duplicated logic.
export default function useAtlasChat({ inventoryData, activityLogs, appState, handleAction, deadStockDays = 90 }) {
  const deadStockCount = inventoryData.filter(item => item.daysUnsold > deadStockDays).length;
  const hasDeadStock = deadStockCount > 0;

  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const TEXT_SIZES = ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl'];
  const [textSizeIndex, setTextSizeIndex] = useState(1); // default matches the previous fixed text-sm
  const textSizeClass = TEXT_SIZES[textSizeIndex];
  const messagesEndRef = useRef(null);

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
            text: `Hi Guy, I noticed ${deadStockCount} items are sitting in storage for too long. Would you like to generate a 20% discount promotion to clear space?`,
            options: ['Create Clearance Promo', 'Check Health Score', 'Audit Data', 'Audit Logs']
          }
        ]);
      } else {
        setMessages([
          {
            id: 1,
            sender: 'atlas',
            text: "Hi there! I'm Atlas, your SmartStock Command Center. How can I assist you today?",
            options: ['Check Health Score', 'Audit Data', 'Audit Logs', 'Smart Marketing', 'Calculate Restock', 'Category Distribution']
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
      const res = await queryAssistant(text, history);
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
            const chart = buildChartForToolResult(r.tool, r.data);
            if (chart) charts.push(<div key={i}>{chart}</div>);
          });
        } else if (res.tool) {
          const chart = buildChartForToolResult(res.tool, res.data);
          if (chart) charts.push(<div key="0">{chart}</div>);
        }
        const replyText = res.reply || "I'm not sure how to help with that.";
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

  const handleOptionClick = (option) => {
    addMessage('user', option);
    processQuery(option.toLowerCase());
  };

  const handleConfirmAction = async (msgId, toolCall) => {
    setMessages(prev => prev.map(m => (m.id === msgId ? { ...m, toolCall: null } : m)));
    setIsThinking(true);
    try {
      const res = await confirmAssistantAction(toolCall);
      addMessage('atlas', res.success ? 'Done.' : `Couldn't do that: ${res.error}`);
    } catch (err) {
      addMessage('atlas', `Something went wrong: ${err.message}`);
    } finally {
      setIsThinking(false);
    }
  };

  const handleCancelAction = (msgId) => {
    setMessages(prev => prev.map(m => (m.id === msgId ? { ...m, toolCall: null } : m)));
    addMessage('atlas', "Okay, I won't do that.");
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
        addMessage('atlas', "Your inventory is currently empty. Add items to calculate a health score.");
      } else {
        const outOfStock = inventoryData.filter(item => item.stock === 0).length;
        const deadStock = inventoryData.filter(item => item.daysUnsold > 20).length;

        const outOfStockPenalty = (outOfStock / totalItems) * 50;
        const deadStockPenalty = (deadStock / totalItems) * 50;

        const healthScore = Math.max(0, Math.round(100 - outOfStockPenalty - deadStockPenalty));

        let analysis = `**Warehouse Health Score: ${healthScore}/100**\n\n`;
        analysis += `• Total Items: ${totalItems}\n`;
        analysis += `• Out of Stock: ${outOfStock} items\n`;
        analysis += `• Dead Stock (Unsold > 20 days): ${deadStock} items\n\n`;

        if (healthScore >= 80) analysis += "Status: **Excellent**. Keep up the good work!";
        else if (healthScore >= 50) analysis += "Status: **Needs Attention**. Consider promotions for dead stock.";
        else analysis += "Status: **Critical**. Immediate action required on stockouts and dead inventory.";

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
          anomalies.push(`Item ID ${item.id} (${item.name}) is missing a valid price.`);
        }
        // Duplicate names
        if (names.has(item.name)) {
          anomalies.push(`Duplicate item name detected: "${item.name}".`);
        }
        names.add(item.name);
        // Stock vs Threshold logic (e.g. stock is negative)
        if (item.stock < 0) {
          anomalies.push(`Item ID ${item.id} (${item.name}) has negative stock (${item.stock}).`);
        }
      });

      if (anomalies.length === 0) {
        addMessage('atlas', 'Data Audit Complete. No anomalies found. Your inventory data looks clean!');
      } else {
        const anomalyText = anomalies.map(a => `• ${a}`).join('\n');
        addMessage('atlas', `**Data Audit Found ${anomalies.length} Issues:**\n\n${anomalyText}`);
      }
    }

    // 3. Logic Audit / Anomaly Detection (PRIORITY over navigation when asking a question)
    else if ((isGenericAudit && isLogQuery) || query.includes('audit log') || query.includes('anomalies') || query.includes('unusual') || (isLogQuery && query.includes('?'))) {
      analysisFired = true;

      // If user is just asking if the logs "look okay" or "status?" -> check if >3 deletions in the last hour
      if (isGenericAudit && isLogQuery) {
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        const recentDeletions = activityLogs.filter(log => {
          const logDate = new Date(log.timestamp.replace(' ', 'T'));
          const changeVal = parseInt(log.change.replace('+', ''));
          return logDate >= oneHourAgo && !isNaN(changeVal) && changeVal < 0;
        });

        if (recentDeletions.length > 3) {
          addMessage('atlas', `**Warning:** I found ${recentDeletions.length} deletions/downward adjustments in the last hour. You should review the Activity Logs.`);
        } else {
          addMessage('atlas', "The logs look okay. There haven't been more than 3 deletions or downward adjustments in the last hour.");
        }
      } else {
        // Default Logic Audit: Look for large negative changes / anomalies across the whole log
        const anomalies = activityLogs.filter(log => {
          const changeVal = parseInt(log.change.replace('+', ''));
          // detect sudden spikes or large deletions, e.g. more than 50 items removed at once
          return !isNaN(changeVal) && changeVal <= -50;
        });

        if (anomalies.length === 0) {
          addMessage('atlas', 'Log Audit Complete. No suspicious spikes or large deletions detected recently.');
        } else {
          const alertContent = (
            <div className="space-y-2 text-sm">
              <div className="font-semibold text-red-600 dark:text-red-400 flex items-center mb-2">
                <ShieldAlert className="w-4 h-4 mr-1" />
                Spikes Detected
              </div>
              {anomalies.map(log => (
                <div key={log.id} className="p-2 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800 rounded">
                  <span className="font-medium">{log.timestamp}</span>: {log.user} modified {log.item} by {log.change}.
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
      if (activityLogs.length === 0) {
        addMessage('atlas', "No activity logs available.");
      } else {
        // Assumes logs are pre-sorted by newest, grab the first one
        const latestLog = activityLogs[0];
        const time = new Date(latestLog.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const content = (
          <p className="text-sm">
            The last action was performed by <strong>{latestLog.user}</strong>. They executed a <strong>{latestLog.action}</strong> on {latestLog.item} at {time}.
          </p>
        );
        addMessage('atlas', content, 'jsx');
      }
    }

    // 5. Smart Marketing
    else if (query.includes('marketing') || query.includes('coupon') || (query.includes('promo') && query.includes('?'))) {
      analysisFired = true;
      const deadStockItems = inventoryData.filter(item => item.daysUnsold > 20);

      if (deadStockItems.length === 0) {
        addMessage('atlas', "Good news! You have no dead stock (items unsold for >20 days) that require promotions right now.");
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
              <Zap className="w-4 h-4 mr-1" />
              Smart Promotion Targets
            </div>
            {suggestions.map((item, idx) => (
              <div key={idx} className="flex flex-col gap-1 text-sm p-2 bg-slate-50 dark:bg-slate-800 rounded">
                <div className="font-semibold">{item.name} ({item.id})</div>
                <div className="text-slate-500 dark:text-slate-400">Unsold: {item.daysUnsold} days | Potential: {formatMoney(item.revenuePotential, appState.currency, appState.exchangeRateUsdToIls)}</div>
                <div className="text-emerald-600 dark:text-emerald-400 font-medium">Suggested Discount: {item.suggestedDiscount}%</div>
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
              For <strong>{matchedItem.name}</strong>, you currently have {matchedItem.stock} in stock.
            </p>
            <div className="p-3 bg-white dark:bg-slate-800 rounded-lg shadow-inner overflow-x-auto my-2">
              <BlockMath math={`S_{new} = ${threshold} + 5 + \\lceil 0.1 \\cdot ${threshold} \\rceil = ${recommendedStock}`} />
            </div>
            <p className="text-sm">
              You should order <strong>{neededUnits} units</strong> to reach the optimal safety level of {recommendedStock}.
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
              I calculate restock levels using a dynamic algorithm designed to buffer against demand spikes. The formula is:
            </p>
            <div className="p-3 bg-white dark:bg-slate-800 rounded-lg shadow-inner overflow-x-auto my-2">
              <BlockMath math="S_{new} = T + 5 + \lceil 0.1 \cdot T \rceil" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Where <InlineMath math="S_{new}" /> is the recommended stock and <InlineMath math="T" /> is the threshold.
            </p>

            {imminentStockouts.length > 0 && (
              <div className="mt-4 p-3 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-md">
                <div className="font-medium text-orange-700 dark:text-orange-400 text-sm mb-2 flex items-center">
                  <ShieldAlert className="w-4 h-4 mr-2" />
                  Imminent Stockouts Detected
                </div>
                <ul className="text-xs space-y-1">
                  {imminentStockouts.map(item => (
                    <li key={item.id}>• {item.name}: Stock is {item.stock} (Threshold: {item.threshold})</li>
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
        addMessage('atlas', "No inventory data available to chart.");
      } else {
        addMessage('atlas', buildBarChart('Current Stock by Category', chartData), 'jsx');
      }
    }

    // 7.5. Dead Stock Analysis
    const isDeadStockQuery = query.includes('dead stock') || (query.includes('unsold') && (query.includes('long') || query.includes('days')));

    if (isDeadStockQuery) {
      analysisFired = true;
      const deadStock = inventoryData.filter(item => (parseInt(item.daysUnsold) || 0) > 90);

      if (deadStock.length === 0) {
        addMessage('atlas', "I've analyzed the inventory: You currently have **no dead stock**. Everything has moved within the last 90 days.");
      } else {
        const topThree = deadStock.slice(0, 3).map(i => i.name).join(', ');
        addMessage('atlas',
          `I found **${deadStock.length} items** that haven't sold in over 90 days, including: ${topThree}. This is tying up your capital. Should we create a clearance promotion?`,
          'text',
          ['Smart Marketing', 'Audit Data']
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
          addMessage('atlas', 'Navigating to the Inventory page.');
        }
        else if (query.includes('sales') || query.includes('report') || query.includes('revenue')) {
          handleAction({ type: 'NAVIGATE', payload: 'reports' });
          addMessage('atlas', 'Navigating to Sales Reports.');
        }
        else if (query.includes('dashboard') || query.includes('home')) {
          handleAction({ type: 'NAVIGATE', payload: 'dashboard' });
          addMessage('atlas', 'Navigating to Dashboard.');
        }
        else if ((query.includes('log') || query.includes('history')) && !query.includes('?')) {
          handleAction({ type: 'NAVIGATE', payload: 'logs' });
          addMessage('atlas', 'Navigating to Activity Logs.');
        }
        else if (query.includes('promo') || query.includes('marketing') || query.includes('discount') || query.includes('clearance')) {
          handleAction({ type: 'NAVIGATE', payload: 'promotions' });
          addMessage('atlas', 'Navigating to Promotions.');
        }
        else if (query.includes('categor') || query.includes('tag')) {
          handleAction({ type: 'NAVIGATE', payload: 'categories' });
          addMessage('atlas', 'Navigating to Categories.');
        }
        else if (query.includes('admin') || query.includes('user') || query.includes('employee')) {
          handleAction({ type: 'NAVIGATE', payload: 'admin' });
          addMessage('atlas', 'Navigating to Admin Panel.');
        }
        else if (query.includes('setting') || query.includes('config') || query.includes('preference')) {
          handleAction({ type: 'NAVIGATE', payload: 'settings' });
          addMessage('atlas', 'Navigating to Settings.');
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
            For <strong>{matchedItem.name}</strong>, you currently have {matchedItem.stock} in stock.
          </p>
          <div className="p-3 bg-white dark:bg-slate-800 rounded-lg shadow-inner overflow-x-auto my-2">
            <BlockMath math={`S_{new} = ${threshold} + 5 + \\lceil 0.1 \\cdot ${threshold} \\rceil = ${recommendedStock}`} />
          </div>
          <p className="text-sm">
            You should order <strong>{neededUnits} units</strong> to reach the optimal safety level of {recommendedStock}.
          </p>
        </div>
      );
      addMessage('atlas', content, 'jsx');
      return;
    }

    // Fallback
    addMessage('atlas', "I'm sorry, I didn't quite catch that. Try asking for 'Category Distribution', 'Audit Logs', or 'Calculate Restock'.", 'text', ['Audit Data', 'Calculate Restock', 'Category Distribution']);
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
  };
}
