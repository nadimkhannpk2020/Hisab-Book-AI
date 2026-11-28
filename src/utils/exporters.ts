import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  Category,
  CategorySummaryItem,
  CurrencyCode,
  Expense,
  FamilyMember,
  Income,
} from '../types/expense';
import {
  formatCurrency,
  formatCurrencyForPDF,
  formatIndianDate,
  getTodayISO,
} from './formatters';

export interface ExportReportPayload {
  reportTitle: string;
  dateRangeLabel: string;
  totalIncome: number;
  totalAmount: number; // Total Expenses
  netBalance: number;
  transactionCount: number;
  categorySummary: CategorySummaryItem[];
  transactions: Expense[];
  incomes: Income[];
  categories: Category[];
  familyMembers?: FamilyMember[];
  currency: CurrencyCode;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function getCategoryNameMap(categories: Category[]): Map<string, string> {
  return new Map(categories.map((c) => [c.id, c.name]));
}

function getMemberNameMap(members?: FamilyMember[]): Map<string, string> {
  return new Map((members ?? []).map((m) => [m.id, m.name]));
}

function pdfSafeText(text: string): string {
  if (text.includes(' / ')) {
    const parts = text.split(' / ');
    const asciiPart = parts.find((p) => /^[\x20-\x7E]+$/.test(p.trim()));
    if (asciiPart) return asciiPart.trim();
  }
  const cleaned = text.replace(/[^\x20-\x7E]/g, '').trim();
  return cleaned || text;
}

/**
 * Renders a crisp horizontal category breakdown chart onto an offscreen canvas (used in PDF embedding).
 */
function renderCategoryChartDataURL(payload: ExportReportPayload): string | null {
  if (typeof document === 'undefined' || payload.categorySummary.length === 0) return null;
  const topCats = payload.categorySummary.slice(0, 8);
  const width = 960;
  const rowHeight = 38;
  const height = 56 + topCats.length * rowHeight + 16;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Top Spending Categories', 20, 34);

  const maxVal = Math.max(...topCats.map((c) => c.total), 1);
  const labelWidth = 230;
  const barMaxWidth = 500;

  topCats.forEach((item, idx) => {
    const y = 60 + idx * rowHeight;
    ctx.fillStyle = '#334155';
    ctx.font = '500 15px sans-serif';
    const label = pdfSafeText(item.categoryName).slice(0, 26);
    ctx.fillText(label, 20, y + 18);

    // Track
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(labelWidth, y + 4, barMaxWidth, 18);

    // Bar
    const barW = Math.max(6, Math.round((item.total / maxVal) * barMaxWidth));
    ctx.fillStyle = item.color || '#0F766E';
    ctx.fillRect(labelWidth, y + 4, barW, 18);

    // Value label
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(
      `${formatCurrencyForPDF(item.total, payload.currency)} (${item.percentage.toFixed(1)}%)`,
      labelWidth + barMaxWidth + 14,
      y + 18
    );
  });

  return canvas.toDataURL('image/png', 1.0);
}

/**
 * Generates a high-resolution WhatsApp-ready PNG or JPEG financial report card on HTML5 Canvas.
 */
function renderFullReportCanvas(payload: ExportReportPayload): HTMLCanvasElement {
  const catMap = getCategoryNameMap(payload.categories);
  const topCats = payload.categorySummary.slice(0, 8);
  const topTx = payload.transactions.slice(0, 10);

  const width = 1240;
  const headerH = 148;
  const kpiH = 132;
  const catSectionH = topCats.length > 0 ? 84 + topCats.length * 42 : 90;
  const txSectionH = topTx.length > 0 ? 96 + topTx.length * 38 : 90;
  const footerH = 74;
  const height = headerH + kpiH + catSectionH + txSectionH + footerH + 64;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Header Banner
  ctx.fillStyle = '#0F766E';
  ctx.fillRect(0, 0, width, headerH);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('HISABBOOK AI', 48, 62);

  ctx.fillStyle = '#CCFBF1';
  ctx.font = '500 18px "DM Sans", sans-serif';
  ctx.fillText('Every Rupee Accounted For.', 48, 92);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(payload.reportTitle.slice(0, 44), width - 48, 62);

  ctx.fillStyle = '#CCFBF1';
  ctx.font = '500 16px "DM Sans", sans-serif';
  ctx.fillText(`Period: ${payload.dateRangeLabel}`, width - 48, 92);
  ctx.fillText(`Generated: ${formatIndianDate(getTodayISO())}`, width - 48, 120);
  ctx.textAlign = 'left';

  // KPI Cards Row
  const kpiY = headerH + 24;
  const cardGap = 20;
  const cardW = (width - 96 - cardGap * 3) / 4;
  const kpis = [
    {
      label: 'Total Income',
      value: formatCurrency(payload.totalIncome, payload.currency),
      color: '#15803D',
    },
    {
      label: 'Total Expenses',
      value: formatCurrency(payload.totalAmount, payload.currency),
      color: '#0F172A',
    },
    {
      label: 'Net Balance',
      value: formatCurrency(payload.netBalance, payload.currency),
      color: payload.netBalance >= 0 ? '#0F766E' : '#DC2626',
    },
    {
      label: 'Transactions',
      value: `${payload.transactionCount} entries`,
      color: '#334155',
    },
  ];

  kpis.forEach((kpi, i) => {
    const x = 48 + i * (cardW + cardGap);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, kpiY, cardW, 102, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '600 15px "DM Sans", sans-serif';
    ctx.fillText(kpi.label, x + 22, kpiY + 36);

    ctx.fillStyle = kpi.color;
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.fillText(kpi.value, x + 22, kpiY + 76);
  });

  // Category Breakdown Card
  let cursorY = kpiY + kpiH;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(48, cursorY, width - 96, catSectionH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Category-wise Expense Distribution', 74, cursorY + 42);

  if (topCats.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = '500 16px "DM Sans", sans-serif';
    ctx.fillText('No expense transactions recorded in this period.', 74, cursorY + 74);
  } else {
    const maxCat = Math.max(...topCats.map((c) => c.total), 1);
    topCats.forEach((cat, idx) => {
      const y = cursorY + 72 + idx * 42;
      ctx.fillStyle = '#1E293B';
      ctx.font = '600 16px "DM Sans", sans-serif';
      ctx.fillText(cat.categoryName.slice(0, 28), 74, y + 18);

      const barX = 350;
      const barWMax = 560;
      ctx.fillStyle = '#F1F5F9';
      ctx.beginPath();
      ctx.roundRect(barX, y + 4, barWMax, 18, 6);
      ctx.fill();

      const w = Math.max(8, Math.round((cat.total / maxCat) * barWMax));
      ctx.fillStyle = cat.color || '#0F766E';
      ctx.beginPath();
      ctx.roundRect(barX, y + 4, w, 18, 6);
      ctx.fill();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.fillText(
        `${formatCurrency(cat.total, payload.currency)} (${cat.percentage.toFixed(1)}%)`,
        width - 74,
        y + 18
      );
      ctx.textAlign = 'left';
    });
  }

  // Top Transactions Card
  cursorY += catSectionH + 22;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(48, cursorY, width - 96, txSectionH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `Recent Transactions (${Math.min(topTx.length, payload.transactions.length)} of ${payload.transactions.length})`,
    74,
    cursorY + 42
  );

  if (topTx.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = '500 16px "DM Sans", sans-serif';
    ctx.fillText('No transactions in selected date range.', 74, cursorY + 74);
  } else {
    topTx.forEach((tx, idx) => {
      const y = cursorY + 76 + idx * 38;
      if (idx > 0) {
        ctx.strokeStyle = '#F1F5F9';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(74, y - 16);
        ctx.lineTo(width - 74, y - 16);
        ctx.stroke();
      }
      ctx.fillStyle = '#64748B';
      ctx.font = '500 14px "JetBrains Mono", monospace';
      ctx.fillText(formatIndianDate(tx.date), 74, y + 8);

      ctx.fillStyle = '#0F172A';
      ctx.font = '600 15px "DM Sans", sans-serif';
      ctx.fillText(tx.title.slice(0, 40), 210, y + 8);

      ctx.fillStyle = '#475569';
      ctx.font = '500 14px "DM Sans", sans-serif';
      ctx.fillText((catMap.get(tx.categoryId) ?? 'Other').slice(0, 22), 690, y + 8);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.fillText(formatCurrency(tx.amount, payload.currency), width - 74, y + 8);
      ctx.textAlign = 'left';
    });
  }

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '500 15px "DM Sans", sans-serif';
  ctx.fillText(
    'Generated by HISABBOOK AI — Smart Personal Finance & Expense Manager',
    48,
    height - 28
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F766E';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillText(`Grand Total: ${formatCurrency(payload.totalAmount, payload.currency)}`, width - 48, height - 28);
  ctx.textAlign = 'left';

  return canvas;
}

export function exportReportToImage(
  payload: ExportReportPayload,
  format: 'png' | 'jpeg'
): Promise<Blob | null> {
  return new Promise((resolve) => {
    const canvas = renderFullReportCanvas(payload);
    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    canvas.toBlob(
      (blob) => {
        if (blob) {
          const filename = `hisabbook_ai_${sanitizeFilename(payload.reportTitle)}_${getTodayISO()}.${ext}`;
          triggerDownload(blob, filename);
        }
        resolve(blob);
      },
      mime,
      0.95
    );
  });
}

/**
 * Shares a generated high-res PNG report using native Web Share API (Android / WhatsApp) with download fallback.
 */
export async function shareReportNative(payload: ExportReportPayload): Promise<'shared' | 'downloaded'> {
  const canvas = renderFullReportCanvas(payload);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 0.95)
  );
  if (!blob) throw new Error('Unable to render report image.');

  const filename = `hisabbook_ai_${sanitizeFilename(payload.reportTitle)}_${getTodayISO()}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: `HISABBOOK AI – ${payload.reportTitle}`,
      text: `${payload.reportTitle} (${payload.dateRangeLabel}) | Total Expenses: ${formatCurrency(payload.totalAmount, payload.currency)} | Net Balance: ${formatCurrency(payload.netBalance, payload.currency)}`,
      files: [file],
    });
    return 'shared';
  }

  triggerDownload(blob, filename);
  return 'downloaded';
}

/**
 * Generates a professionally formatted PDF report with Summary Cards, embedded Category Chart, Category Table, and Transactions Table.
 */
export function exportReportToPDF(payload: ExportReportPayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const catMap = getCategoryNameMap(payload.categories);
  const generatedOn = formatIndianDate(getTodayISO());

  // Header Banner
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, 210, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('HISABBOOK AI', 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Every Rupee Accounted For.  |  Financial Statement', 14, 21);

  doc.setFontSize(9);
  doc.text(`Generated: ${generatedOn}`, 196, 14, { align: 'right' });

  // Report Metadata
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(pdfSafeText(payload.reportTitle), 14, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Selected Period: ${payload.dateRangeLabel}`, 14, 46.5);

