import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  FileText,
  History,
  Home,
  Lock,
  Moon,
  Paperclip,
  Pencil,
  Plus,
  Settings,
  Sun,
  Trash2,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import { LedgerProvider, useLedger } from './context/LedgerContext';
import { createUuid } from './core/utils/id';
import { authModule } from './modules/auth/authModule';
import { getBillAttachment } from './services/storage';
import {
  AddMode,
  BackupPayload,
  BillAttachment,
  BillReminder,
  Expense,
  FamilyMember,
  Income,
  IncomeCategory,
  NavigationTab,
  PaymentMethod,
  RecurringRule,
  ReportPeriodType,
} from './types/expense';
import { formatCurrency, formatIndianDate, formatLongDate } from './utils/formatters';
import { AddExpenseView } from './components/AddExpenseView';
import { CategoryIcon } from './components/CategoryIcon';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { Modal } from './components/Modal';
import { ExternalReportTrigger, ReportsView } from './components/ReportsView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { ToastContainer, ToastMessage } from './components/Toast';

const NAV_ITEMS: { id: NavigationTab; label: string; shortLabel: string; icon: React.ElementType }[] = [
  { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
  { id: 'transactions', label: 'Transactions', shortLabel: 'Transactions', icon: History },
  { id: 'add', label: 'Add (+)', shortLabel: 'Add', icon: Plus },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Profile / Settings', shortLabel: 'Profile', icon: Settings },
];

const SECTION_TITLES: Record<NavigationTab, string> = {
  home: 'Home Dashboard',
  transactions: 'Transactions & Bills',
  add: 'Add Entry & AI Capture',
  reports: 'Reports & AI Analytics',
  settings: 'Profile & Settings',
};

function HisabbookShell() {
  const {
    hydrated,
    diagnostics,
    expenses,
    incomes,
    categories,
    budgets,
    recurringRules,
    billReminders,
    familyMembers,
    settings,
    saveExpense,
    saveMultipleExpenses,
    deleteExpense,
    saveIncome,
    deleteIncome,
    addCategory,
    updateCategory,
    deleteCategory,
    addRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    postRecurringRuleNow,
    addBillReminder,
    markBillReminderPaid,
    deleteBillReminder,
    addFamilyMember,
    deleteFamilyMember,
    updateSettings,
    updateBudgets,
    restoreBackup,
    resetAllData,
    loadOptionalDemoData,
  } = useLedger();

  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [activeTab, setActiveTab] = useState<NavigationTab>('home');
  const [addMode, setAddMode] = useState<AddMode>('expense');

  // PIN Lock state managed via authModule
  const [unlocked, setUnlocked] = useState(true);
  const [pinCheckedOnInit, setPinCheckedOnInit] = useState(false);
  const [pinEntry, setPinEntry] = useState('');
  const [pinWrong, setPinWrong] = useState(false);

  // Modal & drilldown state
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [inspectedExpense, setInspectedExpense] = useState<Expense | null>(null);
  const [inspectedIncome, setInspectedIncome] = useState<Income | null>(null);
  const [loadedAttachment, setLoadedAttachment] = useState<BillAttachment | null>(null);
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<Expense | null>(null);
  const [deleteIncomeTarget, setDeleteIncomeTarget] = useState<Income | null>(null);
  const [reportCategoryDrilldown, setReportCategoryDrilldown] = useState<string | null>(null);
  const [externalReportTrigger, setExternalReportTrigger] =
    useState<ExternalReportTrigger | null>(null);
  const [historySearchSeed, setHistorySearchSeed] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = createUuid();
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Online / Offline listeners
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Handle Android / PWA Launcher Shortcuts (?action=add-expense|scan-bill|voice-entry)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'add-expense') {
      setAddMode('expense');
      setActiveTab('add');
    } else if (action === 'scan-bill') {
      setAddMode('scan');
      setActiveTab('add');
    } else if (action === 'voice-entry') {
      setAddMode('voice');
      setActiveTab('add');
    }
  }, []);

  // Lock screen check once hydrated
  useEffect(() => {
    if (!hydrated || pinCheckedOnInit) return;
    const session = authModule.getSession(settings);
    if (session.lockedByPin) {
      setUnlocked(false);
    }
    setPinCheckedOnInit(true);
  }, [hydrated, pinCheckedOnInit, settings]);

  // Sync dark mode class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  // Load original bill attachment when inspecting an expense with attachmentId
  useEffect(() => {
    let active = true;
    if (!inspectedExpense?.attachmentId) {
      setLoadedAttachment(null);
      return;
    }
    getBillAttachment(inspectedExpense.attachmentId).then((att) => {
      if (active) setLoadedAttachment(att);
    });
    return () => {
      active = false;
    };
  }, [inspectedExpense]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const memberMap = useMemo(() => new Map(familyMembers.map((m) => [m.id, m])), [familyMembers]);

  const handleNavigate = (tab: NavigationTab) => {
    if (tab !== 'add') {
      setEditingExpense(null);
      setEditingIncome(null);
    }
    if (tab !== 'reports') {
      setReportCategoryDrilldown(null);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleOpenAddMode = (mode: AddMode) => {
    setEditingExpense(null);
    setEditingIncome(null);
    setAddMode(mode);
    setActiveTab('add');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // Expense handlers wired to Expense Module
  const handleSaveExpense = (
    data: {
      title: string;
      amount: number;
      categoryId: string;
      date: string;
      paymentMethod: PaymentMethod;
      notes: string;
      familyMemberId?: string;
      billNumber?: string;
      attachmentId?: string;
    },
    editingId?: string
  ) => {
    void saveExpense(data, editingId)
      .then(() => {
        if (editingId) {
          setEditingExpense(null);
          setActiveTab('transactions');
          notify('success', `Updated "${data.title}".`);
        } else {
          notify(
            'success',
            `Saved "${data.title}" — ${formatCurrency(data.amount, settings.currency)} (${formatIndianDate(data.date)}).`
          );
        }
      })
      .catch((err) => {
        notify('error', err instanceof Error ? err.message : 'Unable to save expense.');
      });
  };

  const handleSaveMultipleExpenses = (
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
  ) => {
    void saveMultipleExpenses(entries)
      .then((created) => {
        notify(
          'success',
          `Saved ${created.length} categorized ${created.length === 1 ? 'entry' : 'entries'} from scanned bill.`
        );
        setActiveTab('transactions');
      })
      .catch((err) => {
        notify('error', err instanceof Error ? err.message : 'Unable to save scanned bill items.');
      });
  };

  const handleDeleteExpense = () => {
    if (!deleteExpenseTarget) return;
    const target = deleteExpenseTarget;
    setDeleteExpenseTarget(null);
    if (inspectedExpense?.id === target.id) setInspectedExpense(null);
    void deleteExpense(target.id).then(() => {
      notify('info', `Deleted "${target.title}".`);
    });
  };

  // Income handlers wired to Income Module
  const handleSaveIncome = (
    data: {
      title: string;
      amount: number;
      category: IncomeCategory;
      date: string;
      paymentMethod: PaymentMethod;
      notes: string;
      familyMemberId?: string;
    },
    editingId?: string
  ) => {
    void saveIncome(data, editingId)
      .then(() => {
        if (editingId) {
          setEditingIncome(null);
          setActiveTab('transactions');
          notify('success', `Updated income "${data.title}".`);
        } else {
          notify(
            'success',
            `Recorded income "${data.title}" — +${formatCurrency(data.amount, settings.currency)}.`
          );
        }
      })
      .catch((err) => {
        notify('error', err instanceof Error ? err.message : 'Unable to save income.');
      });
  };

  const handleDeleteIncome = () => {
    if (!deleteIncomeTarget) return;
    const target = deleteIncomeTarget;
    setDeleteIncomeTarget(null);
    if (inspectedIncome?.id === target.id) setInspectedIncome(null);
    void deleteIncome(target.id).then(() => {
      notify('info', `Deleted income "${target.title}".`);
    });
  };

  // Recurring & Reminders handlers wired to Transaction Module
  const handleAddRecurring = (rule: Omit<RecurringRule, 'id'>) => {
    void addRecurringRule(rule).then(() => {
      notify('success', `Recurring rule "${rule.title}" saved.`);
    });
  };

  const handleToggleRecurring = (id: string) => {
    void toggleRecurringRule(id);
  };

  const handleDeleteRecurring = (id: string) => {
    void deleteRecurringRule(id).then(() => {
      notify('info', 'Recurring rule deleted.');
    });
  };

  const handlePostRecurringNow = (rule: RecurringRule) => {
    void postRecurringRuleNow(rule).then((res) => {
      if (res.alreadyPosted) {
        notify(
          'error',
          `"${rule.title}" was already posted for ${formatIndianDate(rule.nextDueDate)}.`
        );
        return;
      }
      notify(
        'success',
        `Posted "${rule.title}". Next scheduled due date: ${formatIndianDate(res.nextDueDate || rule.nextDueDate)}.`
      );
    });
  };

  const handleAddReminder = (rem: Omit<BillReminder, 'id'>) => {
    void addBillReminder(rem).then(() => {
      notify('success', `Bill reminder "${rem.title}" added.`);
    });
  };

  const handleMarkReminderPaid = (rem: BillReminder, recordExpense: boolean) => {
    void markBillReminderPaid(rem, recordExpense).then((res) => {
      if (recordExpense) {
        notify(
          'success',
          `Recorded payment for "${rem.title}" — ${formatCurrency(rem.amount, settings.currency)}.`
        );
      }
      if (res.shiftedNextDueDate) {
        notify(
          'info',
          `Monthly reminder shifted to next due date: ${formatIndianDate(res.shiftedNextDueDate)}.`
        );
      }
    });
  };

  const handleDeleteReminder = (id: string) => {
    void deleteBillReminder(id).then(() => {
      notify('info', 'Bill reminder removed.');
    });
  };

  // Voice Report / Search triggers
  const handleVoiceReportAction = (action: {
    period?: ReportPeriodType;
    month?: number;
    year?: number;
    quarter?: number;
    categoryId?: string;
    exportFormat?: 'pdf' | 'excel' | 'csv' | 'png' | 'jpeg';
  }) => {
    setExternalReportTrigger({ ...action, nonce: Date.now() });
    setActiveTab('reports');
  };

  const handleVoiceSearch = (query: string) => {
    setHistorySearchSeed(query);
    setActiveTab('transactions');
  };

  // Category / Family / Backup handlers
  const handleAddCategory = (cat: {
    name: string;
    icon: string;
    color: string;
    monthlyBudget: number;
  }) => {
    void addCategory(cat).then(() => {
      notify('success', `Category "${cat.name}" created.`);
    });
  };

  const handleUpdateCategory = (
    id: string,
    updates: { name: string; icon: string; color: string; monthlyBudget: number }
  ) => {
    void updateCategory(id, updates).then(() => {
      notify('success', `Category "${updates.name}" updated.`);
    });
  };

  const handleDeleteCategory = (id: string) => {
    void deleteCategory(id).then((res) => {
      if (!res.ok) {
        notify('error', res.error || 'Cannot delete category.');
        return;
      }
      notify('info', 'Unused category removed.');
    });
  };

  const handleAddFamilyMember = (member: Omit<FamilyMember, 'id'>) => {
    void addFamilyMember(member).then(() => {
      notify('success', `Added "${member.name}" to ${settings.familyGroupName}.`);
    });
  };

  const handleDeleteFamilyMember = (id: string) => {
    void deleteFamilyMember(id)
      .then(() => {
        notify('info', 'Family member removed.');
      })
      .catch((err) => {
        notify('error', err instanceof Error ? err.message : 'Unable to remove member.');
      });
  };

  const handleRestoreBackup = (payload: BackupPayload, mode: 'replace' | 'merge') => {
    void restoreBackup(payload, mode).then(() => {
      if (mode === 'replace') {
        notify(
          'success',
          `Restored ${payload.expenses.length} expenses and ${payload.incomes.length} income entries.`
        );
      } else {
        notify('success', 'Backup merged into your existing ledger.');
      }
    });
  };

  const handleResetAllData = () => {
    void resetAllData().then(() => {
      notify('info', 'All financial records cleared.');
    });
  };

  const handleLoadSampleData = () => {
    void loadOptionalDemoData().then(() => {
      notify('success', 'Loaded optional demo dataset. Clear anytime in Settings.');
    });
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await authModule.verifyPin(pinEntry, settings.pinHash);
    if (ok) {
      setUnlocked(true);
      setPinEntry('');
      setPinWrong(false);
    } else {
      setPinWrong(true);
      setPinEntry('');
    }
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#0B1120] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <div className="h-6 w-44 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-24 w-full rounded-xl bg-slate-200/80 dark:bg-slate-800/80 animate-pulse" />
        </div>
      </div>
    );
  }

  // PIN Lock Gate
  if (!unlocked && settings.pinHash) {
    return (
      <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#0B1120] flex items-center justify-center p-4">
        <form
          onSubmit={(e) => void handleVerifyPin(e)}
          className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 text-center"
        >
          <div className="w-12 h-12 mx-auto rounded-xl bg-teal-700 text-white flex items-center justify-center">
            <Lock size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">HISABBOOK AI</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Enter your 4-digit PIN to unlock your ledger
            </p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={pinEntry}
            onChange={(e) => {
              setPinWrong(false);
              setPinEntry(e.target.value.replace(/\D/g, '').slice(0, 4));
            }}
            placeholder="••••"
            className="w-full h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-center text-2xl font-mono tracking-[0.5em] text-slate-900 dark:text-slate-100"
          />
          {pinWrong && (
            <p className="text-xs text-rose-600 dark:text-rose-400">Incorrect PIN. Try again.</p>
          )}
          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
          >
            Unlock
          </button>
        </form>
      </div>
    );
  }

  const inspectedCategory = inspectedExpense
    ? categoryMap.get(inspectedExpense.categoryId)
    : undefined;

  return (
    <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30 no-print">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <span className="w-8 h-8 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
            <BookOpen size={17} strokeWidth={2.2} />
          </span>
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
            HISABBOOK AI
          </span>
        </div>

        <nav aria-label="Main Navigation" className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <button
            type="button"
            onClick={() =>
              void updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <span>{settings.theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            {settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="lg:hidden w-7 h-7 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
              <BookOpen size={15} strokeWidth={2.2} />
            </span>
            <span className="lg:hidden font-display text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
              HISABBOOK AI
            </span>
            <div className="hidden lg:flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <span>HISABBOOK AI</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {SECTION_TITLES[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() =>
                void updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
              }
              aria-label="Toggle Light or Dark theme"
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300"
            >
              {settings.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {activeTab !== 'add' && (
              <button
                type="button"
                onClick={() => handleOpenAddMode('expense')}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0"
              >
                <Plus size={15} />
                Quick Add
              </button>
            )}
          </div>
        </header>

        {/* Genuine Offline Banner */}
        {isOffline && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 no-print">
            <WifiOff size={14} />
            <span>
              Offline Mode: Expense entry, history, budgets, and reports work offline. AI Voice &
              Bill OCR resume automatically when reconnected.
            </span>
          </div>
        )}

        {/* Active Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12">
          {activeTab === 'home' && (
            <DashboardView
              expenses={expenses}
              incomes={incomes}
              categories={categories}
              budgets={budgets}
              billReminders={billReminders}
              familyMembers={familyMembers}
              currency={settings.currency}
              language={settings.language}
              budgetAlertsEnabled={settings.budgetAlertsEnabled}
              billRemindersEnabled={settings.billRemindersEnabled}
              isDark={settings.theme === 'dark'}
              onNavigate={handleNavigate}
              onOpenAddMode={handleOpenAddMode}
              onSelectCategoryForAnalysis={(catId) => {
                setReportCategoryDrilldown(catId);
                setActiveTab('reports');
              }}
              onInspectExpense={setInspectedExpense}
              onInspectIncome={setInspectedIncome}
              onLoadOptionalDemoData={handleLoadSampleData}
              onNotify={notify}
            />
          )}

          {activeTab === 'transactions' && (
            <HistoryView
              expenses={expenses}
              incomes={incomes}
              categories={categories}
              familyMembers={familyMembers}
              recurringRules={recurringRules}
              billReminders={billReminders}
              currency={settings.currency}
              initialSearchQuery={historySearchSeed}
              onOpenAddMode={handleOpenAddMode}
              onInspectExpense={setInspectedExpense}
              onInspectIncome={setInspectedIncome}
              onEditExpense={(exp) => {
                setEditingIncome(null);
                setEditingExpense(exp);
                setAddMode('expense');
                setActiveTab('add');
              }}
              onEditIncome={(inc) => {
                setEditingExpense(null);
                setEditingIncome(inc);
                setAddMode('income');
                setActiveTab('add');
              }}
              onRequestDeleteExpense={setDeleteExpenseTarget}
              onRequestDeleteIncome={setDeleteIncomeTarget}
              onAddRecurring={handleAddRecurring}
              onToggleRecurring={handleToggleRecurring}
              onDeleteRecurring={handleDeleteRecurring}
              onPostRecurringNow={handlePostRecurringNow}
              onAddReminder={handleAddReminder}
              onMarkReminderPaid={handleMarkReminderPaid}
              onDeleteReminder={handleDeleteReminder}
            />
          )}

          {activeTab === 'add' && (
            <AddExpenseView
              mode={addMode}
              onModeChange={setAddMode}
              categories={categories}
              expenses={expenses}
              incomes={incomes}
              budgets={budgets}
              familyMembers={familyMembers}
              currency={settings.currency}
              language={settings.language}
              editingExpense={editingExpense}
              editingIncome={editingIncome}
              onSaveExpense={handleSaveExpense}
              onSaveMultipleExpenses={handleSaveMultipleExpenses}
              onSaveIncome={handleSaveIncome}
              onCancelEdit={() => {
                setEditingExpense(null);
                setEditingIncome(null);
                setActiveTab('transactions');
              }}
              onOpenManageCategories={() => handleNavigate('settings')}
              onExecuteReportAction={handleVoiceReportAction}
              onExecuteSearch={handleVoiceSearch}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              expenses={expenses}
              incomes={incomes}
              categories={categories}
              budgets={budgets}
              familyMembers={familyMembers}
              currency={settings.currency}
              language={settings.language}
              isDark={settings.theme === 'dark'}
              initialCategoryId={reportCategoryDrilldown}
              externalTrigger={externalReportTrigger}
              onInspectExpense={setInspectedExpense}
              onNotify={notify}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              budgets={budgets}
              categories={categories}
              familyMembers={familyMembers}
              expenses={expenses}
              incomes={incomes}
              recurringRules={recurringRules}
              billReminders={billReminders}
              diagnostics={diagnostics}
              onUpdateSettings={(partial) => void updateSettings(partial)}
              onUpdateBudgets={(next) => void updateBudgets(next)}
              onAddCategory={handleAddCategory}
              onUpdateCategory={handleUpdateCategory}
              onDeleteCategory={handleDeleteCategory}
              onAddFamilyMember={handleAddFamilyMember}
              onDeleteFamilyMember={handleDeleteFamilyMember}
              onRestoreBackup={handleRestoreBackup}
              onResetAllData={handleResetAllData}
              onLoadSampleData={handleLoadSampleData}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile & Tablet 5-Section Bottom Navigation Bar */}
      <nav
        aria-label="Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe no-print"
      >
        <div className="grid grid-cols-5 items-center h-15 max-w-xl mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isCenterAdd = item.id === 'add';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex flex-col items-center justify-center min-h-[48px] gap-0.5 transition-colors ${
                  active
                    ? 'text-teal-700 dark:text-teal-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isCenterAdd ? (
                  <span className="w-9 h-9 rounded-full bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shadow-sm">
                    <Plus size={20} strokeWidth={2.4} />
                  </span>
                ) : (
                  <>
                    <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
                    <span className="text-[10px] leading-none tracking-tight whitespace-nowrap">
                      {item.shortLabel}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Expense Details Modal (with Original Uploaded Bill Viewer) */}
      <Modal
        open={Boolean(inspectedExpense)}
        onClose={() => setInspectedExpense(null)}
        title="Expense Details"
        subtitle={inspectedExpense ? formatLongDate(inspectedExpense.date) : undefined}
        maxWidthClass="max-w-xl"
      >
        {inspectedExpense && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${inspectedCategory?.color ?? '#64748B'}1A` }}
                >
                  <CategoryIcon
                    name={inspectedCategory?.icon ?? 'Package'}
                    size={21}
                    color={inspectedCategory?.color ?? '#64748B'}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-50 break-words">
                    {inspectedExpense.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {inspectedCategory?.name ?? 'Other Expenses'}
                  </p>
                </div>
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                {formatCurrency(inspectedExpense.amount, settings.currency)}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Date</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                  {formatIndianDate(inspectedExpense.date)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Payment Method</dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {inspectedExpense.paymentMethod}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Family Member</dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {memberMap.get(inspectedExpense.familyMemberId || 'fam-self')?.name ?? 'Self'}
                </dd>
              </div>
              {inspectedExpense.billNumber && (
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Bill Number</dt>
                  <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                    {inspectedExpense.billNumber}
                  </dd>
                </div>
              )}
              <div className="col-span-2">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Description / Notes</dt>
                <dd className="mt-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {inspectedExpense.notes || 'No notes added.'}
                </dd>
              </div>
            </dl>

            {/* Attached Bill Preview */}
            {loadedAttachment && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Paperclip size={13} className="text-teal-700 dark:text-teal-400" />
                  Attached Original Bill: {loadedAttachment.fileName}
                </p>
                {loadedAttachment.mimeType.startsWith('image/') ? (
                  <img
                    src={loadedAttachment.dataUrl}
                    alt={loadedAttachment.fileName}
                    className="w-full max-h-72 object-contain rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                ) : (
                  <a
                    href={loadedAttachment.dataUrl}
                    download={loadedAttachment.fileName}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-teal-700 dark:text-teal-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <FileText size={15} />
                    Download Attached PDF ({loadedAttachment.fileName})
                  </a>
                )}
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setDeleteExpenseTarget(inspectedExpense)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400"
              >
                <Trash2 size={14} />
                Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = inspectedExpense;
                  setInspectedExpense(null);
                  setEditingIncome(null);
                  setEditingExpense(target);
                  setAddMode('expense');
                  setActiveTab('add');
                }}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold rounded-lg bg-teal-700 text-white"
              >
                <Pencil size={14} />
                Edit Expense
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Income Details Modal */}
      <Modal
        open={Boolean(inspectedIncome)}
        onClose={() => setInspectedIncome(null)}
        title="Income Details"
        subtitle={inspectedIncome ? formatLongDate(inspectedIncome.date) : undefined}
      >
        {inspectedIncome && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <TrendingUp size={21} />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    {inspectedIncome.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {inspectedIncome.category}
                  </p>
                </div>
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                +{formatCurrency(inspectedIncome.amount, settings.currency)}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Date</dt>
                <dd className="mt-0.5 font-mono">{formatIndianDate(inspectedIncome.date)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Payment Mode</dt>
                <dd className="mt-0.5">{inspectedIncome.paymentMethod}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Notes</dt>
                <dd className="mt-1 text-slate-700 dark:text-slate-300">
                  {inspectedIncome.notes || 'No notes added.'}
                </dd>
              </div>
            </dl>
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setDeleteIncomeTarget(inspectedIncome)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400"
              >
                <Trash2 size={14} />
                Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = inspectedIncome;
                  setInspectedIncome(null);
                  setEditingExpense(null);
                  setEditingIncome(target);
                  setAddMode('income');
                  setActiveTab('add');
                }}
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
              >
                <Pencil size={14} />
                Edit Income
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Expense Modal */}
      <Modal
        open={Boolean(deleteExpenseTarget)}
        onClose={() => setDeleteExpenseTarget(null)}
        title="Delete Expense"
        maxWidthClass="max-w-md"
      >
        {deleteExpenseTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Delete <strong>&ldquo;{deleteExpenseTarget.title}&rdquo;</strong> (
              {formatCurrency(deleteExpenseTarget.amount, settings.currency)})? All dashboards and
              reports will recalculate immediately.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteExpenseTarget(null)}
                className="h-9 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteExpense}
                className="h-9 px-4 text-xs font-semibold rounded-lg bg-rose-600 text-white"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Income Modal */}
      <Modal
        open={Boolean(deleteIncomeTarget)}
        onClose={() => setDeleteIncomeTarget(null)}
        title="Delete Income Record"
        maxWidthClass="max-w-md"
      >
        {deleteIncomeTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Delete income <strong>&ldquo;{deleteIncomeTarget.title}&rdquo;</strong> (
              {formatCurrency(deleteIncomeTarget.amount, settings.currency)})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteIncomeTarget(null)}
                className="h-9 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteIncome}
                className="h-9 px-4 text-xs font-semibold rounded-lg bg-rose-600 text-white"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function App() {
  return (
    <LedgerProvider>
      <HisabbookShell />
    </LedgerProvider>
  );
}
