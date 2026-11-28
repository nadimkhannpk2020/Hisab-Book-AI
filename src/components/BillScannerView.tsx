import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Layers,
  Loader2,
  Plus,
  ScanLine,
  Trash2,
  Upload,
} from 'lucide-react';
import { PAYMENT_METHODS } from '../constants/categories';
import {
  BillAttachment,
  Category,
  CurrencyCode,
  Expense,
  FamilyMember,
  PaymentMethod,
  ScannedBillItem,
  ScannedBillResult,
} from '../types/expense';
import { scanBillDocumentsAI } from '../services/aiClient';
import { saveBillAttachment } from '../services/storage';
import { findDuplicateScannedBill } from '../utils/calculations';
import { formatCurrency, formatIndianDate, getTodayISO } from '../utils/formatters';

interface UploadedDoc {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

interface BillScannerViewProps {
  categories: Category[];
  expenses: Expense[];
  familyMembers: FamilyMember[];
  currency: CurrencyCode;
  onSaveScannedExpenses: (
    entries: {
      title: string;
      amount: number;
      categoryId: string;
      date: string;
      paymentMethod: PaymentMethod;
      notes: string;
      familyMemberId?: string;
      billNumber?: string;
      attachmentId?: string;
    }[]
  ) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export const BillScannerView: React.FC<BillScannerViewProps> = ({
  categories,
  expenses,
  familyMembers,
  currency,
  onSaveScannedExpenses,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [docs, setDocs] = useState<UploadedDoc[]>([]);
  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ScannedBillResult | null>(null);

  // Editable review fields
  const [vendorName, setVendorName] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(getTodayISO());
  const [totalAmount, setTotalAmount] = useState('');
  const [taxAmount, setTaxAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [primaryCategoryId, setPrimaryCategoryId] = useState(categories[0]?.id ?? 'cat-grocery');
  const [familyMemberId, setFamilyMemberId] = useState(familyMembers[0]?.id ?? 'fam-self');
  const [items, setItems] = useState<ScannedBillItem[]>([]);
  const [saveMode, setSaveMode] = useState<'split' | 'single'>('split');

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    const nextDocs: UploadedDoc[] = [];

    for (const file of Array.from(fileList)) {
      const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
      if (!validTypes.includes(file.type)) {
        setErrorMsg(`Unsupported file "${file.name}". Please upload JPG, PNG, or PDF files.`);
        continue;
      }
      if (file.size > 15 * 1024 * 1024) {
        setErrorMsg(`File "${file.name}" exceeds 15 MB limit.`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        nextDocs.push({
          id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: file.type === 'image/jpg' ? 'image/jpeg' : file.type,
          sizeBytes: file.size,
          dataUrl,
        });
      } catch {
        setErrorMsg(`Could not read "${file.name}".`);
      }
    }

    if (nextDocs.length > 0) {
      setDocs((prev) => [...prev, ...nextDocs].slice(0, 6));
      setExtracted(null);
    }
  };

  const handleScanDocuments = async () => {
    if (docs.length === 0) {
      setErrorMsg('Please capture or upload at least one bill image or PDF.');
      return;
    }

    setScanning(true);
    setErrorMsg(null);
    try {
      const result = await scanBillDocumentsAI({
        files: docs.map((d) => ({ name: d.name, mimeType: d.mimeType, data: d.dataUrl })),
        categories,
        todayISO: getTodayISO(),
      });

      setExtracted(result);
      setVendorName(result.vendorName || '');
      setBillNumber(result.billNumber || '');
      setBillDate(
        result.billDate && /^\d{4}-\d{2}-\d{2}$/.test(result.billDate)
          ? result.billDate
          : getTodayISO()
      );
      setTotalAmount(result.totalAmount > 0 ? String(result.totalAmount) : '');
      setTaxAmount(String(result.taxAmount ?? 0));
      setPaymentMethod(
        PAYMENT_METHODS.includes(result.paymentMethod as PaymentMethod)
          ? (result.paymentMethod as PaymentMethod)
          : 'UPI'
      );
      const validPrimaryCat = categories.some((c) => c.id === result.suggestedCategoryId)
        ? result.suggestedCategoryId!
        : categories[0]?.id ?? 'cat-grocery';
      setPrimaryCategoryId(validPrimaryCat);

      const safeItems = (result.items ?? []).map((it) => ({
        ...it,
        suggestedCategoryId: categories.some((c) => c.id === it.suggestedCategoryId)
          ? it.suggestedCategoryId
          : validPrimaryCat,
      }));
      setItems(safeItems);
      setSaveMode(safeItems.length > 1 ? 'split' : 'single');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bill scanning failed. Please retry.');
    } finally {
      setScanning(false);
    }
  };

  const duplicateBillMatch = useMemo(() => {
    if (!extracted) return undefined;
    return findDuplicateScannedBill(
      expenses,
      vendorName,
      billNumber,
      billDate,
      Number(totalAmount) || 0
    );
  }, [extracted, expenses, vendorName, billNumber, billDate, totalAmount]);

  const categoryAllocations = useMemo(() => {
    const map = new Map<string, { categoryId: string; total: number; itemNames: string[] }>();
    for (const item of items) {
      if (!Number.isFinite(item.price) || item.price <= 0) continue;
      const cur = map.get(item.suggestedCategoryId) ?? {
        categoryId: item.suggestedCategoryId,
        total: 0,
        itemNames: [],
      };
      cur.total = Math.round((cur.total + item.price) * 100) / 100;
      cur.itemNames.push(`${item.name} (${formatCurrency(item.price, currency)})`);
      map.set(item.suggestedCategoryId, cur);
    }
    return Array.from(map.values());
  }, [items, currency]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsedTotal = Number(totalAmount);
    if (!vendorName.trim()) {
      setErrorMsg('Please enter or verify the Vendor / Shop Name.');
      return;
    }

    // Store original uploaded bill attachment in IndexedDB
    let attachmentId: string | undefined;
    if (docs.length > 0) {
      const primaryDoc = docs[0];
      attachmentId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const attachment: BillAttachment = {
        id: attachmentId,
        fileName: primaryDoc.name,
        mimeType: primaryDoc.mimeType,
        dataUrl: primaryDoc.dataUrl,
        sizeBytes: primaryDoc.sizeBytes,
        uploadedAt: new Date().toISOString(),
      };
      await saveBillAttachment(attachment);
    }

    const taxNum = Number(taxAmount) || 0;
    const baseNote = [
      billNumber ? `Bill #${billNumber}` : '',
      taxNum > 0 ? `Tax: ${formatCurrency(taxNum, currency)}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    if (saveMode === 'split' && categoryAllocations.length > 0) {
      const entries = categoryAllocations.map((alloc) => {
        const catName = catMap.get(alloc.categoryId)?.name ?? 'Expense';
        return {
          title: `${vendorName.trim()} — ${catName.split(' / ')[0]}`,
          amount: alloc.total,
          categoryId: alloc.categoryId,
          date: billDate,
          paymentMethod,
          notes: `${baseNote ? `${baseNote} | ` : ''}Items: ${alloc.itemNames.join(', ')}`,
          familyMemberId,
          billNumber: billNumber.trim() || undefined,
          attachmentId,
        };
      });
      onSaveScannedExpenses(entries);
    } else {
      if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
        setErrorMsg('Please verify a valid bill Total Amount greater than 0.');
        return;
      }
      const itemSummary =
        items.length > 0
          ? `Items: ${items.map((i) => `${i.name} (${formatCurrency(i.price, currency)})`).join(', ')}`
          : '';
      onSaveScannedExpenses([
        {
          title: vendorName.trim(),
          amount: Math.round(parsedTotal * 100) / 100,
          categoryId: primaryCategoryId,
          date: billDate,
          paymentMethod,
          notes: [baseNote, itemSummary].filter(Boolean).join(' | '),
          familyMemberId,
          billNumber: billNumber.trim() || undefined,
          attachmentId,
        },
      ]);
    }

    setDocs([]);
    setExtracted(null);
    setItems([]);
  };

  return (
    <div className="space-y-5">
      {/* Upload & Capture Zone */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            AI Bill Scanner & Document Reader
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Capture receipts with your camera or upload JPG, PNG, and multi-page PDF bills. AI
            extracts vendor, items, tax, and suggests category allocations for your review.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="h-14 px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 bg-slate-50 dark:bg-slate-950 flex items-center justify-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors"
          >
            <Camera size={18} className="text-teal-700 dark:text-teal-400" />
            Capture Bill with Camera
          </button>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="h-14 px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 bg-slate-50 dark:bg-slate-950 flex items-center justify-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors"
          >
            <Upload size={18} className="text-teal-700 dark:text-teal-400" />
            Upload JPG, PNG, or PDF (Multi-page)
          </button>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            multiple
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>

        {/* Uploaded Documents Queue */}
        {docs.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {docs.map((doc) => (
                <div
                  key={doc.id}
                  className="relative rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 flex items-center gap-2.5"
                >
                  {doc.mimeType.startsWith('image/') ? (
                    <img
                      src={doc.dataUrl}
                      alt={doc.name}
                      className="w-11 h-11 rounded object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <span className="w-11 h-11 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                      <FileText size={20} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {doc.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {(doc.sizeBytes / 1024).toFixed(0)} KB ·{' '}
                      {doc.mimeType === 'application/pdf' ? 'PDF' : 'Image'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDocs((prev) => prev.filter((d) => d.id !== doc.id))}
                    aria-label={`Remove ${doc.name}`}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled={scanning}
                onClick={() => void handleScanDocuments()}
                className="h-10 px-5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                {scanning ? <Loader2 size={16} className="animate-spin" /> : <ScanLine size={16} />}
                {scanning ? 'Extracting Bill Data...' : 'Scan & Extract Bill'}
              </button>
            </div>
          </div>
        )}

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

      {/* Extracted Review & Category Allocation Form */}
      {extracted && (
        <form
          onSubmit={(e) => void handleConfirmSave(e)}
          className="rounded-xl bg-white dark:bg-slate-900 border border-teal-600/50 dark:border-teal-500/50 p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Review Extracted Bill Details
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Verify fields and item category allocations before saving. Original bill will stay
                attached.
              </p>
            </div>
            {typeof extracted.overallConfidence === 'number' && (
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                OCR Confidence: {Math.round(extracted.overallConfidence * 100)}%
              </span>
            )}
          </div>

          {!extracted.isValidBill && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-300">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>
                The uploaded document may not be a clear receipt or invoice. Please double-check
                every field manually before saving.
              </span>
            </div>
          )}

          {extracted.uncertainFields.length > 0 && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Fields requiring manual verification:</p>
                <p className="mt-0.5">{extracted.uncertainFields.join(' · ')}</p>
              </div>
            </div>
          )}

          {duplicateBillMatch && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
              <span>
                <strong>Possible Duplicate Bill Detected:</strong> Matches existing transaction
                &ldquo;{duplicateBillMatch.title}&rdquo; (
                {formatCurrency(duplicateBillMatch.amount, currency)} on{' '}
                {formatIndianDate(duplicateBillMatch.date)}). Verify before saving again.
              </span>
            </div>
          )}

          {/* Header Metadata Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Vendor / Shop Name *
              </label>
              <input
                type="text"
                required
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Bill Number
              </label>
              <input
                type="text"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="Optional invoice #"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Bill Date ({formatIndianDate(billDate)}) *
              </label>
              <input
                type="date"
                required
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Total Amount ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono font-semibold text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Tax / GST ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Line Items & Smart Category Allocation */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Extracted Line Items & Category Allocation ({items.length})
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Edit individual prices or reassign categories before saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    {
                      name: '',
                      quantity: '1',
                      price: 0,
                      suggestedCategoryId: primaryCategoryId,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                <Plus size={13} />
                Add Item
              </button>
            </div>

            {items.length > 0 && (
              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    className={`grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 rounded-lg border ${
                      item.uncertain
                        ? 'border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50'
                    }`}
                  >
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it))
                        )
                      }
                      placeholder="Item name"
                      className="sm:col-span-5 h-9 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={item.suggestedCategoryId}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, suggestedCategoryId: e.target.value } : it
                          )
                        )
                      }
                      className="sm:col-span-4 h-9 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.price}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, price: Number(e.target.value) || 0 } : it
                          )
                        )
                      }
                      className="sm:col-span-2 h-9 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-right text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove item"
                      className="sm:col-span-1 h-9 flex items-center justify-center text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Save Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSaveMode('split')}
              disabled={categoryAllocations.length === 0}
              className={`p-3 rounded-lg border text-left transition-colors ${
                saveMode === 'split' && categoryAllocations.length > 0
                  ? 'border-teal-600 bg-teal-50/60 dark:bg-teal-950/40'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Layers size={14} className="text-teal-700 dark:text-teal-400" />
                Split Across {categoryAllocations.length} Categories
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Creates separate entries per category (e.g., Grocery, Milk, Vegetables) with the
                bill attached.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSaveMode('single')}
              className={`p-3 rounded-lg border text-left transition-colors ${
                saveMode === 'single'
                  ? 'border-teal-600 bg-teal-50/60 dark:bg-teal-950/40'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <FileText size={14} className="text-teal-700 dark:text-teal-400" />
                Save as Single Expense ({formatCurrency(Number(totalAmount) || 0, currency)})
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Records one combined transaction under a single category with itemized notes.
              </p>
            </button>
          </div>

          {saveMode === 'single' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Primary Category
                </label>
                <select
                  value={primaryCategoryId}
                  onChange={(e) => setPrimaryCategoryId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Family Member
                </label>
                <select
                  value={familyMemberId}
                  onChange={(e) => setFamilyMemberId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                >
                  {familyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setExtracted(null)}
              className="h-10 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Discard
            </button>
            <button
              type="submit"
              className="h-10 px-5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white inline-flex items-center gap-1.5"
            >
              <CheckCircle2 size={15} />
              {saveMode === 'split' && categoryAllocations.length > 0
                ? `Save ${categoryAllocations.length} Categorized Entries`
                : 'Save Bill Expense'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