  // Summary Cards Box (Income, Expenses, Net Balance, Transactions)
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 51, 182, 22, 2, 2, 'FD');

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('TOTAL INCOME', 19, 58);
  doc.text('TOTAL EXPENSES', 66, 58);
  doc.text('NET BALANCE', 116, 58);
  doc.text('TRANSACTIONS', 164, 58);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(21, 128, 61);
  doc.text(formatCurrencyForPDF(payload.totalIncome, payload.currency), 19, 67);
  doc.setTextColor(15, 23, 42);
  doc.text(formatCurrencyForPDF(payload.totalAmount, payload.currency), 66, 67);
  doc.setTextColor(payload.netBalance >= 0 ? 15 : 220, payload.netBalance >= 0 ? 118 : 38, payload.netBalance >= 0 ? 110 : 38);
  doc.text(formatCurrencyForPDF(payload.netBalance, payload.currency), 116, 67);
  doc.setTextColor(15, 23, 42);
  doc.text(String(payload.transactionCount), 164, 67);

  let currentY = 80;

  // Embedded Category Bar Chart Image
  const chartImg = renderCategoryChartDataURL(payload);
  if (chartImg) {
    const chartH = Math.min(62, 16 + Math.min(8, payload.categorySummary.length) * 6.5);
    doc.addImage(chartImg, 'PNG', 14, currentY, 182, chartH);
    currentY += chartH + 6;
  }

  // Category-wise Summary Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Category-wise Expense Summary', 14, currentY);

  const categoryRows = payload.categorySummary.map((item) => [
    pdfSafeText(item.categoryName),
    String(item.count),
    `${item.percentage.toFixed(1)}%`,
    formatCurrencyForPDF(item.total, payload.currency),
  ]);

  categoryRows.push([
    'GRAND TOTAL',
    String(payload.transactionCount),
    '100.0%',
    formatCurrencyForPDF(payload.totalAmount, payload.currency),
  ]);

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Category', 'Transactions', 'Share (%)', 'Amount']],
    body: categoryRows,
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.row.index === categoryRows.length - 1) {
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  currentY = ((doc as any).lastAutoTable?.finalY ?? currentY + 40) + 10;

  if (currentY > 240) {
    doc.addPage();
    currentY = 20;
  }

  // Complete Transaction Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Complete Expense Transactions', 14, currentY);

  const txRows = payload.transactions.map((tx) => [
    formatIndianDate(tx.date),
    pdfSafeText(tx.title),
    pdfSafeText(catMap.get(tx.categoryId) ?? 'Other Expenses'),
    tx.paymentMethod,
    formatCurrencyForPDF(tx.amount, payload.currency),
  ]);

  txRows.push([
    '',
    'GRAND TOTAL',
    '',
    `${payload.transactionCount} entries`,
    formatCurrencyForPDF(payload.totalAmount, payload.currency),
  ]);

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Date', 'Title', 'Category', 'Payment', 'Amount']],
    body: txRows,
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    styles: { fontSize: 8.2, cellPadding: 2.3, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 23 },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.row.index === txRows.length - 1) {
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  // Page Footers
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`HISABBOOK AI — Every Rupee Accounted For.  •  Page ${i} of ${pageCount}`, 105, 290, {
      align: 'center',
    });
  }

  const filename = `hisabbook_ai_${sanitizeFilename(payload.reportTitle)}_${getTodayISO()}.pdf`;
  doc.save(filename);
}

