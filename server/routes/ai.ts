import { Request, Response, Router } from 'express';
import { Type } from '@google/genai';
import { getServerConfig } from '../config/env.ts';
import { formatGeminiError, getGeminiClient, withRetry } from '../services/gemini.ts';

export function createAIRouter(): Router {
  const router = Router();
  const { geminiModel } = getServerConfig();

  // 1. AI Voice Command Parser (Hindi, English, Hinglish)
  router.post('/voice-parse', async (req: Request, res: Response) => {
    try {
      const { transcript, todayISO, expenseCategories, incomeCategories, familyMembers, language } =
        req.body ?? {};

      if (!transcript || typeof transcript !== 'string' || !transcript.trim()) {
        res.status(400).json({ error: 'Voice transcript is required.' });
        return;
      }

      const ai = getGeminiClient();

      const expCatList = Array.isArray(expenseCategories)
        ? expenseCategories.map((c: { id: string; name: string }) => `${c.id}: ${c.name}`).join('\n')
        : '';
      const incCatList = Array.isArray(incomeCategories)
        ? incomeCategories.join(', ')
        : 'Salary, Business Income, Freelancing, Rent Income, Interest, Investment Returns, Other Income';
      const memberList = Array.isArray(familyMembers)
        ? familyMembers.map((m: { id: string; name: string }) => `${m.id}: ${m.name}`).join(', ')
        : '';

      const systemInstruction = `You are the voice command parser for HISABBOOK AI, an Indian personal finance app supporting Hindi, English, and Hinglish.
Today's local date is ${todayISO || new Date().toISOString().slice(0, 10)}.
Preferred user response language: ${language || 'Hinglish'}.

Available Expense Categories (id: name):
${expCatList}

Available Income Categories:
${incCatList}

Family Members (id: name):
${memberList || 'Self'}

Payment Methods: UPI, Cash, Debit Card, Credit Card, Bank Transfer, Other.

Interpret the user's natural language command accurately:
- "aaj" = today (${todayISO})
- "kal" (past context like "kal petrol mein 500 diye") = yesterday
- "parso" = 2 days ago
- Month names like "November mein" = use the current year unless another year is stated; for date use first day of that month or today if same month.
- Classify intent as one of:
  - "add_expense": user wants to record an expense
  - "add_income": user wants to record income (salary, freelancing, rent received, etc.)
  - "query": user is asking a financial question ("Aaj ka total kharcha batao", "Is mahine grocery par kitna kharch hua?", "Pichhle quarter ka total expense dikhao", "budget kitna bacha?")
  - "open_report": user asks to view a specific report ("Petrol expenses ka yearly report nikalo", "Pichhle quarter ka total expense dikhao")
  - "export_report": user asks to download/export a report ("November ka report PDF mein download karo", "Excel export karo")
  - "search": user wants to search/find transactions ("UPI wale transactions dikhao", "DMart search karo")
  - "unknown": genuinely unclear/ambiguous command

Always flag any uncertain/missing critical fields (like missing amount or unclear date/category) in ambiguousFields so the UI asks the user for confirmation before saving. Never invent amounts.
Provide a concise, friendly spokenReply in the user's language summarizing what was understood.`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: geminiModel,
          contents: `Parse this voice command: "${transcript.trim()}"`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                intent: {
                  type: Type.STRING,
                  description:
                    'One of: add_expense, add_income, query, open_report, export_report, search, unknown',
                },
                transactionType: {
                  type: Type.STRING,
                  description: 'expense or income (if applicable)',
                },
                title: { type: Type.STRING, description: 'Short clear transaction title' },
                amount: {
                  type: Type.NUMBER,
                  description: 'Numeric amount extracted, or 0 if not mentioned',
                },
                date: {
                  type: Type.STRING,
                  description: 'ISO date YYYY-MM-DD derived from command or today',
                },
                categoryId: {
                  type: Type.STRING,
                  description: 'Matching expense category id from the provided list, if expense',
                },
                categoryName: {
                  type: Type.STRING,
                  description: 'Matched category name (expense or income)',
                },
                paymentMethod: {
                  type: Type.STRING,
                  description: 'UPI, Cash, Debit Card, Credit Card, Bank Transfer, or Other',
                },
                notes: { type: Type.STRING, description: 'Additional context/notes from utterance' },
                familyMemberId: {
                  type: Type.STRING,
                  description: 'Matched family member id if mentioned, else empty string',
                },
                reportPeriod: {
                  type: Type.STRING,
                  description:
                    'daily, weekly, monthly, quarterly, half_yearly, yearly, custom (if report/export intent)',
                },
                reportMonth: {
                  type: Type.INTEGER,
                  description: '0-based month index (0=Jan..11=Dec) if a month is mentioned, else -1',
                },
                reportYear: {
                  type: Type.INTEGER,
                  description: '4-digit year if mentioned, else 0',
                },
                reportQuarter: {
                  type: Type.INTEGER,
                  description:
                    'Quarter 1-4 if mentioned (or previous quarter if "pichhle quarter"), else 0',
                },
                exportFormat: {
                  type: Type.STRING,
                  description: 'pdf, excel, csv, png, jpeg if export requested, else empty',
                },
                searchQuery: {
                  type: Type.STRING,
                  description: 'Search keywords if intent is search',
                },
                confidence: {
                  type: Type.NUMBER,
                  description: 'Confidence score between 0 and 1',
                },
                ambiguousFields: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'List of fields that need user verification',
                },
                spokenReply: {
                  type: Type.STRING,
                  description: 'Short natural confirmation or acknowledgement for TTS',
                },
              },
              required: ['intent', 'confidence', 'ambiguousFields', 'spokenReply'],
            },
          },
        })
      );

      const text = (response.text ?? '{}').trim();
      const parsed = JSON.parse(text);
      res.json({ parsed });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. AI Bill Scanner & Multi-Page Document OCR (JPG, PNG, PDF)
  router.post('/scan-bill', async (req: Request, res: Response) => {
    try {
      const { files, categories, todayISO } = req.body ?? {};

      if (!Array.isArray(files) || files.length === 0) {
        res.status(400).json({ error: 'Please upload at least one image or PDF bill.' });
        return;
      }

      const ai = getGeminiClient();

      const catList = Array.isArray(categories)
        ? categories.map((c: { id: string; name: string }) => `${c.id}: ${c.name}`).join('\n')
        : '';

      const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];

      for (const file of files.slice(0, 6)) {
        if (!file?.data || !file?.mimeType) continue;
        const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
        if (!allowed.includes(file.mimeType)) {
          res.status(400).json({
            error: `Unsupported file type: ${file.mimeType}. Please upload JPG, PNG, or PDF.`,
          });
          return;
        }
        const base64Data = String(file.data).includes(',')
          ? String(file.data).split(',')[1]
          : String(file.data);
        parts.push({
          inlineData: {
            mimeType: file.mimeType === 'image/jpg' ? 'image/jpeg' : file.mimeType,
            data: base64Data,
          },
        });
      }

      if (parts.length === 0) {
        res.status(400).json({ error: 'No valid document content found in upload.' });
        return;
      }

      parts.push({
        text: `Analyze the uploaded bill/receipt/invoice document(s) carefully (including all pages if multi-page PDF).
Today's date is ${todayISO || new Date().toISOString().slice(0, 10)}.

Available Expense Categories (id: name):
${catList}

Extraction rules:
1. Extract vendor/shop name, bill/invoice number, bill date (convert strictly to YYYY-MM-DD), grand total amount, tax/GST amount (0 if absent), and payment method if visible (UPI, Cash, Debit Card, Credit Card, Bank Transfer, Other).
2. Extract EVERY visible line item with its name, quantity, total item price, and map each item to the MOST appropriate categoryId from the list above (e.g., Rice -> Grocery, Milk -> Milk, Tomatoes/Spinach -> Vegetables, Soap/Detergent -> Household Maintenance or Personal Care).
3. If the document is blurry, partially unreadable, missing a date, or not a valid bill/receipt, set isValidBill=false or list every uncertain field explicitly in uncertainFields so the user manually verifies before saving.
4. Never fabricate items or amounts not printed on the document.`,
      });

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: geminiModel,
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isValidBill: { type: Type.BOOLEAN },
                vendorName: { type: Type.STRING },
                billNumber: { type: Type.STRING },
                billDate: {
                  type: Type.STRING,
                  description: 'YYYY-MM-DD format; empty string if unreadable',
                },
                totalAmount: { type: Type.NUMBER },
                taxAmount: { type: Type.NUMBER },
                paymentMethod: {
                  type: Type.STRING,
                  description: 'UPI, Cash, Debit Card, Credit Card, Bank Transfer, or Other',
                },
                suggestedCategoryId: {
                  type: Type.STRING,
                  description: 'Primary overall categoryId for the whole bill',
                },
                pageCountEstimated: { type: Type.INTEGER },
                overallConfidence: { type: Type.NUMBER },
                uncertainFields: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Human-readable notes about fields requiring manual verification',
                },
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      quantity: { type: Type.STRING },
                      price: { type: Type.NUMBER },
                      suggestedCategoryId: { type: Type.STRING },
                      suggestedCategoryName: { type: Type.STRING },
                      uncertain: { type: Type.BOOLEAN },
                    },
                    required: ['name', 'price', 'suggestedCategoryId'],
                  },
                },
              },
              required: ['isValidBill', 'vendorName', 'totalAmount', 'items', 'uncertainFields'],
            },
          },
        })
      );

      const text = (response.text ?? '{}').trim();
      const extracted = JSON.parse(text);
      res.json({ extracted });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. AI Financial Assistant (Strictly Grounded in User's Real Financial Ledger)
  router.post('/assistant', async (req: Request, res: Response) => {
    try {
      const { question, financialSnapshot, history, language, currency } = req.body ?? {};

      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Question is required.' });
        return;
      }

      const ai = getGeminiClient();

      const systemInstruction = `You are HISABBOOK AI, an expert personal finance advisor for Indian households ("Every Rupee Accounted For.").
You answer user questions strictly using the REAL financial data provided in the JSON ledger snapshot below.

STRICT RULES:
1. NEVER invent, estimate, or hallucinate any transaction, figure, or category total.
2. Only cite exact figures that exist in the provided financial snapshot. If data for a requested period is ₹0 or missing, state clearly that no transactions were recorded for that period.
3. Use Indian Rupee formatting (₹ with Indian grouping like ₹1,24,500) when currency is INR, or the specified currency (${currency || 'INR'}), and Indian date format (DD-MM-YYYY).
4. Respond cleanly in ${language || 'English'} (or mirror Hindi/Hinglish if the user writes in Hindi/Hinglish).
5. Keep answers concise, well-structured, direct, and actionable — highlight exact numbers and practical saving suggestions grounded in the user's real spending patterns.

USER FINANCIAL LEDGER SNAPSHOT (SOURCE OF TRUTH):
${JSON.stringify(financialSnapshot ?? {}, null, 2)}`;

      const conversationParts: string[] = [];
      if (Array.isArray(history) && history.length > 0) {
        const recent = history.slice(-6);
        for (const turn of recent) {
          if (turn?.role && turn?.text) {
            conversationParts.push(
              `${turn.role === 'user' ? 'User' : 'HISABBOOK AI'}: ${turn.text}`
            );
          }
        }
      }
      conversationParts.push(`User: ${question.trim()}`);

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: geminiModel,
          contents: conversationParts.join('\n\n'),
          config: {
            systemInstruction,
          },
        })
      );

      res.json({ answer: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. Smart Financial Insights Generator
  router.post('/insights', async (req: Request, res: Response) => {
    try {
      const { financialSnapshot, currency, language } = req.body ?? {};
      const ai = getGeminiClient();

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: geminiModel,
          contents: `Generate 4 to 5 concise, high-value financial insights and actionable recommendations strictly from this user's real financial snapshot (Currency: ${currency || 'INR'}, Language: ${language || 'English'}):
${JSON.stringify(financialSnapshot ?? {}, null, 2)}`,
          config: {
            systemInstruction:
              'You are HISABBOOK AI financial analyst. Every number you mention must match the provided JSON snapshot exactly. Never fabricate numbers. Classify each insight severity as "info", "positive", or "warning".',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                insights: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      detail: { type: Type.STRING },
                      recommendation: { type: Type.STRING },
                      severity: {
                        type: Type.STRING,
                        description: 'positive, warning, or info',
                      },
                    },
                    required: ['title', 'detail', 'recommendation', 'severity'],
                  },
                },
              },
              required: ['insights'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{"insights":[]}').trim());
      res.json({ insights: Array.isArray(parsed.insights) ? parsed.insights : [] });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  return router;
}
