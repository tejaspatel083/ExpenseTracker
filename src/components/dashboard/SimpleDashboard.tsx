import React, { useState, useMemo, useRef } from 'react';
import { useFinance } from '../../context/FinanceContext';
import {
  TrendingUp,
  Wallet,
  PiggyBank,
  Plus,
  AlertTriangle,
  ArrowRight,
  PieChart as PieIcon,
  CreditCard,
  Edit3,
  Calendar,
  Sparkles,
  Clock,
  ChevronRight,
  ChevronLeft,
  GripVertical,
  ChevronUp,
  RotateCcw,
  Landmark,
  ArrowDownRight,
  ArrowUpRight
} from 'lucide-react';
import { formatPaydayLabel } from '../../utils/paycheckCalculator';
import { ACCOUNT_OPTIONS, AccountOption } from '../../types';

interface SimpleDashboardProps {
  onOpenAddExpense: () => void;
  onOpenMonthlySetup: () => void;
  onOpenEditIncome: () => void;
}

export const SimpleDashboard: React.FC<SimpleDashboardProps> = ({
  onOpenAddExpense,
  onOpenMonthlySetup,
  onOpenEditIncome
}) => {
  const {
    selectedMonth,
    selectedScope,
    getStats,
    getCategoryStatuses,
    getMonthlyHistory,
    setSelectedMonth,
    getPaychecksForMonth,
    transactions
  } = useFinance();

  const stats = getStats(selectedMonth, selectedScope);
  const categories = getCategoryStatuses(selectedMonth, selectedScope);
  const history = getMonthlyHistory(selectedScope);

  // Saved sequence order of categories on dashboard
  const [categoryOrder, setCategoryOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('household_dashboard_category_order');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const touchStartIdxRef = useRef<number | null>(null);

  const saveCategoryOrder = (newOrder: string[]) => {
    setCategoryOrder(newOrder);
    try {
      localStorage.setItem('household_dashboard_category_order', JSON.stringify(newOrder));
    } catch {}
  };

  const resetCategoryOrder = () => {
    setCategoryOrder([]);
    try {
      localStorage.removeItem('household_dashboard_category_order');
    } catch {}
  };

  // Sort categories by the user's custom sequence
  const orderedCategories = useMemo(() => {
    if (!categoryOrder || categoryOrder.length === 0) return categories;
    const map = new Map(categories.map(c => [c.category, c]));
    const result: typeof categories = [];
    categoryOrder.forEach(catName => {
      if (map.has(catName)) {
        result.push(map.get(catName)!);
        map.delete(catName);
      }
    });
    map.forEach(c => result.push(c));
    return result;
  }, [categories, categoryOrder]);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIdx(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIdx !== index) {
      setDragOverIdx(index);
    }
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIdx === null || draggedIdx === dropIndex) {
      setDraggedIdx(null);
      setDragOverIdx(null);
      return;
    }
    const newItems = [...orderedCategories];
    const [moved] = newItems.splice(draggedIdx, 1);
    newItems.splice(dropIndex, 0, moved);
    saveCategoryOrder(newItems.map(c => c.category));
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const moveCategory = (fromIdx: number, direction: 'up' | 'down') => {
    const toIdx = direction === 'up' ? fromIdx - 1 : fromIdx + 1;
    if (toIdx < 0 || toIdx >= orderedCategories.length) return;
    const newItems = [...orderedCategories];
    const [moved] = newItems.splice(fromIdx, 1);
    newItems.splice(toIdx, 0, moved);
    saveCategoryOrder(newItems.map(c => c.category));
  };

  const handleTouchStart = (index: number) => {
    touchStartIdxRef.current = index;
    setDraggedIdx(index);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartIdxRef.current === null) return;
    const touch = e.touches[0];
    const targetEl = document.elementFromPoint(touch.clientX, touch.clientY);
    const cardEl = targetEl?.closest('[data-category-index]');
    if (cardEl) {
      const targetIdx = Number(cardEl.getAttribute('data-category-index'));
      if (!isNaN(targetIdx) && targetIdx !== dragOverIdx) {
        setDragOverIdx(targetIdx);
      }
    }
  };

  const handleTouchEnd = () => {
    if (touchStartIdxRef.current !== null && dragOverIdx !== null && touchStartIdxRef.current !== dragOverIdx) {
      const newItems = [...orderedCategories];
      const [moved] = newItems.splice(touchStartIdxRef.current, 1);
      newItems.splice(dragOverIdx, 0, moved);
      saveCategoryOrder(newItems.map(c => c.category));
    }
    touchStartIdxRef.current = null;
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const [year, monthNum] = selectedMonth.split('-');
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const monthName = monthNames[parseInt(monthNum, 10) - 1] || selectedMonth;

  const fmt = (v: number) =>
    new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(v);

  const shiftMonth = (ym: string, delta: number) => {
    const [yStr, mStr] = ym.split('-');
    const date = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1 + delta, 1);
    const nextY = date.getFullYear();
    const nextM = String(date.getMonth() + 1).padStart(2, '0');
    setSelectedMonth(`${nextY}-${nextM}`);
  };

  // Paychecks for this month (Tejas)
  const activePaychecks = getPaychecksForMonth(selectedMonth, 'Tejas');

  const isThreePaycheckMonth = activePaychecks.length >= 3;

  // Chart 1: Categorized Allocation Pillars (Savings, Expense, Investment)
  const getCategoryNature = (c: { category: string; nature?: string }): 'expense' | 'savings' | 'investment' => {
    if (c.nature === 'expense' || c.nature === 'savings' || c.nature === 'investment') {
      return c.nature;
    }
    const name = c.category.toLowerCase();
    if (name.includes('invest') || name.includes('tfsa')) return 'investment';
    if (name.includes('saving')) return 'savings';
    return 'expense';
  };

  const getNatureStyles = (nature: 'expense' | 'savings' | 'investment') => {
    switch (nature) {
      case 'savings':
        return {
          bgLight: 'bg-teal-50/70 dark:bg-teal-950/20',
          border: 'border-teal-200/60 dark:border-teal-900/40',
          badge: 'bg-teal-100/80 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800',
          dot: 'bg-teal-500',
          text: 'text-teal-700 dark:text-teal-300',
          progressBar: 'bg-teal-500',
          label: 'Savings'
        };
      case 'investment':
        return {
          bgLight: 'bg-indigo-50/70 dark:bg-indigo-950/20',
          border: 'border-indigo-200/60 dark:border-indigo-900/40',
          badge: 'bg-indigo-100/80 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800',
          dot: 'bg-indigo-500',
          text: 'text-indigo-700 dark:text-indigo-300',
          progressBar: 'bg-indigo-500',
          label: 'Investment'
        };
      case 'expense':
      default:
        return {
          bgLight: 'bg-rose-50/70 dark:bg-rose-950/20',
          border: 'border-rose-200/60 dark:border-rose-900/40',
          badge: 'bg-rose-100/80 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800',
          dot: 'bg-rose-500',
          text: 'text-rose-700 dark:text-rose-300',
          progressBar: 'bg-rose-500',
          label: 'Expense'
        };
    }
  };

  const expenseCategories = categories.filter(c => getCategoryNature(c) === 'expense');
  const savingsCategories = categories.filter(c => getCategoryNature(c) === 'savings');
  const investmentCategories = categories.filter(c => getCategoryNature(c) === 'investment');

  const totalExpensePlanned = expenseCategories.reduce((s, c) => s + c.planned, 0);
  const totalSavingsPlanned = savingsCategories.reduce((s, c) => s + c.planned, 0);
  const totalInvestmentPlanned = investmentCategories.reduce((s, c) => s + c.planned, 0);
  const totalAlloc = totalExpensePlanned + totalSavingsPlanned + totalInvestmentPlanned;

  const pillarSlices = [
    {
      name: 'Expenses',
      planned: totalExpensePlanned,
      percentage: totalAlloc > 0 ? (totalExpensePlanned / totalAlloc) * 100 : 0,
      color: '#f43f5e',
      bgLight: 'bg-rose-50/70 dark:bg-rose-950/20',
      border: 'border-rose-200/60 dark:border-rose-900/40',
      text: 'text-rose-700 dark:text-rose-300',
      dot: 'bg-rose-500',
      icon: CreditCard,
      items: expenseCategories
    },
    {
      name: 'Savings',
      planned: totalSavingsPlanned,
      percentage: totalAlloc > 0 ? (totalSavingsPlanned / totalAlloc) * 100 : 0,
      color: '#0d9488',
      bgLight: 'bg-teal-50/70 dark:bg-teal-950/20',
      border: 'border-teal-200/60 dark:border-teal-900/40',
      text: 'text-teal-700 dark:text-teal-300',
      dot: 'bg-teal-500',
      icon: PiggyBank,
      items: savingsCategories
    },
    {
      name: 'Investment',
      planned: totalInvestmentPlanned,
      percentage: totalAlloc > 0 ? (totalInvestmentPlanned / totalAlloc) * 100 : 0,
      color: '#6366f1',
      bgLight: 'bg-indigo-50/70 dark:bg-indigo-950/20',
      border: 'border-indigo-200/60 dark:border-indigo-900/40',
      text: 'text-indigo-700 dark:text-indigo-300',
      dot: 'bg-indigo-500',
      icon: TrendingUp,
      items: investmentCategories
    }
  ];

  const donutSlices = pillarSlices.filter(p => p.planned > 0 || totalAlloc === 0);

  // 1. Salary & Income Accounts Calculation
  const salaryBreakdown = useMemo(() => {
    const items = activePaychecks.map((p, idx) => ({
      id: p.id,
      label: p.label,
      account: p.account || (idx % 2 === 0 ? 'TD checquing account' : 'Scotiabank checquing account'),
      amount: Number(p.amount) || 0
    }));
    const totalSalary = items.reduce((sum, item) => sum + item.amount, 0);
    return {
      items,
      totalSalary: Math.round(totalSalary * 100) / 100
    };
  }, [activePaychecks]);

  // 2. Expenses Bank-Wise Calculation (Total expense only from accounts)
  const expenseBankWise = useMemo(() => {
    const monthTx = transactions.filter(t => t.date.startsWith(selectedMonth) && t.user === 'Tejas');
    const map = new Map<string, { total: number; count: number }>();

    // Seed standard accounts
    ACCOUNT_OPTIONS.forEach(acc => {
      map.set(acc, { total: 0, count: 0 });
    });

    monthTx.forEach(t => {
      const acc = t.account || 'Scotiabank Credit card';
      const cur = map.get(acc) || { total: 0, count: 0 };
      map.set(acc, {
        total: Math.round((cur.total + (Number(t.amount) || 0)) * 100) / 100,
        count: cur.count + 1
      });
    });

    // Only display accounts that have transactions/expenses
    const activeAccounts = Array.from(map.entries())
      .map(([account, data]) => ({
        account,
        amount: data.total,
        txCount: data.count
      }))
      .filter(a => a.amount > 0 || a.txCount > 0);

    const displayAccounts = activeAccounts.length > 0 ? activeAccounts : ACCOUNT_OPTIONS.map(acc => ({
      account: acc,
      amount: 0,
      txCount: 0
    }));

    const totalExpenses = displayAccounts.reduce((sum, a) => sum + a.amount, 0);

    return {
      accounts: displayAccounts,
      totalExpenses: Math.round(totalExpenses * 100) / 100
    };
  }, [transactions, selectedMonth]);

  // 3. Saved (Total Income - Total Expenses)
  const totalSaved = Math.round((salaryBreakdown.totalSalary - expenseBankWise.totalExpenses) * 100) / 100;

  return (
    <div className="space-y-4 sm:space-y-5">
      
      {/* Month & Setup Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] sm:text-xs uppercase tracking-wider font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
              Tejas&apos;s Finances
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {monthName} {year}
            </h2>
            <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => shiftMonth(selectedMonth, -1)}
                className="p-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-emerald-600 transition"
                title="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-100 px-1.5 py-0.5 focus:outline-none cursor-pointer"
                aria-label="Select month and year"
              />
              <button
                type="button"
                onClick={() => shiftMonth(selectedMonth, 1)}
                className="p-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-emerald-600 transition"
                title="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Income → Allocate money → Add expenses → Track savings
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Monthly Setup Button */}
          <button
            onClick={onOpenMonthlySetup}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 transition"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Monthly Setup</span>
          </button>

          {/* Quick Add Expense Button */}
          <button
            onClick={onOpenAddExpense}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold shadow-md shadow-emerald-500/25 active:scale-95 transition"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* 5 Core Metrics (Income, Allocated, Spent, Remaining, Expected Savings) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        
        {/* Income Card (Clickable to Edit Variable Paychecks) */}
        <div
          onClick={onOpenEditIncome}
          className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm cursor-pointer hover:border-emerald-500/50 hover:shadow-md transition group"
          title="Click to customize variable paychecks & paydays"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
              Income
            </span>
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 group-hover:underline flex items-center gap-0.5">
              <Edit3 className="w-2.5 h-2.5" />
              Edit
            </span>
          </div>
          <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono mt-1">
            {fmt(stats.income)}
          </div>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold block mt-0.5 flex items-center gap-1">
            <Clock className="w-3 h-3 shrink-0" />
            <span>Bi-weekly Thu</span>
          </span>
        </div>

        {/* Allocated */}
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Allocated
          </span>
          <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono mt-1">
            {fmt(stats.allocated)}
          </div>
          <span className="text-[10px] text-slate-400 font-semibold block mt-0.5">
            Planned budget
          </span>
        </div>

        {/* Spent */}
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Spent
          </span>
          <div className="text-lg sm:text-xl font-black text-rose-600 font-mono mt-1">
            {fmt(stats.actualExpenses)}
          </div>
          <span className="text-[10px] text-rose-500 font-semibold block mt-0.5">
            Actual costs
          </span>
        </div>

        {/* Remaining Budget */}
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Remaining
          </span>
          <div className="text-lg sm:text-xl font-black text-sky-600 dark:text-sky-400 font-mono mt-1">
            {fmt(stats.remainingBudget)}
          </div>
          <span className="text-[10px] text-sky-500 font-semibold block mt-0.5">
            Available to spend
          </span>
        </div>

        {/* Expected Savings */}
        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Expected Savings
          </span>
          <div className="text-lg sm:text-xl font-black text-purple-600 dark:text-purple-400 font-mono mt-1">
            {fmt(stats.plannedSavings)}
          </div>
          <span className="text-[10px] text-purple-500 font-semibold block mt-0.5">
            Target savings
          </span>
        </div>

      </div>

      {/* Bi-weekly Payday Schedule Strip */}
      <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-sky-500/10 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-sky-950/30 p-3 sm:p-3.5 rounded-2xl border border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-black text-xs shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Bi-Weekly Paydays (Every 2nd Thursday):
              </span>
              {isThreePaycheckMonth && (
                <span className="text-[10px] font-extrabold bg-amber-500 text-white px-2 py-0.2 rounded-full">
                  🎉 3-Paycheck Month
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              {activePaychecks.map((p) => (
                <span
                  key={p.id}
                  onClick={onOpenEditIncome}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer hover:border-emerald-500 transition"
                >
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatPaydayLabel(p.date)}:
                  </span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                    ${p.amount.toFixed(2)}
                  </span>

                </span>
              ))}
            </div>
          </div>
        </div>

        <button
          onClick={onOpenEditIncome}
          className="self-end sm:self-auto flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
        >
          <span>Adjust Paychecks</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Category Spending Limits & Over-budget Warnings */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Category Limits & Remaining Budgets
              </h3>
              <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                <GripVertical className="w-3 h-3 text-emerald-500" />
                <span>Drag to reorder</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Hold and drag cards (or use arrows) to arrange your preferred sequence
            </p>
          </div>
          
          <div className="flex items-center gap-2 self-end sm:self-auto">
            {categoryOrder.length > 0 && (
              <button
                type="button"
                onClick={resetCategoryOrder}
                className="flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition"
                title="Reset to default sequence"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset order</span>
              </button>
            )}
            <button
              onClick={onOpenMonthlySetup}
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Adjust Limits
            </button>
          </div>
        </div>

        {/* Drag and Drop Category Grid */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {orderedCategories.map((cat, idx) => {
            const isDragging = draggedIdx === idx;
            const isDragOver = dragOverIdx === idx && draggedIdx !== idx;
            const nature = getCategoryNature(cat);
            const styles = getNatureStyles(nature);

            return (
              <div
                key={cat.category}
                data-category-index={idx}
                draggable
                onDragStart={(e) => handleDragStart(e, idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDrop={(e) => handleDrop(e, idx)}
                onDragEnd={() => {
                  setDraggedIdx(null);
                  setDragOverIdx(null);
                }}
                className={`p-3.5 rounded-2xl border transition-all duration-150 relative ${
                  isDragging
                    ? 'opacity-30 scale-[0.98] border-emerald-500 shadow-inner'
                    : isDragOver
                    ? 'border-2 border-dashed border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 scale-[1.01]'
                    : cat.isOverBudget
                    ? `${styles.bgLight} border-rose-400 dark:border-rose-700 ring-1 ring-rose-400/50`
                    : `${styles.bgLight} ${styles.border}`
                }`}
              >
                {/* Category Header with Full Name, Badge, Grip Handle and Reorder Buttons */}
                <div className="flex items-center justify-between gap-1.5 mb-2">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {/* Touch / Mouse Drag Grip */}
                    <div
                      onTouchStart={() => handleTouchStart(idx)}
                      className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 p-0.5 rounded touch-none shrink-0"
                      title="Drag to reorder sequence"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </div>

                    <span className={`w-2 h-2 rounded-full shrink-0 ${styles.dot}`} />

                    <span className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white break-words">
                      {cat.category}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className={`text-[9px] px-1.5 py-0.5 font-bold rounded-md shrink-0 ${styles.badge}`}>
                      {styles.label}
                    </span>

                    {/* Move Up/Down Arrow buttons for easy 1-tap reordering */}
                    <div className="flex items-center gap-0.5 shrink-0 opacity-70 hover:opacity-100">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveCategory(idx, 'up');
                          }}
                          className="p-0.5 text-slate-400 hover:text-emerald-500 rounded"
                          title="Move up"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                      )}
                      {idx < orderedCategories.length - 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveCategory(idx, 'down');
                          }}
                          className="p-0.5 text-slate-400 hover:text-emerald-500 rounded"
                          title="Move down"
                        >
                          <ChevronRight className="w-3 h-3 rotate-90" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-slate-700/80 overflow-hidden mb-1.5">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      cat.isOverBudget
                        ? 'bg-rose-500'
                        : styles.progressBar
                    }`}
                    style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                  />
                </div>

                {/* Bottom Row: Remaining / Over Budget Warning & Spent / Planned Ratio */}
                <div className="flex items-center justify-between text-[11px] gap-2 pt-0.5">
                  {cat.isOverBudget ? (
                    <div className="flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400 min-w-0 truncate">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Over by {fmt(cat.overAmount)}</span>
                    </div>
                  ) : (
                    <div className="text-slate-500 dark:text-slate-400 min-w-0 truncate">
                      <span>Remaining: </span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                        {fmt(cat.remaining)}
                      </span>
                    </div>
                  )}

                  {/* Spent / Planned replaces % */}
                  <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                    {fmt(cat.spent)} / {fmt(cat.planned)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bank & Payment Accounts Summary */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Landmark className="w-4 h-4 text-emerald-500" />
              <span>Bank & Payment Accounts Summary</span>
            </h3>
            <p className="text-xs text-slate-400">
              Salary deposit accounts, bank-wise expenses, and net savings.
            </p>
          </div>
          <button
            onClick={onOpenMonthlySetup}
            className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            Change Accounts
          </button>
        </div>

        {/* 2-Column Grid: Left = Salary Accounts, Right = Expenses Bank-Wise */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          
          {/* 1. Salary / Income Accounts */}
          <div className="bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                <ArrowDownRight className="w-3.5 h-3.5 text-emerald-500" />
                <span>Salary & Income Accounts</span>
              </span>
              <span className="font-mono text-xs font-black text-emerald-700 dark:text-emerald-300">
                Total: {fmt(salaryBreakdown.totalSalary)}
              </span>
            </div>

            <div className="space-y-2">
              {salaryBreakdown.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="bg-white/90 dark:bg-slate-900/80 p-2.5 rounded-xl border border-emerald-100 dark:border-emerald-950/60 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 text-[10px] font-black flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="truncate">
                      <span className="font-bold text-slate-900 dark:text-white block truncate">
                        Salary-{idx + 1} account
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate block">
                        {item.account}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs shrink-0">
                    +{fmt(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Expenses Bank-Wise */}
          <div className="bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-rose-800 dark:text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
                <span>Expenses Bank-Wise</span>
              </span>
              <span className="font-mono text-xs font-black text-rose-700 dark:text-rose-300">
                Total: {fmt(expenseBankWise.totalExpenses)}
              </span>
            </div>

            <div className="space-y-2">
              {expenseBankWise.accounts.map(acc => (
                <div
                  key={acc.account}
                  className="bg-white/90 dark:bg-slate-900/80 p-2.5 rounded-xl border border-rose-100 dark:border-rose-950/60 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                    <div className="truncate">
                      <span className="font-bold text-slate-900 dark:text-white block truncate">
                        {acc.account}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {acc.txCount} {acc.txCount === 1 ? 'expense' : 'expenses'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-400 block font-normal">Total:</span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-xs">
                      {fmt(acc.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* 3. Bottom Saved Highlight Banner */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold shadow-xs">
              <PiggyBank className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white block">
                Saved (Income − Expenses)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {fmt(salaryBreakdown.totalSalary)} income − {fmt(expenseBankWise.totalExpenses)} expenses
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
              Saved :
            </span>
            <span className="font-mono text-base sm:text-lg font-black text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 px-3 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800 shadow-xs">
              {fmt(totalSaved)}
            </span>
          </div>
        </div>
      </div>

      {/* Financial Visualizations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* 1. Money Allocation Donut Chart */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <PieIcon className="w-3.5 h-3.5 text-emerald-500" />
              <span>1. Money Allocation</span>
            </h4>
            <span className="text-[10px] text-slate-400 font-mono">Planned</span>
          </div>

          <div className="flex items-center justify-center py-2">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                {donutSlices.map((slice, i) => {
                  let accumulatedPct = donutSlices.slice(0, i).reduce((sum, s) => sum + s.percentage, 0);
                  const strokeDasharray = `${slice.percentage * 2.512} ${251.2 - slice.percentage * 2.512}`;
                  const strokeDashoffset = -accumulatedPct * 2.512;
                  return (
                    <circle
                      key={slice.name}
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke={slice.color}
                      strokeWidth="15"
                      strokeDasharray={strokeDasharray}
                      strokeDashoffset={strokeDashoffset}
                      className="transition-all duration-500"
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Allocated</span>
                <span className="text-sm font-black font-mono text-slate-900 dark:text-white">
                  {fmt(stats.allocated)}
                </span>
              </div>
            </div>
          </div>

          {/* Categorized Pillars Breakdown: Savings, Expense, Investment */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            {pillarSlices.map(pillar => {
              const PillarIcon = pillar.icon;
              return (
                <div
                  key={pillar.name}
                  className={`rounded-2xl p-3 border ${pillar.bgLight} ${pillar.border} space-y-2`}
                >
                  {/* Pillar Group Header */}
                  <div className="flex items-center justify-between text-xs font-bold">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${pillar.dot}`} />
                      <PillarIcon className={`w-3.5 h-3.5 ${pillar.text}`} />
                      <span className={`font-extrabold ${pillar.text}`}>{pillar.name}</span>
                    </div>
                    <div className="font-mono text-slate-800 dark:text-slate-100">
                      {fmt(pillar.planned)}{' '}
                      <span className="text-[10px] text-slate-400 font-normal">
                        ({Math.round(pillar.percentage)}%)
                      </span>
                    </div>
                  </div>

                  {/* Individual Categories within this Pillar */}
                  <div className="space-y-1.5 pl-3 border-l-2 border-slate-200 dark:border-slate-700/60 pt-0.5">
                    {pillar.items.map(c => {
                      const pctOfPillar = pillar.planned > 0 ? (c.planned / pillar.planned) * 100 : 0;
                      return (
                        <div key={c.category} className="flex items-center justify-between text-[11px] gap-2">
                          <span className="text-slate-600 dark:text-slate-300 font-medium">
                            {c.category}
                          </span>
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {fmt(c.planned)}{' '}
                            <span className="text-[10px] text-slate-400">
                              ({Math.round(pctOfPillar)}%)
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Monthly Savings Line / Bar Trend */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-teal-500" />
              <span>2. Monthly Savings</span>
            </h4>
            <span className="text-[10px] text-teal-600 dark:text-teal-400 font-bold">Trend</span>
          </div>

          <div className="space-y-2.5 py-1">
            {history.slice(-4).map((h) => {
              const isCur = h.month === selectedMonth;
              return (
                <div
                  key={h.month}
                  onClick={() => setSelectedMonth(h.month)}
                  className={`p-2.5 rounded-2xl border transition cursor-pointer flex items-center justify-between text-xs ${
                    isCur
                      ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-300 dark:border-teal-700'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Calendar className={`w-3.5 h-3.5 ${isCur ? 'text-teal-600' : 'text-slate-400'}`} />
                    <span className="font-bold text-slate-800 dark:text-slate-200">{h.monthLabel}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-teal-600 dark:text-teal-400">
                      {fmt(h.savings)}
                    </span>
                    <span className="text-[10px] bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-bold px-1.5 py-0.2 rounded">
                      {h.savingsRate}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

    </div>
  );
};