/**
 * Generates a 4-sheet Excel (.xlsx) workbook:
 * Sheet 1: Summary
 * Sheet 2: Category-wise Expenses
 * Sheet 3: Complete Transactions
 * Sheet 4: Income Report
 */
export function exportReportToExcel(payload: ExportReportPayload): void {
  const catMap = getCategoryNameMap(payload.categories);
  const memberMap = getMemberNameMap(payload.familyMembers);
  const workbook = XLSX.utils.book_new();

  // Sheet 1: Summary
  const summaryRows: (string | number)[][] = [
    ['HISABBOOK AI — Every Rupee Accounted For.'],
    ['Report Title', payload.reportTitle],
    ['Selected Period', payload.dateRangeLabel],
    ['Generated On', formatIndianDate(getTodayISO())],
    [],
    ['FINANCIAL SUMMARY', `Amount (${payload.currency})`, 'Formatted'],
    ['Total Income', payload.totalIncome, formatCurrency(payload.totalIncome, payload.currency)],
    ['Total Expenses', payload.totalAmount, formatCurrency(payload.totalAmount, payload.currency)],
    ['Net Balance', payload.netBalance, formatCurrency(payload.netBalance, payload.currency)],
    ['Expense Transactions', payload.transactionCount, ''],
    ['Income Entries', payload.incomes.length, ''],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 22 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

  // Sheet 2: Category-wise Expenses
  const catRows: (string | number)[][] = [
    ['Category Name', 'Transactions', 'Share (%)', `Monthly Budget (${payload.currency})`, `Total Spent (${payload.currency})`],
    ...payload.categorySummary.map((c) => [
      c.categoryName,
      c.count,
      `${c.percentage.toFixed(1)}%`,
      c.budget || 0,
      c.total,
    ]),
    ['GRAND TOTAL', payload.transactionCount, '100.0%', '', payload.totalAmount],
  ];
  const catSheet = XLSX.utils.aoa_to_sheet(catRows);
  catSheet['!cols'] = [{ wch: 30 }, { wch: 15 }, { wch: 14 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(workbook, catSheet, 'Category-wise Expenses');

  // Sheet 3: Complete Transactions
  const txRows: (string | number)[][] = [
    [
      'Date (DD-MM-YYYY)',
      'Expense Title',
      'Category',
      'Payment Method',
      'Family Member',
      'Bill Number',
      `Amount (${payload.currency})`,
      'Notes',
    ],
    ...payload.transactions.map((tx) => [
      formatIndianDate(tx.date),
      tx.title,
      catMap.get(tx.categoryId) ?? 'Other Expenses',
      tx.paymentMethod,
      memberMap.get(tx.familyMemberId || 'fam-self') ?? 'Self',
      tx.billNumber || '',
      tx.amount,
      tx.notes || '',
    ]),
    [],
    ['', 'GRAND TOTAL', '', `${payload.transactionCount} entries`, '', '', payload.totalAmount, ''],
  ];
  const txSheet = XLSX.utils.aoa_to_sheet(txRows);
  txSheet['!cols'] = [
    { wch: 18 },
    { wch: 34 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 34 },
  ];
  XLSX.utils.book_append_sheet(workbook, txSheet, 'Complete Transactions');

  // Sheet 4: Income Report
  const incRows: (string | number)[][] = [
    [
      'Date (DD-MM-YYYY)',
      'Income Title',
      'Income Category',
      'Payment Method',
      'Family Member',
      `Amount (${payload.currency})`,
      'Notes',
    ],
    ...payload.incomes.map((inc) => [
      formatIndianDate(inc.date),
      inc.title,
      inc.category,
      inc.paymentMethod,
      memberMap.get(inc.familyMemberId || 'fam-self') ?? 'Self',
      inc.amount,
      inc.notes || '',
    ]),
    [],
    ['', 'TOTAL INCOME', '', `${payload.incomes.length} entries`, '', payload.totalIncome, ''],
  ];
  const incSheet = XLSX.utils.aoa_to_sheet(incRows);
  incSheet['!cols'] = [
    { wch: 18 },
    { wch: 32 },
    { wch: 22 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 34 },
  ];
  XLSX.utils.book_append_sheet(workbook, incSheet, 'Income Report');

  const filename = `hisabbook_ai_${sanitizeFilename(payload.reportTitle)}_${getTodayISO()}.xlsx`;
  XLSX.writeFile(workbook, filename);
}

/**
 * Generates an RFC-4180 compliant UTF-8 BOM CSV file.
 */
export function exportReportToCSV(payload: ExportReportPayload): void {
  const catMap = getCategoryNameMap(payload.categories);

  const escapeCSV = (val: string | number): string => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [];
  lines.push(['HISABBOOK AI - Every Rupee Accounted For.'].map(escapeCSV).join(','));
  lines.push(['Report Title', payload.reportTitle].map(escapeCSV).join(','));
  lines.push(['Selected Period', payload.dateRangeLabel].map(escapeCSV).join(','));
  lines.push(['Total Income', payload.totalIncome].map(escapeCSV).join(','));
  lines.push(['Total Expenses', payload.totalAmount].map(escapeCSV).join(','));
  lines.push(['Net Balance', payload.netBalance].map(escapeCSV).join(','));
  lines.push('');

  lines.push(['CATEGORY-WISE SUMMARY'].map(escapeCSV).join(','));
  lines.push(['Category', 'Transactions', 'Share (%)', `Amount (${payload.currency})`].map(escapeCSV).join(','));
  for (const c of payload.categorySummary) {
    lines.push([c.categoryName, c.count, `${c.percentage.toFixed(1)}%`, c.total].map(escapeCSV).join(','));
  }
  lines.push(['GRAND TOTAL', payload.transactionCount, '100.0%', payload.totalAmount].map(escapeCSV).join(','));
  lines.push('');

  lines.push(['EXPENSE TRANSACTIONS'].map(escapeCSV).join(','));
  lines.push(['Date', 'Title', 'Category', 'Payment Method', `Amount (${payload.currency})`, 'Notes'].map(escapeCSV).join(','));
  for (const tx of payload.transactions) {
    lines.push(
      [
        formatIndianDate(tx.date),
        tx.title,
        catMap.get(tx.categoryId) ?? 'Other Expenses',
        tx.paymentMethod,
        tx.amount,
        tx.notes || '',
      ]
        .map(escapeCSV)
        .join(',')
    );
  }
  lines.push('');

  lines.push(['INCOME TRANSACTIONS'].map(escapeCSV).join(','));
  lines.push(['Date', 'Title', 'Category', 'Payment Method', `Amount (${payload.currency})`, 'Notes'].map(escapeCSV).join(','));
  for (const inc of payload.incomes) {
    lines.push(
      [
        formatIndianDate(inc.date),
        inc.title,
        inc.category,
        inc.paymentMethod,
        inc.amount,
        inc.notes || '',
      ]
        .map(escapeCSV)
        .join(',')
    );
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const filename = `hisabbook_ai_${sanitizeFilename(payload.reportTitle)}_${getTodayISO()}.csv`;
  triggerDownload(blob, filename);
}

export function downloadJSONBackup(data: object): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  triggerDownload(blob, `hisabbook_ai_backup_${getTodayISO()}.json`);
}
