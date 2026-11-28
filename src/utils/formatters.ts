import { CURRENCIES, MONTH_NAMES, MONTH_SHORT_NAMES } from '../constants/categories';
import {
  CurrencyCode,
  HalfYearNumber,
  QuarterNumber,
  RecurringFrequency,
} from '../types/expense';

export function formatCurrency(
  amount: number,
  currencyCode: CurrencyCode = 'INR',
  options?: { compact?: boolean; forceDecimals?: boolean }
): string {
  const cfg = CURRENCIES[currencyCode] ?? CURRENCIES.INR;
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  if (options?.compact) {
    if (currencyCode === 'INR') {
      const abs = Math.abs(safeAmount);
      const sign = safeAmount < 0 ? '-' : '';
      if (abs >= 10000000) return `${sign}${cfg.symbol}${(abs / 10000000).toFixed(2)}Cr`;
      if (abs >= 100000) return `${sign}${cfg.symbol}${(abs / 100000).toFixed(2)}L`;
      if (abs >= 1000) return `${sign}${cfg.symbol}${(abs / 1000).toFixed(1)}k`;
      return `${sign}${cfg.symbol}${Math.round(abs)}`;
    }
    const formatted = new Intl.NumberFormat(cfg.locale, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(safeAmount);
    return `${cfg.symbol}${formatted}`;
  }

  const hasFraction = Math.abs(safeAmount % 1) > 0.001;
  const formattedNumber = new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: options?.forceDecimals ? 2 : hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(Math.abs(safeAmount));

  return `${safeAmount < 0 ? '-' : ''}${cfg.symbol}${formattedNumber}`;
}

export function formatCurrencyForPDF(amount: number, currencyCode: CurrencyCode = 'INR'): string {
  const cfg = CURRENCIES[currencyCode] ?? CURRENCIES.INR;
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const hasFraction = Math.abs(safeAmount % 1) > 0.001;
  const formattedNumber = new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(Math.abs(safeAmount));
  const prefix = currencyCode === 'INR' ? 'Rs. ' : `${cfg.code} `;
  return `${safeAmount < 0 ? '-' : ''}${prefix}${formattedNumber}`;
}

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO(): string {
  return toISODate(new Date());
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Strict Indian Date Format: DD-MM-YYYY */
export function formatIndianDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

export function formatLongDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  const monthName = MONTH_NAMES[Number(m) - 1] ?? m;
  return `${d} ${monthName} ${y}`;
}

export function formatShortDayMonth(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [, m, d] = iso.split('-');
  const monthShort = MONTH_SHORT_NAMES[Number(m) - 1] ?? m;
  return `${d} ${monthShort}`;
}

export function formatDayMonthFull(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [, m, d] = iso.split('-');
  const monthName = MONTH_NAMES[Number(m) - 1] ?? m;
  return `${d} ${monthName}`;
}

export function addDaysISO(iso: string, deltaDays: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + deltaDays);
  return toISODate(d);
}

export function addMonthsISO(iso: string, deltaMonths: number): string {
  const d = parseISODate(iso);
  const origDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + deltaMonths);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(origDay, maxDay));
  return toISODate(d);
}

export function advanceRecurringDate(iso: string, frequency: RecurringFrequency): string {
  switch (frequency) {
    case 'daily':
      return addDaysISO(iso, 1);
    case 'weekly':
      return addDaysISO(iso, 7);
    case 'monthly':
      return addMonthsISO(iso, 1);
    case 'quarterly':
      return addMonthsISO(iso, 3);
    case 'yearly':
      return addMonthsISO(iso, 12);
  }
}

export function getYesterdayISO(referenceISO: string = getTodayISO()): string {
  return addDaysISO(referenceISO, -1);
}

export function getWeekRangeISO(referenceISO: string = getTodayISO()): { start: string; end: string } {
  const d = parseISODate(referenceISO);
  const dayOfWeek = d.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const start = new Date(d);
  start.setDate(d.getDate() + diffToMonday);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start: toISODate(start), end: toISODate(end) };
}

export function getMonthRangeISO(year: number, monthIndex: number): { start: string; end: string } {
  const start = new Date(year, monthIndex, 1);
  const end = new Date(year, monthIndex + 1, 0);
  return { start: toISODate(start), end: toISODate(end) };
}

export function getQuarterRangeISO(year: number, quarter: QuarterNumber): { start: string; end: string } {
  const startMonth = (quarter - 1) * 3;
  const endMonth = startMonth + 2;
  const start = new Date(year, startMonth, 1);
  const end = new Date(year, endMonth + 1, 0);
  return { start: toISODate(start), end: toISODate(end) };
}

export function getHalfYearRangeISO(
  year: number,
  half: HalfYearNumber
): { start: string; end: string } {
  const startMonth = half === 1 ? 0 : 6;
  const endMonth = half === 1 ? 5 : 11;
  const start = new Date(year, startMonth, 1);
  const end = new Date(year, endMonth + 1, 0);
  return { start: toISODate(start), end: toISODate(end) };
}

export function getYearRangeISO(year: number): { start: string; end: string } {
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

export function getDaysBetweenInclusive(startISO: string, endISO: string): number {
  const start = parseISODate(startISO);
  const end = parseISODate(endISO);
  const diffMs = end.getTime() - start.getTime();
  return Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1);
}

export function getDaysUntil(targetISO: string, fromISO: string = getTodayISO()): number {
  const target = parseISODate(targetISO);
  const from = parseISODate(fromISO);
  return Math.round((target.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

export function getQuarterFromMonth(monthIndex: number): QuarterNumber {
  return (Math.floor(monthIndex / 3) + 1) as QuarterNumber;
}

export function getHalfYearFromMonth(monthIndex: number): HalfYearNumber {
  return monthIndex < 6 ? 1 : 2;
}

export async function hashPin(pin: string): Promise<string> {
  if (!pin) return '';
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(`hisabbook-pin:${pin}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for non-secure contexts
  let h = 2166136261;
  for (let i = 0; i < pin.length; i++) {
    h ^= pin.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}
