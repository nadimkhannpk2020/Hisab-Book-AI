import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  Info,
  Lock,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  APP_LANGUAGES,
  AVAILABLE_CATEGORY_ICONS,
  CATEGORY_COLOR_SWATCHES,
  CURRENCIES,
} from '../constants/categories';
import {
  AppLanguage,
  AppSettings,
  BackupPayload,
  BillReminder,
  BudgetConfig,
  Category,
  CurrencyCode,
  Expense,
  FamilyMember,
  FamilyRole,
  Income,
  RecurringRule,
  ThemeMode,
} from '../types/expense';
import { StorageDiagnostics } from '../core/types/base';
import { createBackupPayload, validateBackupPayload } from '../services/storage';
import {
  buildCategorySummary,
  sortExpensesByDateDesc,
  sortIncomesByDateDesc,
  sumExpenses,
  sumIncomes,
} from '../utils/calculations';
import {
  downloadJSONBackup,
  exportReportToCSV,
  exportReportToExcel,
} from '../utils/exporters';
import { formatCurrency, formatIndianDate, getTodayISO, hashPin } from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';
import { Modal } from './Modal';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  budgets: BudgetConfig;
  categories: Category[];
  familyMembers: FamilyMember[];
  expenses: Expense[];
  incomes: Income[];
  recurringRules: RecurringRule[];
  billReminders: BillReminder[];
  diagnostics?: StorageDiagnostics | null;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onUpdateBudgets: (budgets: BudgetConfig) => void;
  onAddCategory: (cat: { name: string; icon: string; color: string; monthlyBudget: number }) => void;
  onUpdateCategory: (
    id: string,
    updates: { name: string; icon: string; color: string; monthlyBudget: number }
  ) => void;
  onDeleteCategory: (id: string) => void;
  onAddFamilyMember: (member: Omit<FamilyMember, 'id'>) => void;
  onDeleteFamilyMember: (id: string) => void;
  onRestoreBackup: (payload: BackupPayload, mode: 'replace' | 'merge') => void;
  onResetAllData: () => void;
  onLoadSampleData: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  budgets,
  categories,
  familyMembers,
  expenses,
  incomes,
  recurringRules,
  billReminders,
  diagnostics,
  onUpdateSettings,
  onUpdateBudgets,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onAddFamilyMember,
  onDeleteFamilyMember,
  onRestoreBackup,
  onResetAllData,
  onLoadSampleData,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('ShoppingBasket');
  const [catColor, setCatColor] = useState(CATEGORY_COLOR_SWATCHES[0]);
  const [catBudget, setCatBudget] = useState('0');
  const [catError, setCatError] = useState<string | null>(null);

  // Family member modal state
  const [famModalOpen, setFamModalOpen] = useState(false);
  const [famName, setFamName] = useState('');
  const [famEmail, setFamEmail] = useState('');
  const [famRole, setFamRole] = useState<FamilyRole>('Member');
  const [famCanViewAll, setFamCanViewAll] = useState(true);

  // Security PIN modal state
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  // Restore / Reset modal state
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  const usageByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of expenses) counts.set(e.categoryId, (counts.get(e.categoryId) ?? 0) + 1);
    return counts;
  }, [expenses]);

  const openAddCategoryModal = () => {
    setEditingCategory(null);
    setCatName('');
    setCatIcon('ShoppingBag');
    setCatColor(CATEGORY_COLOR_SWATCHES[0]);
    setCatBudget('0');
    setCatError(null);
    setCatModalOpen(true);
  };

  const openEditCategoryModal = (cat: Category) => {
    setEditingCategory(cat);
    setCatName(cat.name);
    setCatIcon(cat.icon);
    setCatColor(cat.color);
    setCatBudget(String(cat.monthlyBudget ?? 0));
    setCatError(null);
    setCatModalOpen(true);
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catName.trim();
    if (!trimmed) {
      setCatError('Please enter a category name.');
      return;
    }
    const budgetVal = Math.max(0, Number(catBudget) || 0);
    if (editingCategory) {
      onUpdateCategory(editingCategory.id, {
        name: trimmed,
        icon: catIcon,
        color: catColor,
        monthlyBudget: budgetVal,
      });
    } else {
      onAddCategory({
        name: trimmed,
        icon: catIcon,
        color: catColor,
        monthlyBudget: budgetVal,
      });
    }
    setCatModalOpen(false);
  };

  const handleSaveFamilyMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!famName.trim()) return;
    const color =
      CATEGORY_COLOR_SWATCHES[familyMembers.length % CATEGORY_COLOR_SWATCHES.length];
    onAddFamilyMember({
      name: famName.trim(),
      email: famEmail.trim(),
      role: famRole,
      color,
      canViewAll: famCanViewAll,
    });
    setFamName('');
    setFamEmail('');
    setFamModalOpen(false);
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    if (!/^\d{4}$/.test(newPin)) {
      setPinError('PIN must be exactly 4 digits (0–9).');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('PIN entries do not match.');
      return;
    }
    const hashed = await hashPin(newPin);
    onUpdateSettings({ pinHash: hashed });
    setNewPin('');
    setConfirmPin('');
    setPinModalOpen(false);
    onNotify('success', '4-digit App Lock PIN enabled.');
  };

  const handleDownloadBackup = () => {
    const payload = createBackupPayload({
      settings,
      budgets,
      categories,
      familyMembers,
      expenses,
      incomes,
      recurringRules,
      billReminders,
    });
    downloadJSONBackup(payload);
    onNotify('success', 'Complete HISABBOOK AI JSON backup downloaded.');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = validateBackupPayload(parsed);
        if (!res.valid || !res.payload) {
          onNotify('error', res.error ?? 'Invalid backup file.');
          return;
        }
        setPendingBackup(res.payload);
      } catch {
        onNotify('error', 'Could not parse JSON backup file.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportAll = (format: 'excel' | 'csv') => {
    const sortedExp = sortExpensesByDateDesc(expenses);
    const sortedInc = sortIncomesByDateDesc(incomes);
    const totalExp = sumExpenses(sortedExp);
    const totalInc = sumIncomes(sortedInc);
    const payload = {
      reportTitle: 'Complete Financial Ledger',
      dateRangeLabel: `All Records as of ${formatIndianDate(getTodayISO())}`,
      totalIncome: totalInc,
      totalAmount: totalExp,
      netBalance: Math.round((totalInc - totalExp) * 100) / 100,
      transactionCount: sortedExp.length,
      categorySummary: buildCategorySummary(sortedExp, categories),
      transactions: sortedExp,
      incomes: sortedInc,
      categories,
      familyMembers,
      currency: settings.currency,
    };
    if (format === 'excel') {
      exportReportToExcel(payload);
      onNotify('success', 'All records exported to 4-sheet Excel workbook.');
    } else {
      exportReportToCSV(payload);
      onNotify('success', 'All records exported to CSV.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Profile & Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Personal profile, family ledger, currency, language, budgets, categories, security, and
          backups
        </p>
      </div>

      {/* Personal Profile */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Personal Profile
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={settings.profileName}
              onChange={(e) => onUpdateSettings({ profileName: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Email (Optional)
            </label>
            <input
              type="email"
              value={settings.profileEmail}
              onChange={(e) => onUpdateSettings({ profileEmail: e.target.value })}
              placeholder="name@example.com"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Household / Family Group
            </label>
            <input
              type="text"
              value={settings.familyGroupName}
              onChange={(e) => onUpdateSettings({ familyGroupName: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </section>

      {/* Currency, Language & Appearance */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Dark / Light Theme
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose your preferred workspace appearance
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
            {(['light', 'dark'] as ThemeMode[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onUpdateSettings({ theme: t })}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md capitalize ${
                  settings.theme === t
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t === 'light' ? <Sun size={14} /> : <Moon size={14} />}
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Currency Settings
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Default INR (₹) with Indian numbering grouping
            </p>
          </div>
          <select
            value={settings.currency}
            onChange={(e) => onUpdateSettings({ currency: e.target.value as CurrencyCode })}
            className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 sm:w-56"
          >
            {Object.values(CURRENCIES).map((c) => (
              <option key={c.code} value={c.code}>
                {c.symbol} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              AI & Voice Language
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Preferred language for Voice Assistant and AI Financial Advisor
            </p>
          </div>
          <select
            value={settings.language}
            onChange={(e) => onUpdateSettings({ language: e.target.value as AppLanguage })}
            className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 sm:w-56"
          >
            {APP_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Budget Settings (Section 11) */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Budget Settings
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Set Overall Monthly, Weekly, and Custom Period budgets. Alerts trigger at 75%, 90%, and
            100% utilization.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Monthly Overall Budget ({settings.currency})
            </label>
            <input
              type="number"
              min="0"
              value={budgets.monthlyOverall}
              onChange={(e) =>
                onUpdateBudgets({
                  ...budgets,
                  monthlyOverall: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Weekly Overall Budget ({settings.currency})
            </label>
            <input
              type="number"
              min="0"
              value={budgets.weeklyOverall}
              onChange={(e) =>
                onUpdateBudgets({
                  ...budgets,
                  weeklyOverall: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Custom Period Budget */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={budgets.customPeriod.enabled}
              onChange={(e) =>
                onUpdateBudgets({
                  ...budgets,
                  customPeriod: { ...budgets.customPeriod, enabled: e.target.checked },
                })
              }
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            Enable Custom Period Budget (e.g., Festive, Vacation, Event)
          </label>

          {budgets.customPeriod.enabled && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                value={budgets.customPeriod.label}
                onChange={(e) =>
                  onUpdateBudgets({
                    ...budgets,
                    customPeriod: { ...budgets.customPeriod, label: e.target.value },
                  })
                }
                placeholder="Label"
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="date"
                value={budgets.customPeriod.startDate}
                onChange={(e) =>
                  onUpdateBudgets({
                    ...budgets,
                    customPeriod: { ...budgets.customPeriod, startDate: e.target.value },
                  })
                }
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
              <input
                type="date"
                value={budgets.customPeriod.endDate}
                onChange={(e) =>
                  onUpdateBudgets({
                    ...budgets,
                    customPeriod: { ...budgets.customPeriod, endDate: e.target.value },
                  })
                }
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
              <input
                type="number"
                min="0"
                value={budgets.customPeriod.limit}
                onChange={(e) =>
                  onUpdateBudgets({
                    ...budgets,
                    customPeriod: {
                      ...budgets.customPeriod,
                      limit: Math.max(0, Number(e.target.value) || 0),
                    },
                  })
                }
                placeholder="Limit"
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
          )}
        </div>
      </section>

      {/* Family Expense Management (Section 14) */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users size={16} className="text-teal-700 dark:text-teal-400" />
              Family Group — {settings.familyGroupName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Assign expenses & income to family members with role-based privacy permissions
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFamModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
          >
            <UserPlus size={14} />
            Add Member
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {familyMembers.map((member) => (
            <div key={member.id} className="px-5 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
                  style={{ backgroundColor: member.color }}
                >
                  {member.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {member.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Role: {member.role} · {member.canViewAll ? 'Can view combined family ledger' : 'Private own entries only'}
                    {member.email ? ` · ${member.email}` : ''}
                  </p>
                </div>
              </div>
              {member.id !== 'fam-self' && (
                <button
                  type="button"
                  onClick={() => onDeleteFamilyMember(member.id)}
                  aria-label={`Remove ${member.name}`}
                  className="p-2 text-slate-400 hover:text-rose-600 rounded-lg"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Category & Per-Category Budget Management */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Categories & Category Budgets ({categories.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Edit name, icon, color, or monthly budget per category
            </p>
          </div>
          <button
            type="button"
            onClick={openAddCategoryModal}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
          >
            <Plus size={14} />
            Add Category
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-slate-100 dark:bg-slate-800">
          {categories.map((cat) => {
            const txCount = usageByCategory.get(cat.id) ?? 0;
            const canDelete = txCount === 0 && categories.length > 1;
            return (
              <div
                key={cat.id}
                className="bg-white dark:bg-slate-900 px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${cat.color}1A` }}
                  >
                    <CategoryIcon name={cat.icon} size={15} color={cat.color} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {cat.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {txCount} tx
                      {cat.monthlyBudget > 0
                        ? ` · Budget: ${formatCurrency(cat.monthlyBudget, settings.currency)}`
                        : ' · No budget'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditCategoryModal(cat)}
                    aria-label={`Edit ${cat.name}`}
                    className="p-2 text-slate-500 hover:text-teal-700 dark:hover:text-teal-400 rounded-lg"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={!canDelete}
                    onClick={() => onDeleteCategory(cat.id)}
                    aria-label={`Delete ${cat.name}`}
                    className={`p-2 rounded-lg ${
                      canDelete
                        ? 'text-slate-500 hover:text-rose-600'
                        : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                    }`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Notifications & App Security (Sections 17 & 19) */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
        <div className="p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Notification Settings
          </h2>
          <div className="space-y-2.5 text-sm">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">
                Budget utilization alerts (75%, 90%, 100% exceeded)
              </span>
              <input
                type="checkbox"
                checked={settings.budgetAlertsEnabled}
                onChange={(e) => onUpdateSettings({ budgetAlertsEnabled: e.target.checked })}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">
                Upcoming bill due reminders
              </span>
              <input
                type="checkbox"
                checked={settings.billRemindersEnabled}
                onChange={(e) => onUpdateSettings({ billRemindersEnabled: e.target.checked })}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">
                Recurring transaction due notices
              </span>
              <input
                type="checkbox"
                checked={settings.recurringAlertsEnabled}
                onChange={(e) => onUpdateSettings({ recurringAlertsEnabled: e.target.checked })}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
            </label>
          </div>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck size={16} className="text-teal-700 dark:text-teal-400" />
              App Lock PIN Security
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {settings.pinHash
                ? 'Active: A 4-digit PIN is required to unlock HISABBOOK AI.'
                : 'Protect your financial ledger with an optional local 4-digit PIN.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setNewPin('');
                setConfirmPin('');
                setPinError(null);
                setPinModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Lock size={14} />
              {settings.pinHash ? 'Change PIN' : 'Enable PIN Lock'}
            </button>
            {settings.pinHash && (
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings({ pinHash: '' });
                  onNotify('info', 'App Lock PIN disabled.');
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400"
              >
                <Unlock size={14} />
                Remove
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Data Backup, Restore, Export All, Reset */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Data Backup & Restore
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Offline-first IndexedDB storage · Export or restore complete JSON backups
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <DatabaseBackup size={14} />
              Backup JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <Upload size={14} />
              Restore JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Export All Financial Data
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {expenses.length} expenses · {incomes.length} income entries
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportAll('excel')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <FileSpreadsheet size={14} className="text-emerald-600" />
              4-Sheet Excel
            </button>
            <button
              type="button"
              onClick={() => handleExportAll('csv')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <Download size={14} className="text-teal-700" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Reset Application Data & Optional Demo Dataset
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Start fresh anytime or optionally populate temporary demo records for testing reports
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <RefreshCw size={14} />
              Load Demo Dataset
            </button>
            <button
              type="button"
              onClick={() => {
                setResetConfirmText('');
                setResetModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400"
            >
              <Trash2 size={14} />
              Reset Data
            </button>
          </div>
        </div>

        {diagnostics && (
          <div className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Structured Storage & Cloud Migration Readiness
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Non-destructive schema upgrades preserve all existing records across updates
                </p>
              </div>
              <span className="text-xs font-mono text-teal-700 dark:text-teal-400">
                Schema v{diagnostics.schemaVersion} ·{' '}
                {diagnostics.driver === 'supabase' ? 'Supabase Cloud' : 'IndexedDB Offline'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">Expense Records</p>
                <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {diagnostics.recordCounts.expenses}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">Income Records</p>
                <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {diagnostics.recordCounts.incomes}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">Cloud Sync</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {diagnostics.supabaseConfigured ? 'Connected' : 'Supabase Ready'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">Migrations Applied</p>
                <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {diagnostics.migrationCount}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Android App, Personal APK & Google Play Store */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Smartphone size={16} className="text-teal-700 dark:text-teal-400" />
              Android App, Personal APK &amp; Google Play Store
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Install directly on Android right now or package into a signed <code>.apk</code> &amp;{' '}
              <code>.aab</code> for Play Store
            </p>
          </div>
          <PWAInstallButton />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Android Package &amp; Play Store Config
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              Package ID: <code className="font-mono text-teal-700 dark:text-teal-400">com.hisabbook.ai</code>
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              Manifest, maskable 512px icon, offline service worker, Bubblewrap TWA &amp; Capacitor configs are ready.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Play Store Privacy Policy URL
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                {typeof window !== 'undefined' ? `${window.location.origin}/privacy` : '/privacy'}
              </code>
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/privacy`;
                  void navigator.clipboard?.writeText(url);
                  onNotify('success', 'Privacy Policy URL copied for Google Play Console.');
                }}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 shrink-0"
              >
                <Copy size={12} />
                Copy
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Use PWABuilder (<code>pwabuilder.com</code>) with your live HTTPS URL to download both{' '}
              <code>app-release-signed.apk</code> (personal) and <code>app-release-bundle.aab</code> (Play Store).
            </p>
          </div>
        </div>
      </section>

      {/* About Application */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2">
        <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
          <Info size={16} className="text-teal-700 dark:text-teal-400" />
          <h2 className="text-base font-semibold">About HISABBOOK AI</h2>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          HISABBOOK AI — &ldquo;Every Rupee Accounted For.&rdquo; Offline-first smart personal &
          family finance application combining Hindi/English/Hinglish voice entry, multimodal JPG/PNG/PDF
          bill OCR scanning, budget threshold monitoring, recurring schedules, and grounded AI
          financial insights.
        </p>
      </section>

      {/* Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCategory ? 'Edit Category' : 'Add Custom Category'}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          {catError && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300">
              {catError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Category Name *
              </label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Monthly Budget ({settings.currency})
              </label>
              <input
                type="number"
                min="0"
                value={catBudget}
                onChange={(e) => setCatBudget(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Icon
            </label>
            <div className="grid grid-cols-8 gap-1.5 max-h-36 overflow-y-auto p-1">
              {AVAILABLE_CATEGORY_ICONS.map((iconKey) => (
                <button
                  key={iconKey}
                  type="button"
                  onClick={() => setCatIcon(iconKey)}
                  className={`h-9 rounded-lg flex items-center justify-center border ${
                    catIcon === iconKey
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <CategoryIcon name={iconKey} size={15} color={catIcon === iconKey ? catColor : undefined} />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Color
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setCatColor(swatch)}
                  className={`w-6 h-6 rounded-full ${
                    catColor === swatch ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="h-9 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 text-xs font-semibold rounded-lg bg-teal-700 text-white"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Family Member Modal */}
      <Modal
        open={famModalOpen}
        onClose={() => setFamModalOpen(false)}
        title="Add Family Member"
        subtitle="Assign transactions and filter reports by family member"
      >
        <form onSubmit={handleSaveFamilyMember} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Member Name *
            </label>
            <input
              type="text"
              required
              value={famName}
              onChange={(e) => setFamName(e.target.value)}
              placeholder="e.g., Rahul, Mom, Dad"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email (Optional)
              </label>
              <input
                type="email"
                value={famEmail}
                onChange={(e) => setFamEmail(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Role
              </label>
              <select
                value={famRole}
                onChange={(e) => setFamRole(e.target.value as FamilyRole)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="Admin">Admin</option>
                <option value="Member">Member</option>
                <option value="Viewer">Viewer</option>
              </select>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={famCanViewAll}
              onChange={(e) => setFamCanViewAll(e.target.checked)}
              className="rounded border-slate-300 text-teal-700"
            />
            Allow viewing combined family expenses
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setFamModalOpen(false)}
              className="h-9 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 text-xs font-semibold rounded-lg bg-teal-700 text-white"
            >
              Add Member
            </button>
          </div>
        </form>
      </Modal>

      {/* PIN Setup Modal */}
      <Modal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title="Configure 4-Digit App Lock PIN"
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={(e) => void handleSavePin(e)} className="space-y-4">
          {pinError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{pinError}</p>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Enter 4-Digit PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-center text-lg font-mono tracking-widest text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Confirm 4-Digit PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-center text-lg font-mono tracking-widest text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPinModalOpen(false)}
              className="h-9 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 text-xs font-semibold rounded-lg bg-teal-700 text-white"
            >
              Save PIN
            </button>
          </div>
        </form>
      </Modal>

      {/* Restore Backup Modal */}
      <Modal
        open={Boolean(pendingBackup)}
        onClose={() => setPendingBackup(null)}
        title="Restore HISABBOOK AI Backup"
      >
        {pendingBackup && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Backup contains {pendingBackup.expenses.length} expenses and{' '}
              {pendingBackup.incomes.length} income entries.
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onRestoreBackup(pendingBackup, 'merge');
                  setPendingBackup(null);
                }}
                className="w-full text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-600"
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Merge with existing data
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Adds missing records without creating duplicates.
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  onRestoreBackup(pendingBackup, 'replace');
                  setPendingBackup(null);
                }}
                className="w-full text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-rose-500"
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Replace all current data
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Overwrites current ledger with the backup snapshot.
                </p>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reset Confirmation Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset All Application Data"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-300">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>
              All expenses, income records, recurring rules, and reminders will be permanently
              cleared.
            </span>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Type <span className="font-mono font-bold">RESET</span> to confirm
            </label>
            <input
              type="text"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="RESET"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetModalOpen(false)}
              className="h-9 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={resetConfirmText.trim().toUpperCase() !== 'RESET'}
              onClick={() => {
                onResetAllData();
                setResetModalOpen(false);
              }}
              className="h-9 px-4 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white"
            >
              Confirm Reset
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
