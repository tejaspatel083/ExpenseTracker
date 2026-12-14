import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  UserProfileName,
  UserViewScope,
  CategoryAllocation,
  MonthlyUserIncome,
  SimpleTransaction,
  MonthSummaryStats,
  CategoryStatus,
  MonthlyHistoryRow,
  DEFAULT_CATEGORIES,
  PaycheckEntry,
  UserIncomeSettings,
  normalizeCategoryName
} from '../types';
import {
  SEED_INCOMES,
  SEED_ALLOCATIONS,
  SEED_TRANSACTIONS,
  DEFAULT_INCOME_SETTINGS,
  SEED_PAYCHECKS
} from '../data/seedData';
import { getSupabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { generateDefaultPaychecks, getBiweeklyThursdays } from '../utils/paycheckCalculator';

interface FinanceContextType {
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  selectedScope: UserViewScope;
  setSelectedScope: (scope: UserViewScope) => void;

  monthlyIncomes: MonthlyUserIncome[];
  allocations: CategoryAllocation[];
  transactions: SimpleTransaction[];
  paychecks: PaycheckEntry[];
  incomeSettings: Record<UserProfileName, UserIncomeSettings>;

  setMonthlyIncome: (month: string, user: UserProfileName, income: number) => Promise<void>;
  updateAllocations: (
    month: string,
    user: UserProfileName,
    newAllocations: Array<{ category: string; plannedAmount: number; nature: 'expense' | 'investment' | 'savings' }>
  ) => Promise<void>;

  addTransaction: (tx: Omit<SimpleTransaction, 'id'>) => Promise<void>;
  updateTransaction: (id: string, updates: Partial<SimpleTransaction>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;

  // Paycheck & Biweekly Customization
  getPaychecksForMonth: (month: string, user: UserProfileName) => PaycheckEntry[];
  savePaychecks: (month: string, user: UserProfileName, newPaychecks: PaycheckEntry[]) => Promise<void>;
  updateIncomeSettings: (user: UserProfileName, settings: Partial<UserIncomeSettings>) => void;

  getStats: (month?: string, scope?: UserViewScope) => MonthSummaryStats;
  getCategoryStatuses: (month?: string, scope?: UserViewScope) => CategoryStatus[];
  getMonthlyHistory: (scope?: UserViewScope) => MonthlyHistoryRow[];

  resetToDefault: () => void;
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);
const LS_KEY = 'simple_tracker_';

function safeJsonParse<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch (e) {
    console.warn(`Failed to parse localStorage key "${key}", falling back to defaults:`, e);
    return fallback;
  }
}

// Ensures strictly 1 Fix bills entry with $200 limit and cleans legacy categories
function sanitizeAllocations(list: CategoryAllocation[]): CategoryAllocation[] {
  const map = new Map<string, CategoryAllocation>();
  list.forEach(item => {
    const normCat = normalizeCategoryName(item.category);
    const key = `${item.month}_${item.user}_${normCat}`;
    let planned = Number(item.plannedAmount) || 0;
    // Fix bills is strictly $200 limit as requested
    if (normCat === 'Fix bills' && (planned === 150 || planned <= 0)) {
      planned = 200;
    }
    if (map.has(key)) {
      const existing = map.get(key)!;
      const mergedPlanned = normCat === 'Fix bills' ? 200 : Math.max(existing.plannedAmount, planned);
      map.set(key, { ...existing, category: normCat, plannedAmount: mergedPlanned });
    } else {
      map.set(key, { ...item, category: normCat, plannedAmount: planned });
    }
  });
  return Array.from(map.values());
}

// Ensures all transactions have normalized categories and a valid account
function sanitizeTransactions(list: SimpleTransaction[]): SimpleTransaction[] {
  return list.map(t => ({
    ...t,
    category: normalizeCategoryName(t.category),
    account: t.account || 'Scotiabank Credit card'
  }));
}

// Ensures all paychecks have an assigned deposit account
function sanitizePaychecks(list: PaycheckEntry[]): PaycheckEntry[] {
  return list.map((p, idx) => ({
    ...p,
    account: p.account || (idx % 2 === 0 ? 'TD checquing account' : 'Scotiabank checquing account')
  }));
}

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isSupabaseConnected } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [selectedScope, setSelectedScope] = useState<UserViewScope>('Tejas');

  const [monthlyIncomes, setMonthlyIncomes] = useState<MonthlyUserIncome[]>(() =>
    safeJsonParse(`${LS_KEY}incomes`, SEED_INCOMES)
  );

  const [allocations, setAllocations] = useState<CategoryAllocation[]>(() =>
    sanitizeAllocations(safeJsonParse(`${LS_KEY}allocations`, SEED_ALLOCATIONS))
  );

  const [transactions, setTransactions] = useState<SimpleTransaction[]>(() =>
    sanitizeTransactions(safeJsonParse(`${LS_KEY}transactions`, SEED_TRANSACTIONS))
  );

  const [paychecks, setPaychecks] = useState<PaycheckEntry[]>(() =>
    sanitizePaychecks(safeJsonParse(`${LS_KEY}paychecks`, SEED_PAYCHECKS))
  );

  const [incomeSettings, setIncomeSettings] = useState<Record<UserProfileName, UserIncomeSettings>>(() =>
    safeJsonParse(`${LS_KEY}income_settings`, DEFAULT_INCOME_SETTINGS)
  );

  useEffect(() => {
    localStorage.setItem(`${LS_KEY}incomes`, JSON.stringify(monthlyIncomes));
  }, [monthlyIncomes]);

  useEffect(() => {
    localStorage.setItem(`${LS_KEY}allocations`, JSON.stringify(allocations));
  }, [allocations]);

  useEffect(() => {
    localStorage.setItem(`${LS_KEY}transactions`, JSON.stringify(transactions));
  }, [transactions]);

  useEffect(() => {
    localStorage.setItem(`${LS_KEY}paychecks`, JSON.stringify(paychecks));
  }, [paychecks]);

  useEffect(() => {
    localStorage.setItem(`${LS_KEY}income_settings`, JSON.stringify(incomeSettings));
  }, [incomeSettings]);

  // Set monthly income directly
  const setMonthlyIncome = async (month: string, user: UserProfileName, income: number) => {
    setMonthlyIncomes(prev => {
      const filtered = prev.filter(i => !(i.month === month && i.user === user));
      return [...filtered, { month, user, income: Math.round(income * 100) / 100 }];
    });

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('monthly_incomes').upsert({ month, user_name: user, income });
      } catch (e) {
        console.error('Supabase error saving income:', e);
      }
    }
  };

  // Get paychecks for month & user (calculates bi-weekly Thursdays automatically if not set)
  const getPaychecksForMonth = (month: string, user: UserProfileName): PaycheckEntry[] => {
    const userPaychecks = paychecks.filter(p => p.month === month && p.user === user);
    if (userPaychecks.length > 0) {
      return sanitizePaychecks(userPaychecks);
    }
    // Generate default bi-weekly paychecks for this user
    return generateDefaultPaychecks(month, user, incomeSettings[user] || DEFAULT_INCOME_SETTINGS[user]);
  };

  // Save paychecks for month & user, and auto-sync total income
  const savePaychecks = async (month: string, user: UserProfileName, newPaychecks: PaycheckEntry[]) => {
    const sanitized = sanitizePaychecks(newPaychecks);
    setPaychecks(prev => {
      const rest = prev.filter(p => !(p.month === month && p.user === user));
      return [...rest, ...sanitized];
    });

    // Auto-update monthly income to the sum of paychecks
    const totalIncome = sanitized.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    await setMonthlyIncome(month, user, totalIncome);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('paychecks').delete().match({ month, user_name: user });
        const records = sanitized.map(p => ({
          id: p.id,
          month: p.month,
          user_name: p.user,
          date: p.date,
          label: p.label,
          amount: p.amount,
          account: p.account || 'TD checquing account'
        }));
        try {
          await supabase.from('paychecks').insert(records);
        } catch {
          // Fallback without account column if table schema not updated yet in Supabase
          const fallback = sanitized.map(p => ({
            id: p.id,
            month: p.month,
            user_name: p.user,
            date: p.date,
            label: p.label,
            amount: p.amount
          }));
          await supabase.from('paychecks').insert(fallback);
        }
      } catch (e) {
        console.error('Supabase error saving paychecks:', e);
      }
    }
  };

  // Update user income settings (anchor date, pay frequency, base amount)
  const updateIncomeSettings = (user: UserProfileName, settings: Partial<UserIncomeSettings>) => {
    setIncomeSettings(prev => ({
      ...prev,
      [user]: {
        ...prev[user],
        ...settings
      }
    }));
  };

  // Update allocation categories
  const updateAllocations = async (
    month: string,
    user: UserProfileName,
    newItems: Array<{ category: string; plannedAmount: number; nature: 'expense' | 'investment' | 'savings' }>
  ) => {
    const formatted: CategoryAllocation[] = newItems.map((item, idx) => ({
      id: `alloc-${month}-${user}-${idx}-${Date.now()}`,
      month,
      user,
      category: normalizeCategoryName(item.category),
      plannedAmount: Number(item.plannedAmount) || 0,
      nature: item.nature
    }));

    setAllocations(prev => {
      const rest = prev.filter(a => !(a.month === month && a.user === user));
      return sanitizeAllocations([...rest, ...formatted]);
    });

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('allocations').delete().match({ month, user_name: user });
        const records = formatted.map(f => ({
          month: f.month,
          user_name: f.user,
          category: f.category,
          planned_amount: f.plannedAmount,
          nature: f.nature
        }));
        await supabase.from('allocations').insert(records);
      } catch (e) {
        console.error('Supabase error saving allocations:', e);
      }
    }
  };

  // Add transaction
  const addTransaction = async (tx: Omit<SimpleTransaction, 'id'>) => {
    const newTx: SimpleTransaction = {
      ...tx,
      category: normalizeCategoryName(tx.category),
      account: tx.account || 'Scotiabank Credit card',
      id: `tx-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      amount: Number(tx.amount) || 0
    };

    setTransactions(prev => [newTx, ...prev]);

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('simple_transactions').insert({
          id: newTx.id,
          date: newTx.date,
          description: newTx.description,
          category: newTx.category,
          amount: newTx.amount,
          user_name: newTx.user,
          account: newTx.account
        });
      } catch (e: any) {
        // Fallback without account column if table schema not updated yet in Supabase
        try {
          await supabase.from('simple_transactions').insert({
            id: newTx.id,
            date: newTx.date,
            description: newTx.description,
            category: newTx.category,
            amount: newTx.amount,
            user_name: newTx.user
          });
        } catch (err) {
          console.error('Supabase error inserting transaction:', err);
        }
      }
    }
  };

  // Update transaction
  const updateTransaction = async (id: string, updates: Partial<SimpleTransaction>) => {
    const cleanUpdates: Partial<SimpleTransaction> = {
      ...updates,
      ...(updates.category && { category: normalizeCategoryName(updates.category) })
    };

    setTransactions(prev => prev.map(t => (t.id === id ? { ...t, ...cleanUpdates } : t)));

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      const payload: Record<string, any> = {};
      if (cleanUpdates.date) payload.date = cleanUpdates.date;
      if (cleanUpdates.description) payload.description = cleanUpdates.description;
      if (cleanUpdates.category) payload.category = cleanUpdates.category;
      if (cleanUpdates.amount !== undefined) payload.amount = Number(cleanUpdates.amount);
      if (cleanUpdates.user) payload.user_name = cleanUpdates.user;
      if (cleanUpdates.account) payload.account = cleanUpdates.account;

      try {
        await supabase.from('simple_transactions').update(payload).eq('id', id);
      } catch (e: any) {
        // Fallback without account
        delete payload.account;
        try {
          await supabase.from('simple_transactions').update(payload).eq('id', id);
        } catch (err) {
          console.error('Supabase error updating transaction:', err);
        }
      }
    }
  };

  // Delete transaction
  const deleteTransaction = async (id: string) => {
    setTransactions(prev => prev.filter(t => t.id !== id));

    const supabase = getSupabase();
    if (supabase && isSupabaseConnected) {
      try {
        await supabase.from('simple_transactions').delete().eq('id', id);
      } catch (e) {
        console.error('Supabase error deleting transaction:', e);
      }
    }
  };

  // Get allocations for a month, falling back to November 2026 defaults if not customized yet
  const getMonthAllocations = (month: string): CategoryAllocation[] => {
    const exact = allocations.filter(a => a.month === month && a.user === 'Tejas');
    if (exact.length > 0) return exact;
    const novAllocs = allocations.filter(a => a.month === '2026-11' && a.user === 'Tejas');
    if (novAllocs.length > 0) return novAllocs;
    return SEED_ALLOCATIONS.filter(a => a.month === '2026-11' && a.user === 'Tejas');
  };

  // Calculate Month Summary Stats
  const getStats = (month: string = selectedMonth, _scope: UserViewScope = selectedScope): MonthSummaryStats => {
    const income = monthlyIncomes.find(i => i.month === month && i.user === 'Tejas')?.income || 0;

    const monthAllocs = getMonthAllocations(month);

    const allocated = monthAllocs.reduce((sum, a) => sum + (Number(a.plannedAmount) || 0), 0);
    const plannedSavings = monthAllocs
      .filter(a => a.nature === 'savings')
      .reduce((sum, a) => sum + (Number(a.plannedAmount) || 0), 0);

    const monthTx = transactions.filter(t => t.date.startsWith(month) && t.user === 'Tejas');

    const categoryNatureMap: Record<string, 'expense' | 'investment' | 'savings'> = {};
    monthAllocs.forEach(a => {
      categoryNatureMap[a.category.toLowerCase()] = a.nature;
    });

    let actualExpenses = 0;
    let actualInvestments = 0;

    monthTx.forEach(t => {
      const amt = Number(t.amount) || 0;
      const catLower = t.category.toLowerCase();
      const nature = categoryNatureMap[catLower] ||
        (catLower === 'investment' || catLower === 'tfsa' ? 'investment' : catLower.includes('saving') ? 'savings' : 'expense');

      if (nature === 'expense') {
        actualExpenses += amt;
      } else if (nature === 'investment') {
        actualInvestments += amt;
      }
    });

    const actualSavings = Math.round((income - actualExpenses - actualInvestments) * 100) / 100;
    const remainingBudget = Math.round((income - actualExpenses) * 100) / 100;
    const savingsRate = income > 0 ? Math.max(0, Math.round((actualSavings / income) * 1000) / 10) : 0;

    return {
      month,
      income: Math.round(income * 100) / 100,
      allocated: Math.round(allocated * 100) / 100,
      actualExpenses: Math.round(actualExpenses * 100) / 100,
      actualInvestments: Math.round(actualInvestments * 100) / 100,
      plannedSavings: Math.round(plannedSavings * 100) / 100,
      actualSavings,
      remainingBudget,
      savingsRate
    };
  };

  // Calculate Category Statuses (ensures strictly single Fix bills with $200 limit)
  const getCategoryStatuses = (month: string = selectedMonth, _scope: UserViewScope = selectedScope): CategoryStatus[] => {
    const monthAllocs = getMonthAllocations(month);
    const monthTx = transactions.filter(t => t.date.startsWith(month) && t.user === 'Tejas');

    const categoryMap: Record<string, { planned: number; spent: number; nature: 'expense' | 'investment' | 'savings' }> = {};

    monthAllocs.forEach(a => {
      const normCat = normalizeCategoryName(a.category);
      if (!categoryMap[normCat]) {
        categoryMap[normCat] = { planned: 0, spent: 0, nature: a.nature };
      }
      let planned = Number(a.plannedAmount) || 0;
      if (normCat === 'Fix bills' && (planned === 150 || planned <= 0)) {
        planned = 200;
      }
      categoryMap[normCat].planned = normCat === 'Fix bills' ? 200 : Math.max(categoryMap[normCat].planned, planned);
      categoryMap[normCat].nature = a.nature;
    });

    monthTx.forEach(t => {
      const normCat = normalizeCategoryName(t.category);
      if (!categoryMap[normCat]) {
        const catLower = normCat.toLowerCase();
        const nature = catLower === 'investment' || catLower === 'tfsa' ? 'investment' : catLower.includes('saving') ? 'savings' : 'expense';
        categoryMap[normCat] = { planned: normCat === 'Fix bills' ? 200 : 0, spent: 0, nature };
      }
      categoryMap[normCat].spent += Number(t.amount) || 0;
    });

    return Object.entries(categoryMap).map(([cat, data]) => {
      const planned = Math.round(data.planned * 100) / 100;
      const spent = Math.round(data.spent * 100) / 100;
      const remaining = Math.round((planned - spent) * 100) / 100;
      const percentage = planned > 0 ? Math.round((spent / planned) * 100) : spent > 0 ? 100 : 0;
      const isOverBudget = planned > 0 && spent > planned;
      const overAmount = isOverBudget ? Math.round((spent - planned) * 100) / 100 : 0;

      return {
        category: cat,
        planned,
        spent,
        remaining,
        percentage,
        isOverBudget,
        overAmount,
        nature: data.nature
      };
    });
  };

  // History table rows: 6 months ending at selectedMonth (or latest active month)
  const getMonthlyHistory = (scope: UserViewScope = selectedScope): MonthlyHistoryRow[] => {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    const [yStr, mStr] = selectedMonth.split('-');
    const baseYear = parseInt(yStr, 10) || 2026;
    const baseMonth = parseInt(mStr, 10) || 11;

    const months: string[] = [];
    for (let offset = -5; offset <= 0; offset++) {
      const d = new Date(baseYear, baseMonth - 1 + offset, 1);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      months.push(`${y}-${m}`);
    }

    return months.map(m => {
      const [yr, mo] = m.split('-');
      const monthLabel = `${monthNames[parseInt(mo, 10) - 1] || mo} ${yr}`;
      const stats = getStats(m, scope);
      return {
        month: m,
        monthLabel,
        income: stats.income,
        expenses: stats.actualExpenses,
        investment: stats.actualInvestments,
        savings: stats.actualSavings,
        savingsRate: stats.savingsRate,
        plannedSavings: stats.plannedSavings
      };
    });
  };

  const resetToDefault = () => {
    setMonthlyIncomes(SEED_INCOMES);
    setAllocations(SEED_ALLOCATIONS);
    setTransactions(SEED_TRANSACTIONS);
    setPaychecks(SEED_PAYCHECKS);
    setIncomeSettings(DEFAULT_INCOME_SETTINGS);
    localStorage.removeItem(`${LS_KEY}incomes`);
    localStorage.removeItem(`${LS_KEY}allocations`);
    localStorage.removeItem(`${LS_KEY}transactions`);
    localStorage.removeItem(`${LS_KEY}paychecks`);
    localStorage.removeItem(`${LS_KEY}income_settings`);
  };

  return (
    <FinanceContext.Provider
      value={{
        selectedMonth,
        setSelectedMonth,
        selectedScope,
        setSelectedScope,
        monthlyIncomes,
        allocations,
        transactions,
        paychecks,
        incomeSettings,
        setMonthlyIncome,
        updateAllocations,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        getPaychecksForMonth,
        savePaychecks,
        updateIncomeSettings,
        getStats,
        getCategoryStatuses,
        getMonthlyHistory,
        resetToDefault
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export const useFinance = () => {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return context;
};
