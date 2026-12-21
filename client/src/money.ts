// Dashboard money definitions — single source of truth for Dashboard,
// Reports and the income-vs-spending trend.
//
// Salary cycle: salary credited in the last 10 days of the previous month
// funds the selected month (e.g. credited 30 Nov, spent in December).
// A salary credited in the first 5 days of the selected month is the
// fallback. A salary credited in the last 10 days of the *selected* month
// funds next month, so it is not counted again here.
//
// Available income = that salary + other income credits in the month
// + remaining genuine credits still classified `credit_review`.
// Excluded: `transfer_in` (own-money transfers, not income) and
// `borrowing` (shown on its own card). Refunds are NOT added to available
// income because spending is already shown net of refunds — counting them
// in both places would double-count.
//
// Net cash flow = available + borrowed + transfers in
//               − spending (net of refunds) − repayments − transfers out.
//
// Budget remaining is null when no budget exists for the month: showing
// 0 − spending as a negative "remaining" was the old bug.

export type MoneyRecord = {
  kind: string;
  label: string;
  category: string;
  amount: number | string;
  date: string; // YYYY-MM-DD
};

export type SalaryInfo = {
  amount: number;
  date: string;
  source: "previous-month" | "selected-month-early";
};

export type MoneySummary = {
  salary: SalaryInfo | null;
  salaryAmount: number;
  /** Non-salary income credits in the month (incl. mid-month salary). */
  otherIncome: number;
  /** Genuine credits not yet classified beyond `credit_review`. */
  otherCredits: number;
  refunds: number;
  availableIncome: number;
  borrowed: number;
  transfersIn: number;
  transfersOut: number;
  /** Expenses net of refunds. */
  spending: number;
  repayments: number;
  budget: number;
  /** null when no budget was created for the month. */
  budgetRemaining: number | null;
  /** 0–∞ percent of budget used, null when no budget. */
  budgetUsedPct: number | null;
  netCashFlow: number;
};

const amountOf = (r: MoneyRecord) => Number(r.amount) || 0;
const isSalary = (r: MoneyRecord) =>
  r.kind === "income" &&
  amountOf(r) > 0 &&
  (r.category.trim().toLowerCase() === "salary" || /salary/i.test(r.label));

export const shiftMonthKey = (month: string, delta: number): string => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

const lastDayOfMonth = (month: string): number => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export const detectSalary = (
  records: MoneyRecord[],
  month: string,
): SalaryInfo | null => {
  const previousMonth = shiftMonthKey(month, -1);
  const prevLastDay = lastDayOfMonth(previousMonth);
  const candidates = records.filter(isSalary);
  const pickLatest = (rows: MoneyRecord[]) => {
    if (!rows.length) return null;
    const latestDate = rows.map((r) => r.date).sort().at(-1) as string;
    return {
      amount: rows
        .filter((r) => r.date === latestDate)
        .reduce((sum, r) => sum + amountOf(r), 0),
      date: latestDate,
    };
  };
  const prev = pickLatest(
    candidates.filter(
      (r) =>
        r.date.slice(0, 7) === previousMonth &&
        Number(r.date.slice(8, 10)) > prevLastDay - 10,
    ),
  );
  if (prev) return { ...prev, source: "previous-month" };
  const early = pickLatest(
    candidates.filter(
      (r) => r.date.slice(0, 7) === month && Number(r.date.slice(8, 10)) <= 5,
    ),
  );
  if (early) return { ...early, source: "selected-month-early" };
  return null;
};

export const summarizeMonth = (
  records: MoneyRecord[],
  month: string,
): MoneySummary => {
  const inMonth = records.filter((r) => r.date.slice(0, 7) === month);
  const total = (kind: string) =>
    inMonth.filter((r) => r.kind === kind).reduce((s, r) => s + amountOf(r), 0);

  const salary = detectSalary(records, month);
  const salaryAmount = salary?.amount ?? 0;
  const lastDay = lastDayOfMonth(month);
  // Income credits in the month, excluding salary that funds another month:
  // end-of-month salary (next month's money) and the early-month salary
  // already counted above. A mid-month salary credit is genuine income
  // for this month and stays in.
  const otherIncome = inMonth
    .filter((r) => r.kind === "income")
    .filter((r) => {
      if (!isSalary(r)) return true;
      const day = Number(r.date.slice(8, 10));
      if (day > lastDay - 10) return false;
      if (salary?.source === "selected-month-early" && r.date === salary.date)
        return false;
      return true;
    })
    .reduce((s, r) => s + amountOf(r), 0);
  const otherCredits = total("credit_review");
  const refunds = total("refund");
  const availableIncome = salaryAmount + otherIncome + otherCredits;
  const borrowed = total("borrowing");
  const transfersIn = total("transfer_in");
  const transfersOut = total("transfer_out");
  const spending = total("expense") - refunds;
  const repayments = total("repayment");
  const budget = total("budget");
  return {
    salary,
    salaryAmount,
    otherIncome,
    otherCredits,
    refunds,
    availableIncome,
    borrowed,
    transfersIn,
    transfersOut,
    spending,
    repayments,
    budget,
    budgetRemaining: budget > 0 ? budget - spending : null,
    budgetUsedPct: budget > 0 ? (spending / budget) * 100 : null,
    netCashFlow:
      availableIncome +
      borrowed +
      transfersIn -
      spending -
      repayments -
      transfersOut,
  };
};
