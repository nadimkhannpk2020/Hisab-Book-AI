import {
  AIInsightItem,
  AppLanguage,
  AssistantMessage,
  Category,
  CurrencyCode,
  FamilyMember,
  ScannedBillResult,
  VoiceParseResult,
} from '../types/expense';

async function postJSON<T>(url: string, body: unknown): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error(
      'You appear to be offline. Core expense entry and reports work offline, while AI features require an internet connection.'
    );
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Unable to reach HISABBOOK AI server. Check your network connection.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `AI request failed (${res.status}).`);
  }
  return data as T;
}

export async function parseVoiceCommandAI(params: {
  transcript: string;
  todayISO: string;
  expenseCategories: Category[];
  incomeCategories: string[];
  familyMembers: FamilyMember[];
  language: AppLanguage;
}): Promise<VoiceParseResult> {
  const res = await postJSON<{ parsed: VoiceParseResult }>('/api/v1/ai/voice-parse', {
    transcript: params.transcript,
    todayISO: params.todayISO,
    expenseCategories: params.expenseCategories.map((c) => ({ id: c.id, name: c.name })),
    incomeCategories: params.incomeCategories,
    familyMembers: params.familyMembers.map((m) => ({ id: m.id, name: m.name })),
    language: params.language,
  });
  return res.parsed;
}

export async function scanBillDocumentsAI(params: {
  files: { name: string; mimeType: string; data: string }[];
  categories: Category[];
  todayISO: string;
}): Promise<ScannedBillResult> {
  const res = await postJSON<{ extracted: ScannedBillResult }>('/api/v1/ai/scan-bill', {
    files: params.files,
    categories: params.categories.map((c) => ({ id: c.id, name: c.name })),
    todayISO: params.todayISO,
  });
  return res.extracted;
}

export async function askFinancialAssistantAI(params: {
  question: string;
  financialSnapshot: Record<string, unknown>;
  history: AssistantMessage[];
  language: AppLanguage;
  currency: CurrencyCode;
}): Promise<string> {
  const res = await postJSON<{ answer: string }>('/api/v1/ai/assistant', {
    question: params.question,
    financialSnapshot: params.financialSnapshot,
    history: params.history.map((m) => ({ role: m.role, text: m.text })),
    language: params.language,
    currency: params.currency,
  });
  return res.answer;
}

export async function fetchSmartInsightsAI(params: {
  financialSnapshot: Record<string, unknown>;
  currency: CurrencyCode;
  language: AppLanguage;
}): Promise<AIInsightItem[]> {
  const res = await postJSON<{ insights: AIInsightItem[] }>('/api/v1/ai/insights', params);
  return res.insights ?? [];
}
