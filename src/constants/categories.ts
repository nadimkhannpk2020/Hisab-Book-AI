import {
  AppLanguage,
  BillReminderType,
  Category,
  CurrencyCode,
  CurrencyConfig,
  FamilyMember,
  IncomeCategory,
  PaymentMethod,
} from '../types/expense';

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee (INR)', locale: 'en-IN' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar (USD)', locale: 'en-US' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro (EUR)', locale: 'de-DE' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound (GBP)', locale: 'en-GB' },
  AED: { code: 'AED', symbol: 'AED ', name: 'UAE Dirham (AED)', locale: 'en-AE' },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar (SGD)', locale: 'en-SG' },
};

export const APP_LANGUAGES: { code: AppLanguage; label: string; speechLocale: string }[] = [
  { code: 'English', label: 'English (India)', speechLocale: 'en-IN' },
  { code: 'Hindi', label: 'हिन्दी (Hindi)', speechLocale: 'hi-IN' },
  { code: 'Hinglish', label: 'Hinglish (Hindi + English)', speechLocale: 'en-IN' },
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Cash',
  'Debit Card',
  'Credit Card',
  'Bank Transfer',
  'Other',
];

export const PAYMENT_METHOD_COLORS: Record<PaymentMethod, string> = {
  UPI: '#0F766E',
  Cash: '#D97706',
  'Debit Card': '#2563EB',
  'Credit Card': '#7C3AED',
  'Bank Transfer': '#0891B2',
  Other: '#64748B',
};

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salary',
  'Business Income',
  'Freelancing',
  'Rent Income',
  'Interest',
  'Investment Returns',
  'Other Income',
];

export const BILL_REMINDER_TYPES: { type: BillReminderType; defaultCategoryId: string }[] = [
  { type: 'Electricity', defaultCategoryId: 'cat-electricity' },
  { type: 'Water', defaultCategoryId: 'cat-water' },
  { type: 'Mobile', defaultCategoryId: 'cat-mobile' },
  { type: 'Internet', defaultCategoryId: 'cat-internet' },
  { type: 'Rent', defaultCategoryId: 'cat-rent' },
  { type: 'Insurance', defaultCategoryId: 'cat-insurance' },
  { type: 'EMI', defaultCategoryId: 'cat-emi' },
  { type: 'Other Bills', defaultCategoryId: 'cat-other' },
];

export const AVAILABLE_CATEGORY_ICONS = [
  'ShoppingBasket',
  'Milk',
  'Carrot',
  'Apple',
  'Fuel',
  'Zap',
  'Droplets',
  'Smartphone',
  'Wifi',
  'Flame',
  'Home',
  'HeartPulse',
  'GraduationCap',
  'Bus',
  'ShoppingBag',
  'Film',
  'Utensils',
  'Plane',
  'Wrench',
  'Package',
  'Sparkles',
  'Shield',
  'Landmark',
  'Coffee',
  'Gift',
  'Briefcase',
  'Baby',
  'Dumbbell',
  'BookOpen',
  'Wallet',
  'Shirt',
  'Pill',
] as const;

