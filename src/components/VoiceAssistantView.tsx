import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  APP_LANGUAGES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
} from '../constants/categories';
import {
  AppLanguage,
  Category,
  CurrencyCode,
  Expense,
  FamilyMember,
  Income,
  IncomeCategory,
  PaymentMethod,
  ReportPeriodType,
  VoiceParseResult,
} from '../types/expense';
import { askFinancialAssistantAI, parseVoiceCommandAI } from '../services/aiClient';
import { buildFinancialSnapshotForAI } from '../utils/calculations';
import { formatCurrency, formatIndianDate, getTodayISO } from '../utils/formatters';

interface VoiceAssistantViewProps {
  expenses: Expense[];
  incomes: Income[];
  categories: Category[];
  familyMembers: FamilyMember[];
  currency: CurrencyCode;
  language: AppLanguage;
  budgets: import('../types/expense').BudgetConfig;
  onSaveExpense: (data: {
    title: string;
    amount: number;
    categoryId: string;
    date: string;
    paymentMethod: PaymentMethod;
    notes: string;
    familyMemberId?: string;
  }) => void;
  onSaveIncome: (data: {
    title: string;
    amount: number;
    category: IncomeCategory;
    date: string;
    paymentMethod: PaymentMethod;
    notes: string;
    familyMemberId?: string;
  }) => void;
  onExecuteReportAction: (action: {
    period?: ReportPeriodType;
    month?: number;
    year?: number;
    quarter?: number;
    categoryId?: string;
    exportFormat?: 'pdf' | 'excel' | 'csv' | 'png' | 'jpeg';
  }) => void;
  onExecuteSearch: (query: string) => void;
}

const SAMPLE_COMMANDS = [
  'Aaj grocery mein 850 rupaye kharch hue',
  'Kal petrol mein 500 rupaye diye',
  'November mein electricity bill 1200 rupaye tha',
  'Aaj ka total kharcha batao',
  'Is mahine grocery par kitna kharch hua?',
  'Pichhle quarter ka total expense dikhao',
  'Petrol expenses ka yearly report nikalo',
  'November ka report PDF mein download karo',
];

// Browser SpeechRecognition compatibility typing
interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start: () => void;
  stop: () => void;
}

