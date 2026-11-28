import React, { useMemo, useState } from 'react';
import { AlertTriangle, Bot, Loader2, Send, User, Volume2 } from 'lucide-react';
import {
  AppLanguage,
  AssistantMessage,
  BudgetConfig,
  Category,
  CurrencyCode,
  Expense,
  FamilyMember,
  Income,
} from '../types/expense';
import { askFinancialAssistantAI } from '../services/aiClient';
import { buildFinancialSnapshotForAI } from '../utils/calculations';

interface AIAssistantViewProps {
  expenses: Expense[];
  incomes: Income[];
  categories: Category[];
  budgets: BudgetConfig;
  familyMembers: FamilyMember[];
  currency: CurrencyCode;
  language: AppLanguage;
}

const SUGGESTED_QUESTIONS = [
  'How much did I spend this month?',
  'Which category has the highest expenditure?',
  'Compare October and November expenses.',
  'How much did I spend on petrol this year?',
  'What is my average daily spending?',
  'How much money did I save this month?',
  'Which expenses can I reduce?',
];

export const AIAssistantView: React.FC<AIAssistantViewProps> = ({
  expenses,
  incomes,
  categories,
  budgets,
  familyMembers,
  currency,
  language,
}) => {
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello! I am HISABBOOK AI. Ask me anything about your expenses, income, budgets, month-over-month comparisons, or savings opportunities — every figure comes directly from your real saved transactions.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const financialSnapshot = useMemo(
    () =>
      buildFinancialSnapshotForAI(
        expenses,
        incomes,
        categories,
        budgets,
        familyMembers,
        currency
      ),
    [expenses, incomes, categories, budgets, familyMembers, currency]
  );

  const handleAsk = async (questionOverride?: string) => {
    const q = (questionOverride ?? input).trim();
    if (!q || loading) return;

    const userMsg: AssistantMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: q,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setErrorMsg(null);

    try {
      const answer = await askFinancialAssistantAI({
        question: q,
        financialSnapshot,
        history: nextHistory,
        language,
        currency,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          text: answer || 'No response returned.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI Financial Assistant.');
    } finally {
      setLoading(false);
    }
  };

  const speakMessage = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN';
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          AI Financial Assistant
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Analyzes your live ledger ({expenses.length} expenses · {incomes.length} income entries)
          with zero invented data.
        </p>
      </div>

      {/* Suggested Questions */}
      <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void handleAsk(q)}
            className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-teal-600 dark:hover:border-teal-500 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="p-5 space-y-4 max-h-[460px] overflow-y-auto">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            <span
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                msg.role === 'user'
                  ? 'bg-slate-900 dark:bg-slate-700 text-white'
                  : 'bg-teal-700 dark:bg-teal-600 text-white'
              }`}
            >
              {msg.role === 'user' ? <User size={15} /> : <Bot size={15} />}
            </span>
            <div
              className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                msg.role === 'user'
                  ? 'bg-slate-900 dark:bg-slate-800 text-white'
                  : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
              }`}
            >
              <p>{msg.text}</p>
              {msg.role === 'assistant' && (
                <button
                  type="button"
                  onClick={() => speakMessage(msg.text)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  <Volume2 size={12} />
                  Listen
                </button>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 size={15} className="animate-spin text-teal-700 dark:text-teal-400" />
            <span>Analyzing your financial records...</span>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk();
        }}
        className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your spending, budgets, comparisons, or savings..."
          className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Send size={14} />
          Ask
        </button>
      </form>
    </div>
  );
};