export const CATEGORY_COLOR_SWATCHES = [
  '#0F766E',
  '#0D9488',
  '#15803D',
  '#65A30D',
  '#CA8A04',
  '#D97706',
  '#EA580C',
  '#DC2626',
  '#BE123C',
  '#0284C7',
  '#2563EB',
  '#4F46E5',
  '#7C3AED',
  '#9333EA',
  '#0891B2',
  '#475569',
];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-grocery', name: 'Grocery / किराना', icon: 'ShoppingBasket', color: '#0F766E', monthlyBudget: 8000, isDefault: true },
  { id: 'cat-milk', name: 'Milk / दूध', icon: 'Milk', color: '#0284C7', monthlyBudget: 2500, isDefault: true },
  { id: 'cat-vegetables', name: 'Vegetables / सब्जियां', icon: 'Carrot', color: '#15803D', monthlyBudget: 2500, isDefault: true },
  { id: 'cat-fruits', name: 'Fruits / फल', icon: 'Apple', color: '#EA580C', monthlyBudget: 1500, isDefault: true },
  { id: 'cat-petrol', name: 'Petrol', icon: 'Fuel', color: '#D97706', monthlyBudget: 3500, isDefault: true },
  { id: 'cat-diesel', name: 'Diesel', icon: 'Fuel', color: '#B45309', monthlyBudget: 0, isDefault: true },
  { id: 'cat-electricity', name: 'Electricity', icon: 'Zap', color: '#CA8A04', monthlyBudget: 3000, isDefault: true },
  { id: 'cat-water', name: 'Water Bill', icon: 'Droplets', color: '#0891B2', monthlyBudget: 800, isDefault: true },
  { id: 'cat-mobile', name: 'Mobile Recharge', icon: 'Smartphone', color: '#2563EB', monthlyBudget: 1000, isDefault: true },
  { id: 'cat-internet', name: 'Internet', icon: 'Wifi', color: '#4F46E5', monthlyBudget: 1200, isDefault: true },
  { id: 'cat-gas', name: 'Gas Cylinder', icon: 'Flame', color: '#DC2626', monthlyBudget: 1100, isDefault: true },
  { id: 'cat-rent', name: 'House Rent', icon: 'Home', color: '#334155', monthlyBudget: 18000, isDefault: true },
  { id: 'cat-medical', name: 'Medical', icon: 'HeartPulse', color: '#BE123C', monthlyBudget: 2500, isDefault: true },
  { id: 'cat-education', name: 'Education', icon: 'GraduationCap', color: '#7C3AED', monthlyBudget: 4000, isDefault: true },
  { id: 'cat-transport', name: 'Transportation', icon: 'Bus', color: '#0369A1', monthlyBudget: 1500, isDefault: true },
  { id: 'cat-shopping', name: 'Shopping', icon: 'ShoppingBag', color: '#9333EA', monthlyBudget: 3000, isDefault: true },
  { id: 'cat-entertainment', name: 'Entertainment', icon: 'Film', color: '#C026D3', monthlyBudget: 1500, isDefault: true },
  { id: 'cat-restaurant', name: 'Restaurant', icon: 'Utensils', color: '#D97706', monthlyBudget: 2500, isDefault: true },
  { id: 'cat-travel', name: 'Travel', icon: 'Plane', color: '#0D9488', monthlyBudget: 0, isDefault: true },
  { id: 'cat-maintenance', name: 'Household Maintenance', icon: 'Wrench', color: '#64748B', monthlyBudget: 2000, isDefault: true },
  { id: 'cat-personal', name: 'Personal Care', icon: 'Sparkles', color: '#DB2777', monthlyBudget: 1500, isDefault: true },
  { id: 'cat-insurance', name: 'Insurance', icon: 'Shield', color: '#0F766E', monthlyBudget: 3000, isDefault: true },
  { id: 'cat-emi', name: 'EMI / Loan', icon: 'Landmark', color: '#475569', monthlyBudget: 8000, isDefault: true },
  { id: 'cat-other', name: 'Other Expenses', icon: 'Package', color: '#64748B', monthlyBudget: 2000, isDefault: true },
];

export const DEFAULT_FAMILY_MEMBERS: FamilyMember[] = [
  {
    id: 'fam-self',
    name: 'Self (Primary)',
    role: 'Admin',
    email: '',
    color: '#0F766E',
    canViewAll: true,
  },
];

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const QUARTERS = [
  { quarter: 1 as const, label: 'Q1 (Jan – Mar)', shortLabel: 'Q1', startMonth: 0, endMonth: 2 },
  { quarter: 2 as const, label: 'Q2 (Apr – Jun)', shortLabel: 'Q2', startMonth: 3, endMonth: 5 },
  { quarter: 3 as const, label: 'Q3 (Jul – Sep)', shortLabel: 'Q3', startMonth: 6, endMonth: 8 },
  { quarter: 4 as const, label: 'Q4 (Oct – Dec)', shortLabel: 'Q4', startMonth: 9, endMonth: 11 },
];

export const HALF_YEARS = [
  { half: 1 as const, label: 'H1 (Jan – Jun)', shortLabel: 'H1', startMonth: 0, endMonth: 5 },
  { half: 2 as const, label: 'H2 (Jul – Dec)', shortLabel: 'H2', startMonth: 6, endMonth: 11 },
];
