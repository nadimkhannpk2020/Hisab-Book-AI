import {
  BillReminder,
  BudgetConfig,
  Expense,
  FamilyMember,
  Income,
  PaymentMethod,
  RecurringRule,
} from '../types/expense';
import { addDaysISO, getTodayISO, parseISODate, toISODate } from './formatters';

interface SeedExpenseTemplate {
  title: string;
  amount: number;
  categoryId: string;
  paymentMethod: PaymentMethod;
  notes: string;
  familyMemberId?: string;
}

export function generateSampleFamilyMembers(): FamilyMember[] {
  return [
    {
      id: 'fam-self',
      name: 'Self (Primary)',
      role: 'Admin',
      email: 'primary@family.local',
      color: '#0F766E',
      canViewAll: true,
    },
    {
      id: 'fam-spouse',
      name: 'Priya (Spouse)',
      role: 'Member',
      email: 'priya@family.local',
      color: '#2563EB',
      canViewAll: true,
    },
  ];
}

export function generateSampleBudgets(): BudgetConfig {
  const todayISO = getTodayISO();
  return {
    monthlyOverall: 55000,
    weeklyOverall: 14000,
    customPeriod: {
      enabled: false,
      label: 'Festive Season Budget',
      startDate: addDaysISO(todayISO, -15),
      endDate: addDaysISO(todayISO, 15),
      limit: 25000,
    },
  };
}

