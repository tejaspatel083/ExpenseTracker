export type UserProfileName = 'Tejas';
export type UserViewScope = 'Tejas';

export interface UserProfile {
  id?: string;
  name: UserProfileName;
  email: string;
  avatarColor: string;
  avatarBg: string;
  role?: string;
}

export type CategoryNature = 'expense' | 'investment' | 'savings';

export interface CategoryAllocation {
  id: string;
  month: string; // YYYY-MM
  user: UserProfileName;
  category: string;
  plannedAmount: number;
  nature: CategoryNature;
}

export interface MonthlyUserIncome {
  month: string; // YYYY-MM
  user: UserProfileName;
  income: number;
}

export interface PaycheckEntry {
  id: string;
  month: string; // YYYY-MM
  user: UserProfileName;
  date: string; // YYYY-MM-DD
  label: string; // e.g. "Paycheck 1 (Thu, Nov 5)"
  amount: number;
  account?: AccountOption | string;
}

export interface UserIncomeSettings {
  user: UserProfileName;
  payFrequency: 'biweekly-thursday' | 'monthly' | 'custom';
  anchorThursday: string; // e.g. '2026-11-05'
  defaultPaycheckAmount: number;
}

export const ACCOUNT_OPTIONS = [
  'Scotiabank Credit card',
  'TD Credit card',
  'TD checquing account',
  'RBC cheqing',
  'Scotiabank chequing account'
] as const;

export type AccountOption = typeof ACCOUNT_OPTIONS[number];

export interface SimpleTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  category: string;
  amount: number;
  user: UserProfileName;
  account?: AccountOption | string;
}

export interface MonthSummaryStats {
  month: string;
  income: number;
  allocated: number;
  actualExpenses: number;
  actualInvestments: number;
  plannedSavings: number;
  actualSavings: number;
  remainingBudget: number;
  savingsRate: number;
}

export interface MonthlyHistoryRow {
  month: string;
  monthLabel: string;
  income: number;
  expenses: number;
  investment: number;
  savings: number;
  savingsRate: number;
  plannedSavings: number;
}

export interface CategoryStatus {
  category: string;
  planned: number;
  spent: number;
  remaining: number;
  percentage: number;
  isOverBudget: boolean;
  overAmount: number;
  nature: CategoryNature;
}

export const STANDARD_CATEGORIES = [
  'Fix bills',
  'Sent Honey',
  'TFSA',
  'Rent',
  'Personal savings',
  'Personal expenses',
  'Miscellaneous'
] as const;

export type StandardCategory = typeof STANDARD_CATEGORIES[number];

export const DEFAULT_CATEGORIES: { name: string; nature: CategoryNature; defaultPlanned: Record<UserProfileName, number> }[] = [
  { name: 'Rent', nature: 'expense', defaultPlanned: { Tejas: 1400 } },
  { name: 'Fix bills', nature: 'expense', defaultPlanned: { Tejas: 200 } },
  { name: 'Personal expenses', nature: 'expense', defaultPlanned: { Tejas: 325 } },
  { name: 'Sent Honey', nature: 'expense', defaultPlanned: { Tejas: 0 } },
  { name: 'TFSA', nature: 'investment', defaultPlanned: { Tejas: 650 } },
  { name: 'Personal savings', nature: 'savings', defaultPlanned: { Tejas: 200 } },
  { name: 'Miscellaneous', nature: 'expense', defaultPlanned: { Tejas: 0 } }
];

export const normalizeCategoryName = (cat: string): StandardCategory => {
  const lower = (cat || '').trim().toLowerCase();
  if (
    lower === 'bills' ||
    lower === 'fixed bills' ||
    lower === 'fixed bill' ||
    lower === 'fix bill' ||
    lower === 'fix bills' ||
    lower === 'core fixed bills'
  ) {
    return 'Fix bills';
  }
  if (lower === 'personal' || lower === 'personal expenses' || lower === 'personal expense' || lower === 'discretionary') {
    return 'Personal expenses';
  }
  if (lower === 'savings' || lower === 'personal savings' || lower === 'saving' || lower === 'personal saving') {
    return 'Personal savings';
  }
  if (lower === 'investment' || lower === 'investments' || lower === 'tfsa') {
    return 'TFSA';
  }
  if (lower.includes('honey')) {
    return 'Sent Honey';
  }
  if (lower === 'rent') {
    return 'Rent';
  }
  return 'Miscellaneous';
};