export const VoiceAssistantView: React.FC<VoiceAssistantViewProps> = ({
  expenses,
  incomes,
  categories,
  familyMembers,
  currency,
  language,
  budgets,
  onSaveExpense,
  onSaveIncome,
  onExecuteReportAction,
  onExecuteSearch,
}) => {
  const [speechLang, setSpeechLang] = useState<string>(
    APP_LANGUAGES.find((l) => l.code === language)?.speechLocale ?? 'en-IN'
  );
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [transcript, setTranscript] = useState('');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<VoiceParseResult | null>(null);
  const [queryAnswer, setQueryAnswer] = useState<string | null>(null);

  // Editable confirmation state (never save without confirmation!)
  const [confirmType, setConfirmType] = useState<'expense' | 'income'>('expense');
  const [confirmTitle, setConfirmTitle] = useState('');
  const [confirmAmount, setConfirmAmount] = useState('');
  const [confirmDate, setConfirmDate] = useState(getTodayISO());
  const [confirmCategoryId, setConfirmCategoryId] = useState(categories[0]?.id ?? 'cat-grocery');
  const [confirmIncomeCat, setConfirmIncomeCat] = useState<IncomeCategory>('Salary');
  const [confirmPayment, setConfirmPayment] = useState<PaymentMethod>('UPI');
  const [confirmMemberId, setConfirmMemberId] = useState(familyMembers[0]?.id ?? 'fam-self');
  const [confirmNotes, setConfirmNotes] = useState('');

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const speakText = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = speechLang;
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // Speech synthesis optional
    }
  };

  const handleToggleMic = () => {
    if (!speechSupported) {
      setErrorMsg(
        'Live microphone speech recognition is unavailable in this browser. Type or tap a command below to test the AI Voice Engine.'
      );
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    setErrorMsg(null);
    const SpeechRecCtor =
      (
        window as unknown as {
          SpeechRecognition?: new () => BrowserSpeechRecognition;
          webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
        }
      ).webkitSpeechRecognition;

    if (!SpeechRecCtor) return;

    const rec = new SpeechRecCtor();
    rec.lang = speechLang;
    rec.continuous = false;
    rec.interimResults = true;

    let finalText = '';
    rec.onstart = () => setListening(true);
    rec.onend = () => {
      setListening(false);
      if (finalText.trim()) {
        void handleAnalyzeCommand(finalText.trim());
      }
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error && ev.error !== 'no-speech') {
        setErrorMsg(`Microphone error (${ev.error}). You can also type your command below.`);
      }
    };
    rec.onresult = (ev) => {
      let combined = '';
      for (let i = 0; i < ev.results.length; i++) {
        combined += ev.results[i][0]?.transcript ?? '';
      }
      finalText = combined;
      setTranscript(combined);
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg('Unable to start microphone. Please allow microphone access or type your command.');
    }
  };

  const handleAnalyzeCommand = async (inputOverride?: string) => {
    const command = (inputOverride ?? transcript).trim();
    if (!command) {
      setErrorMsg('Please speak or enter a command first.');
      return;
    }

    setTranscript(command);
    setProcessing(true);
    setErrorMsg(null);
    setParsedResult(null);
    setQueryAnswer(null);

    try {
      const parsed = await parseVoiceCommandAI({
        transcript: command,
        todayISO: getTodayISO(),
        expenseCategories: categories,
        incomeCategories: INCOME_CATEGORIES,
        familyMembers,
        language,
      });

      setParsedResult(parsed);

      if (parsed.intent === 'add_expense' || parsed.intent === 'add_income') {
        const isInc = parsed.intent === 'add_income' || parsed.transactionType === 'income';
        setConfirmType(isInc ? 'income' : 'expense');
        setConfirmTitle(parsed.title || parsed.categoryName || '');
        setConfirmAmount(parsed.amount && parsed.amount > 0 ? String(parsed.amount) : '');
        setConfirmDate(
          parsed.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : getTodayISO()
        );
        if (isInc) {
          const matchedInc =
            INCOME_CATEGORIES.find(
              (c) => c.toLowerCase() === (parsed.categoryName ?? '').toLowerCase()
            ) ?? 'Other Income';
          setConfirmIncomeCat(matchedInc);
        } else {
          const matchedCat =
            categories.find((c) => c.id === parsed.categoryId) ??
            categories.find((c) =>
              c.name.toLowerCase().includes((parsed.categoryName ?? '').toLowerCase())
            ) ??
            categories[0];
          setConfirmCategoryId(matchedCat?.id ?? 'cat-other');
        }
        const matchedPay = PAYMENT_METHODS.includes(parsed.paymentMethod as PaymentMethod)
          ? (parsed.paymentMethod as PaymentMethod)
          : 'UPI';
        setConfirmPayment(matchedPay);
        setConfirmMemberId(
          familyMembers.some((m) => m.id === parsed.familyMemberId)
            ? parsed.familyMemberId!
            : familyMembers[0]?.id ?? 'fam-self'
        );
        setConfirmNotes(parsed.notes || `Voice entry: "${command}"`);
        speakText(parsed.spokenReply);
      } else if (parsed.intent === 'query') {
        const snapshot = buildFinancialSnapshotForAI(
          expenses,
          incomes,
          categories,
          budgets,
          familyMembers,
          currency
        );
        const answer = await askFinancialAssistantAI({
          question: command,
          financialSnapshot: snapshot,
          history: [],
          language,
          currency,
        });
        setQueryAnswer(answer);
        speakText(answer.slice(0, 260));
      } else if (parsed.intent === 'open_report' || parsed.intent === 'export_report') {
        speakText(parsed.spokenReply);
      } else if (parsed.intent === 'search') {
        speakText(parsed.spokenReply);
      } else {
        speakText(parsed.spokenReply);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process voice command.');
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmSaveTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(confirmAmount);
    if (!confirmTitle.trim() || !Number.isFinite(amt) || amt <= 0) {
      setErrorMsg('Please confirm a valid title and positive amount before saving.');
      return;
    }

    if (confirmType === 'income') {
      onSaveIncome({
        title: confirmTitle.trim(),
        amount: Math.round(amt * 100) / 100,
        category: confirmIncomeCat,
        date: confirmDate,
        paymentMethod: confirmPayment,
        notes: confirmNotes.trim(),
        familyMemberId: confirmMemberId,
      });
    } else {
      onSaveExpense({
        title: confirmTitle.trim(),
        amount: Math.round(amt * 100) / 100,
        categoryId: confirmCategoryId,
        date: confirmDate,
        paymentMethod: confirmPayment,
        notes: confirmNotes.trim(),
        familyMemberId: confirmMemberId,
      });
    }
    setParsedResult(null);
    setTranscript('');
  };

  return (
    <div className="space-y-5">
      {/* Voice Input Console */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              AI Voice Assistant (Hindi, English & Hinglish)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Speak naturally to add expenses, record income, query spending, or export reports.
              Always asks for confirmation before saving.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Voice recognition language"
              value={speechLang}
              onChange={(e) => setSpeechLang(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value="en-IN">English / Hinglish (IN)</option>
              <option value="hi-IN">हिन्दी (Hindi IN)</option>
            </select>
            <button
              type="button"
              onClick={() => setTtsEnabled((v) => !v)}
              title={ttsEnabled ? 'Mute voice replies' : 'Enable voice replies'}
              aria-label="Toggle spoken replies"
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
          </div>
        </div>

        {/* Microphone Action Area */}
        <div className="flex flex-col items-center justify-center py-5 px-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-center space-y-3">
          <button
            type="button"
            onClick={handleToggleMic}
            disabled={processing}
            aria-label={listening ? 'Stop listening' : 'Start voice command'}
            className={`w-18 h-18 rounded-full flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-600 ${
              listening
                ? 'bg-rose-600 text-white ring-4 ring-rose-500/25'
                : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white'
            }`}
          >
            {listening ? <MicOff size={28} /> : <Mic size={28} />}
          </button>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {listening
                ? 'Listening... Speak your command now'
                : processing
                  ? 'Understanding your command with HISABBOOK AI...'
                  : 'Tap the microphone to speak'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {speechSupported
                ? 'Supports natural Hindi, English, and Hinglish phrases'
                : 'Microphone speech API unavailable here — type your command below'}
            </p>
          </div>
        </div>

        {/* Manual Command Input Fallback */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAnalyzeCommand();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder='Speak or type e.g. "Aaj grocery mein 850 rupaye kharch hue"'
            className="flex-1 h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          />
          <button
            type="submit"
            disabled={processing || !transcript.trim()}
            className="h-11 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {processing ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
            Process
          </button>
        </form>

        {/* Example Command Buttons */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Try sample voice commands:
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                disabled={processing}
                onClick={() => void handleAnalyzeCommand(cmd)}
                className="px-3 py-1.5 text-xs text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-teal-600 dark:hover:border-teal-500 transition-colors"
              >
                &ldquo;{cmd}&rdquo;
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300"
          >
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Confirmation Screen for Extracted Expense / Income */}
      {parsedResult && (parsedResult.intent === 'add_expense' || parsedResult.intent === 'add_income') && (
        <form
          onSubmit={handleConfirmSaveTransaction}
          className="rounded-xl bg-white dark:bg-slate-900 border border-teal-600/50 dark:border-teal-500/50 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Confirm Extracted {confirmType === 'income' ? 'Income' : 'Expense'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {parsedResult.spokenReply}
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Confidence: {Math.round((parsedResult.confidence ?? 0.85) * 100)}%
            </span>
          </div>

          {parsedResult.ambiguousFields && parsedResult.ambiguousFields.length > 0 && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>
                Please verify these fields before saving:{' '}
                <strong>{parsedResult.ambiguousFields.join(', ')}</strong>
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Transaction Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['expense', 'income'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setConfirmType(t)}
                    className={`h-9 text-xs font-medium rounded-lg border capitalize ${
                      confirmType === t
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Amount ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={confirmAmount}
                onChange={(e) => setConfirmAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Title
              </label>
              <input
                type="text"
                required
                value={confirmTitle}
                onChange={(e) => setConfirmTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Date ({formatIndianDate(confirmDate)})
              </label>
              <input
                type="date"
                required
                value={confirmDate}
                onChange={(e) => setConfirmDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Category
              </label>
              {confirmType === 'expense' ? (
                <select
                  value={confirmCategoryId}
                  onChange={(e) => setConfirmCategoryId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={confirmIncomeCat}
                  onChange={(e) => setConfirmIncomeCat(e.target.value as IncomeCategory)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  {INCOME_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={confirmPayment}
                onChange={(e) => setConfirmPayment(e.target.value as PaymentMethod)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setParsedResult(null)}
              className="h-9 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Discard
            </button>
            <button
              type="submit"
              className="h-9 px-4 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white inline-flex items-center gap-1.5"
            >
              <CheckCircle2 size={14} />
              Confirm & Save ({formatCurrency(Number(confirmAmount) || 0, currency)})
            </button>
          </div>
        </form>
      )}

      {/* Query Answer Card */}
      {queryAnswer && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2">
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            HISABBOOK AI Answer (from your saved ledger)
          </p>
          <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed">
            {queryAnswer}
          </p>
        </div>
      )}

      {/* Report / Export / Search Action Confirmation */}
      {parsedResult &&
        (parsedResult.intent === 'open_report' ||
          parsedResult.intent === 'export_report' ||
          parsedResult.intent === 'search') && (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {parsedResult.spokenReply}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {parsedResult.intent === 'search'
                  ? `Search query: "${parsedResult.searchQuery || transcript}"`
                  : `Period: ${parsedResult.reportPeriod || 'monthly'}${
                      parsedResult.categoryName ? ` · Category: ${parsedResult.categoryName}` : ''
                    }${parsedResult.exportFormat ? ` · Format: ${parsedResult.exportFormat.toUpperCase()}` : ''}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (parsedResult.intent === 'search') {
                  onExecuteSearch(parsedResult.searchQuery || transcript);
                } else {
                  onExecuteReportAction({
                    period: parsedResult.reportPeriod,
                    month:
                      typeof parsedResult.reportMonth === 'number' && parsedResult.reportMonth >= 0
                        ? parsedResult.reportMonth
                        : undefined,
                    year:
                      typeof parsedResult.reportYear === 'number' && parsedResult.reportYear > 2000
                        ? parsedResult.reportYear
                        : undefined,
                    quarter:
                      typeof parsedResult.reportQuarter === 'number' &&
                      parsedResult.reportQuarter >= 1 &&
                      parsedResult.reportQuarter <= 4
                        ? parsedResult.reportQuarter
                        : undefined,
                    categoryId: parsedResult.categoryId || undefined,
                    exportFormat: parsedResult.exportFormat || undefined,
                  });
                }
              }}
              className="h-9 px-4 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0"
            >
              {parsedResult.intent === 'export_report'
                ? `Download ${(parsedResult.exportFormat || 'PDF').toUpperCase()}`
                : parsedResult.intent === 'search'
                  ? 'Open Search Results'
                  : 'Open Report'}
            </button>
          </div>
        )}
    </div>
  );
};