export function generateSampleExpenses(): Expense[] {
  const todayISO = getTodayISO();
  const todayDate = parseISODate(todayISO);
  const year = todayDate.getFullYear();
  const currentMonth = todayDate.getMonth();
  const currentDay = todayDate.getDate();

  const list: Expense[] = [];
  let seq = 1;

  const pushTx = (dateISO: string, item: SeedExpenseTemplate) => {
    const timestamp = `${dateISO}T10:${String(10 + (seq % 45)).padStart(2, '0')}:00.000Z`;
    list.push({
      id: `exp-seed-${seq++}`,
      title: item.title,
      amount: item.amount,
      categoryId: item.categoryId,
      date: dateISO,
      paymentMethod: item.paymentMethod,
      notes: item.notes,
      familyMemberId: item.familyMemberId ?? 'fam-self',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  };

  // Today
  pushTx(todayISO, {
    title: 'Amul Gold Milk (2L) & Curd',
    amount: 168,
    categoryId: 'cat-milk',
    paymentMethod: 'UPI',
    notes: 'Morning dairy booth delivery',
    familyMemberId: 'fam-spouse',
  });
  pushTx(todayISO, {
    title: 'Fresh Sabzi Mandi Vegetables',
    amount: 340,
    categoryId: 'cat-vegetables',
    paymentMethod: 'Cash',
    notes: 'Tomatoes, onions, spinach, coriander, bhindi',
    familyMemberId: 'fam-spouse',
  });
  pushTx(todayISO, {
    title: 'HP Petrol Refill (Two-Wheeler)',
    amount: 550,
    categoryId: 'cat-petrol',
    paymentMethod: 'UPI',
    notes: 'Full tank commute refill',
    familyMemberId: 'fam-self',
  });

  // Yesterday
  const yesterdayISO = addDaysISO(todayISO, -1);
  pushTx(yesterdayISO, {
    title: 'DMart Monthly Kirana Restock',
    amount: 2680,
    categoryId: 'cat-grocery',
    paymentMethod: 'Debit Card',
    notes: 'Aashirvaad atta, basmati rice, toor dal, cooking oil, spices',
    familyMemberId: 'fam-self',
  });
  pushTx(yesterdayISO, {
    title: 'Seasonal Fruits Basket',
    amount: 420,
    categoryId: 'cat-fruits',
    paymentMethod: 'UPI',
    notes: 'Pomegranates, apples, bananas, papaya',
    familyMemberId: 'fam-spouse',
  });
  pushTx(yesterdayISO, {
    title: 'Milk & Paneer Pack',
    amount: 215,
    categoryId: 'cat-milk',
    paymentMethod: 'UPI',
    notes: 'Daily dairy + 200g paneer',
    familyMemberId: 'fam-spouse',
  });

  const dayInCurrentMonth = (dayNum: number): string => {
    const safeDay = Math.min(Math.max(1, dayNum), Math.max(1, currentDay - 2));
    return toISODate(new Date(year, currentMonth, safeDay));
  };

  if (currentDay >= 3) {
    pushTx(dayInCurrentMonth(1), {
      title: 'Monthly House Rent',
      amount: 16500,
      categoryId: 'cat-rent',
      paymentMethod: 'Bank Transfer',
      notes: 'NEFT rent transfer to landlord',
    });
    pushTx(dayInCurrentMonth(2), {
      title: 'Kirana Store Essentials',
      amount: 1520,
      categoryId: 'cat-grocery',
      paymentMethod: 'UPI',
      notes: 'Tea powder, sugar, detergent, soaps',
      familyMemberId: 'fam-spouse',
    });
    pushTx(dayInCurrentMonth(3), {
      title: 'Airtel Xstream Fiber Broadband',
      amount: 943,
      categoryId: 'cat-internet',
      paymentMethod: 'UPI',
      notes: '100 Mbps monthly Wi-Fi plan',
    });
    pushTx(dayInCurrentMonth(4), {
      title: 'Indane LPG Gas Cylinder',
      amount: 903,
      categoryId: 'cat-gas',
      paymentMethod: 'UPI',
      notes: '14.2 kg domestic refill booking',
    });
    pushTx(dayInCurrentMonth(5), {
      title: 'Electricity Bill Payment',
      amount: 2480,
      categoryId: 'cat-electricity',
      paymentMethod: 'UPI',
      notes: 'Monthly domestic meter bill',
    });
    pushTx(dayInCurrentMonth(6), {
      title: 'Jio Prepaid Mobile Recharge',
      amount: 666,
      categoryId: 'cat-mobile',
      paymentMethod: 'UPI',
      notes: '84-day unlimited voice & 1.5GB/day pack',
    });
    pushTx(dayInCurrentMonth(7), {
      title: 'Municipal Water Supply Bill',
      amount: 450,
      categoryId: 'cat-water',
      paymentMethod: 'Bank Transfer',
      notes: 'Monthly water charges',
    });
    pushTx(dayInCurrentMonth(8), {
      title: 'Family Dinner at South Indian Kitchen',
      amount: 1280,
      categoryId: 'cat-restaurant',
      paymentMethod: 'Credit Card',
      notes: 'Weekend dosa, idli, filter coffee dinner',
    });
    pushTx(dayInCurrentMonth(9), {
      title: 'Apollo Pharmacy Medicines',
      amount: 760,
      categoryId: 'cat-medical',
      paymentMethod: 'Debit Card',
      notes: 'Monthly multivitamins & general medicines',
      familyMemberId: 'fam-spouse',
    });
    pushTx(dayInCurrentMonth(10), {
      title: 'Weekly Grocery & Dry Fruits',
      amount: 2240,
      categoryId: 'cat-grocery',
      paymentMethod: 'UPI',
      notes: 'Almonds, raisins, oats, poha, besan',
      familyMemberId: 'fam-spouse',
    });
    pushTx(dayInCurrentMonth(11), {
      title: 'Car Petrol Fill-Up',
      amount: 2450,
      categoryId: 'cat-petrol',
      paymentMethod: 'Credit Card',
      notes: 'IndianOil highway station',
    });
    pushTx(dayInCurrentMonth(12), {
      title: 'School Tuition & Stationery',
      amount: 3200,
      categoryId: 'cat-education',
      paymentMethod: 'Bank Transfer',
      notes: 'Monthly classes & notebooks',
    });
    pushTx(dayInCurrentMonth(13), {
      title: 'Health Insurance Monthly SIP',
      amount: 2400,
      categoryId: 'cat-insurance',
      paymentMethod: 'Bank Transfer',
      notes: 'Family floater policy installment',
    });
    pushTx(dayInCurrentMonth(14), {
      title: 'Home Appliance EMI',
      amount: 4500,
      categoryId: 'cat-emi',
      paymentMethod: 'Bank Transfer',
      notes: 'Zero-cost EMI auto-debit',
    });
    pushTx(dayInCurrentMonth(15), {
      title: 'Myntra Winter Apparel',
      amount: 2350,
      categoryId: 'cat-shopping',
      paymentMethod: 'Credit Card',
      notes: 'Cotton sweater & casual shirt',
      familyMemberId: 'fam-spouse',
    });
    pushTx(dayInCurrentMonth(15), {
      title: 'RO Water Purifier Servicing',
      amount: 850,
      categoryId: 'cat-maintenance',
      paymentMethod: 'Cash',
      notes: 'Sediment filter replacement',
    });
    pushTx(dayInCurrentMonth(16), {
      title: 'Personal Care & Salon',
      amount: 680,
      categoryId: 'cat-personal',
      paymentMethod: 'UPI',
      notes: 'Haircut & grooming essentials',
    });
    pushTx(dayInCurrentMonth(16), {
      title: 'Daily Milk Subscription Top-Up',
      amount: 1450,
      categoryId: 'cat-milk',
      paymentMethod: 'UPI',
      notes: 'Prepaid 15-day cow milk supply',
      familyMemberId: 'fam-spouse',
    });
  }

  // Earlier months of current year
  for (let m = 0; m < currentMonth; m++) {
    const d = (day: number) => toISODate(new Date(year, m, day));
    const seasonalFactor = 1 + ((m % 3) - 1) * 0.06;

    pushTx(d(1), {
      title: 'Monthly House Rent',
      amount: 16500,
      categoryId: 'cat-rent',
      paymentMethod: 'Bank Transfer',
      notes: 'Monthly residential rent',
    });
    pushTx(d(3), {
      title: 'Monthly Kirana & Staples',
      amount: Math.round(4500 * seasonalFactor),
      categoryId: 'cat-grocery',
      paymentMethod: 'UPI',
      notes: 'Supermarket groceries & pantry supplies',
      familyMemberId: 'fam-spouse',
    });
    pushTx(d(5), {
      title: 'Electricity Bill',
      amount: Math.round((m >= 3 && m <= 6 ? 3100 : 2050) * seasonalFactor),
      categoryId: 'cat-electricity',
      paymentMethod: 'UPI',
      notes: 'Monthly power bill',
    });
    pushTx(d(7), {
      title: 'Milk & Dairy Monthly Bill',
      amount: 2100,
      categoryId: 'cat-milk',
      paymentMethod: 'UPI',
      notes: 'Daily morning milk delivery',
      familyMemberId: 'fam-spouse',
    });
    pushTx(d(9), {
      title: 'Vegetables & Fruits Market',
      amount: Math.round(1650 * seasonalFactor),
      categoryId: 'cat-vegetables',
      paymentMethod: 'Cash',
      notes: 'Fresh produce purchases',
      familyMemberId: 'fam-spouse',
    });
    pushTx(d(12), {
      title: 'Petrol & Commute Fuel',
      amount: Math.round(2800 * seasonalFactor),
      categoryId: 'cat-petrol',
      paymentMethod: 'Credit Card',
      notes: 'Car and scooter petrol',
    });
    pushTx(d(14), {
      title: 'Broadband Wi-Fi Plan',
      amount: 943,
      categoryId: 'cat-internet',
      paymentMethod: 'UPI',
      notes: 'Fiber Wi-Fi monthly plan',
    });
    pushTx(d(15), {
      title: 'Health Insurance Premium',
      amount: 2400,
      categoryId: 'cat-insurance',
      paymentMethod: 'Bank Transfer',
      notes: 'Family health cover',
    });
    pushTx(d(16), {
      title: 'Home Appliance EMI',
      amount: 4500,
      categoryId: 'cat-emi',
      paymentMethod: 'Bank Transfer',
      notes: 'Monthly loan EMI',
    });
    pushTx(d(18), {
      title: 'Education & Books',
      amount: 3200,
      categoryId: 'cat-education',
      paymentMethod: 'Bank Transfer',
      notes: 'Monthly tuition fees',
    });
    pushTx(d(21), {
      title: 'Dining & Family Outing',
      amount: Math.round(1550 * seasonalFactor),
      categoryId: 'cat-restaurant',
      paymentMethod: 'Credit Card',
      notes: 'Weekend restaurant meal',
    });
    pushTx(d(23), {
      title: 'Mid-Month Grocery Top-up',
      amount: Math.round(1850 * seasonalFactor),
      categoryId: 'cat-grocery',
      paymentMethod: 'Debit Card',
      notes: 'Pulses, oil & household supplies',
    });
  }

  return list;
}

export function generateSampleIncomes(): Income[] {
  const todayISO = getTodayISO();
  const todayDate = parseISODate(todayISO);
  const year = todayDate.getFullYear();
  const currentMonth = todayDate.getMonth();

  const list: Income[] = [];
  let seq = 1;

  for (let m = 0; m <= currentMonth; m++) {
    const payDate = toISODate(new Date(year, m, 1));
    list.push({
      id: `inc-seed-${seq++}`,
      title: 'Monthly Salary Credit',
      amount: 82000,
      category: 'Salary',
      date: payDate,
      paymentMethod: 'Bank Transfer',
      notes: 'Primary net salary credited via NEFT',
      familyMemberId: 'fam-self',
      createdAt: `${payDate}T09:00:00.000Z`,
      updatedAt: `${payDate}T09:00:00.000Z`,
    });

    if (m % 2 === 0 || m === currentMonth) {
      const freelanceDate = toISODate(new Date(year, m, Math.min(12, todayDate.getDate())));
      list.push({
        id: `inc-seed-${seq++}`,
        title: 'Consulting & Freelance Project',
        amount: 14500,
        category: 'Freelancing',
        date: freelanceDate,
        paymentMethod: 'Bank Transfer',
        notes: 'Client milestone payout',
        familyMemberId: 'fam-spouse',
        createdAt: `${freelanceDate}T14:00:00.000Z`,
        updatedAt: `${freelanceDate}T14:00:00.000Z`,
      });
    }

    if (m === 2 || m === 5 || m === 8 || m === currentMonth) {
      const intDate = toISODate(new Date(year, m, Math.min(15, todayDate.getDate())));
      list.push({
        id: `inc-seed-${seq++}`,
        title: 'Savings & FD Quarterly Interest',
        amount: 3200,
        category: 'Interest',
        date: intDate,
        paymentMethod: 'Bank Transfer',
        notes: 'Bank quarterly interest credit',
        familyMemberId: 'fam-self',
        createdAt: `${intDate}T11:30:00.000Z`,
        updatedAt: `${intDate}T11:30:00.000Z`,
      });
    }
  }

  return list;
}

export function generateSampleRecurringRules(): RecurringRule[] {
  const todayISO = getTodayISO();
  const todayDt = parseISODate(todayISO);
  const nextMonthFirst = toISODate(new Date(todayDt.getFullYear(), todayDt.getMonth() + 1, 1));
  const nextMonthFifth = toISODate(new Date(todayDt.getFullYear(), todayDt.getMonth() + 1, 5));

  return [
    {
      id: 'rec-rent',
      type: 'expense',
      title: 'Monthly House Rent',
      amount: 16500,
      categoryId: 'cat-rent',
      paymentMethod: 'Bank Transfer',
      frequency: 'monthly',
      nextDueDate: nextMonthFirst,
      familyMemberId: 'fam-self',
      notes: 'Monthly residential rent NEFT',
      active: true,
    },
    {
      id: 'rec-internet',
      type: 'expense',
      title: 'Airtel Xstream Fiber Wi-Fi',
      amount: 943,
      categoryId: 'cat-internet',
      paymentMethod: 'UPI',
      frequency: 'monthly',
      nextDueDate: addDaysISO(todayISO, 4),
      familyMemberId: 'fam-self',
      notes: '100 Mbps broadband bill',
      active: true,
    },
    {
      id: 'rec-insurance',
      type: 'expense',
      title: 'Family Health Insurance SIP',
      amount: 2400,
      categoryId: 'cat-insurance',
      paymentMethod: 'Bank Transfer',
      frequency: 'monthly',
      nextDueDate: nextMonthFifth,
      familyMemberId: 'fam-self',
      notes: 'Monthly policy installment',
      active: true,
    },
    {
      id: 'rec-emi',
      type: 'expense',
      title: 'Home Appliance EMI',
      amount: 4500,
      categoryId: 'cat-emi',
      paymentMethod: 'Bank Transfer',
      frequency: 'monthly',
      nextDueDate: addDaysISO(todayISO, 2),
      familyMemberId: 'fam-self',
      notes: 'Zero-cost EMI scheduled debit',
      active: true,
    },
  ];
}

export function generateSampleBillReminders(): BillReminder[] {
  const todayISO = getTodayISO();
  return [
    {
      id: 'rem-electricity',
      title: 'BESCOM Electricity Bill',
      billType: 'Electricity',
      categoryId: 'cat-electricity',
      amount: 2480,
      dueDate: addDaysISO(todayISO, 3),
      notifyDaysBefore: 5,
      recurringMonthly: true,
      paid: false,
      notes: 'Domestic meter account',
    },
    {
      id: 'rem-internet',
      title: 'Airtel Fiber Broadband',
      billType: 'Internet',
      categoryId: 'cat-internet',
      amount: 943,
      dueDate: addDaysISO(todayISO, 1),
      notifyDaysBefore: 3,
      recurringMonthly: true,
      paid: false,
      notes: 'Auto-reminder before billing cycle',
    },
    {
      id: 'rem-emi',
      title: 'Home Appliance EMI',
      billType: 'EMI',
      categoryId: 'cat-emi',
      amount: 4500,
      dueDate: addDaysISO(todayISO, 6),
      notifyDaysBefore: 4,
      recurringMonthly: true,
      paid: false,
      notes: 'Maintain bank balance before due date',
    },
  ];
}
