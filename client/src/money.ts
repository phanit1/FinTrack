// Dashboard money definitions — single source of truth for Dashboard,
// Reports and the income-vs-spending trend.
//
// Salary cycle: salary credited in the last 10 days of the previous month
// funds the selected month (e.g. credited 30 Nov, spent in December).
// A salary credited in the first 5 days of the selected month is the
// fallback. A salary credited in the last 10 days of the *selected* month
// funds next month, so it is not counted again here.
//
// Salary-cycle period (default): every transaction from that salary
// credit date belongs to the month the salary funds — card repayments
// made on 30/31 Nov right after salary are December transactions, not
// November ones. The cycle ends the day before the next salary credit
// (the one funding next month); if that hasn't landed yet it ends on
// the last day of the selected calendar month. Calendar mode keeps the
// plain 1st–month-end window. Budget records themselves always belong
// to their budget month (dated the 1st), in both modes.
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

export type MonthPeriodMode = "salary-cycle" | "calendar";

export type MonthPeriod = {
  month: string;
  /** What the user asked for. */
  requestedMode: MonthPeriodMode;
  /** Effective mode: salary-cycle falls back to calendar with no salary. */
  mode: MonthPeriodMode;
  start: string; // YYYY-MM-DD inclusive
  end: string; // YYYY-MM-DD inclusive
  salary: SalaryInfo | null;
  /** Next salary credit (funds next month); cycle ends the day before. */
  nextSalaryDate: string | null;
};

export type MoneySummary = {
  period: MonthPeriod;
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

const addDays = (date: string, days: number): string => {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
};

const monthEndDate = (month: string): string =>
  `${month}-${String(lastDayOfMonth(month)).padStart(2, "0")}`;

/**
 * The date window a selected month covers. Salary-cycle (default):
 * salary credit date → day before next salary credit, or the selected
 * month's last day when the next salary hasn't landed yet. No salary
 * detected → calendar month. Calendar mode is always 1st–month-end.
 */
export const monthPeriod = (
  records: MoneyRecord[],
  month: string,
  requestedMode: MonthPeriodMode = "salary-cycle",
): MonthPeriod => {
  const salary = detectSalary(records, month);
  const calendar: MonthPeriod = {
    month,
    requestedMode,
    mode: "calendar",
    start: `${month}-01`,
    end: monthEndDate(month),
    salary,
    nextSalaryDate: null,
  };
  if (requestedMode !== "salary-cycle" || !salary) return calendar;
  const nextSalary = detectSalary(records, shiftMonthKey(month, 1));
  const nextSalaryDate =
    nextSalary && nextSalary.date > salary.date ? nextSalary.date : null;
  return {
    month,
    requestedMode,
    mode: "salary-cycle",
    start: salary.date,
    end: nextSalaryDate ? addDays(nextSalaryDate, -1) : monthEndDate(month),
    salary,
    nextSalaryDate,
  };
};

/** Records belonging to a period: flow records by cycle dates, budget
 *  records by their budget month (they're dated the 1st of that month,
 *  which can precede an early-month salary credit). */
export const periodRecords = <T extends MoneyRecord>(
  records: T[],
  period: MonthPeriod,
): T[] =>
  records.filter((r) =>
    r.kind === "budget"
      ? r.date.slice(0, 7) === period.month
      : r.date >= period.start && r.date <= period.end,
  );

export const summarizeMonth = (
  records: MoneyRecord[],
  month: string,
  mode: MonthPeriodMode = "salary-cycle",
): MoneySummary => {
  const period = monthPeriod(records, month, mode);
  const inMonth = periodRecords(records, period);
  const total = (kind: string) =>
    inMonth.filter((r) => r.kind === kind).reduce((s, r) => s + amountOf(r), 0);

  const salary = period.salary;
  const salaryAmount = salary?.amount ?? 0;
  const lastDay = lastDayOfMonth(month);
  // Income credits in the period, excluding salary that funds another
  // month: the funding salary itself (already counted above — in cycle
  // mode its credit date is inside the period), the next salary, and any
  // end-of-selected-month salary (next month's money). A mid-cycle
  // salary-labelled credit is genuine income for this month and stays in.
  const otherIncome = inMonth
    .filter((r) => r.kind === "income")
    .filter((r) => {
      if (!isSalary(r)) return true;
      if (salary && r.date === salary.date) return false;
      if (period.nextSalaryDate && r.date === period.nextSalaryDate)
        return false;
      const day = Number(r.date.slice(8, 10));
      if (r.date.slice(0, 7) === month && day > lastDay - 10) return false;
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
    period,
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

// ---------------------------------------------------------------------------
// Balance reconciliation — monthly flow is NOT a bank balance.
//
// The dashboard cards above describe one month's recorded flow. A bank
// balance is cumulative: opening balance + every credit − every debit
// across all months (and it only matches reality when every account,
// card, cash movement and opening amount is recorded exactly once).
//
// Balance checkpoints are balances the user knows are real on a date
// (typed in, or a statement's closing balance). The latest checkpoint is
// the "actual balance". The estimate for that same date starts from the
// previous checkpoint (the anchor) and adds recorded flow after it; with
// no previous checkpoint it assumes ₹0 before the first recorded
// transaction, which is exactly where an unrecorded opening balance
// shows up as a positive difference.
// ---------------------------------------------------------------------------

/** Kinds that move money into the bank account. */
export const CREDIT_KINDS = [
  "income",
  "borrowing",
  "transfer_in",
  "credit_review",
  "refund",
] as const;
/** Kinds that move money out of the bank account. */
export const DEBIT_KINDS = ["expense", "repayment", "transfer_out"] as const;
// Everything else (budget, card, emi, insurance, goal, account) is a plan
// or a record, not a bank movement: EMI/insurance/card records are planned
// obligations, and the actual payment is recorded as expense/repayment.

export const REVIEW_CATEGORIES = [
  "Recipient / merchant review",
  "Credits / review",
  "Transfers / review",
  "",
] as const;

const creditKindSet = new Set<string>(CREDIT_KINDS);
const debitKindSet = new Set<string>(DEBIT_KINDS);
const reviewCategorySet = new Set<string>(REVIEW_CATEGORIES);

/** Signed bank movement for a record; 0 for non-flow records. */
export const signedFlowAmount = (r: MoneyRecord): number => {
  if (creditKindSet.has(r.kind)) return amountOf(r);
  if (debitKindSet.has(r.kind)) return -amountOf(r);
  return 0;
};

export type AllTimeSummary = {
  transactionCount: number;
  firstDate: string | null;
  lastDate: string | null;
  /** Totals per flow kind, all time. */
  byKind: Record<string, number>;
  totalCredits: number;
  totalDebits: number;
  /** totalCredits − totalDebits across every recorded month. */
  netFlow: number;
  /** Credits still classified credit_review (may really be transfers etc). */
  otherCredits: number;
  transfersIn: number;
  transfersOut: number;
  /** Transactions still in a review placeholder category. */
  reviewCount: number;
  reviewAmount: number;
};

export const summarizeAllTime = (records: MoneyRecord[]): AllTimeSummary => {
  const byKind: Record<string, number> = {};
  let totalCredits = 0;
  let totalDebits = 0;
  let transactionCount = 0;
  let reviewCount = 0;
  let reviewAmount = 0;
  let firstDate: string | null = null;
  let lastDate: string | null = null;
  for (const r of records) {
    const signed = signedFlowAmount(r);
    if (!signed && !creditKindSet.has(r.kind) && !debitKindSet.has(r.kind))
      continue;
    transactionCount += 1;
    byKind[r.kind] = (byKind[r.kind] || 0) + amountOf(r);
    if (signed >= 0) totalCredits += amountOf(r);
    else totalDebits += amountOf(r);
    if (reviewCategorySet.has((r.category || "").trim())) {
      reviewCount += 1;
      reviewAmount += amountOf(r);
    }
    if (!firstDate || r.date < firstDate) firstDate = r.date;
    if (!lastDate || r.date > lastDate) lastDate = r.date;
  }
  return {
    transactionCount,
    firstDate,
    lastDate,
    byKind,
    totalCredits,
    totalDebits,
    netFlow: totalCredits - totalDebits,
    otherCredits: byKind.credit_review || 0,
    transfersIn: byKind.transfer_in || 0,
    transfersOut: byKind.transfer_out || 0,
    reviewCount,
    reviewAmount,
  };
};

export type BalanceCheckpoint = {
  id?: string;
  amount: number | string;
  date: string; // YYYY-MM-DD, balance at end of this date
  label?: string;
  source?: string;
  created_at?: string;
};

export type BalanceReconciliation = {
  /** Latest known-real balance, null when none entered yet. */
  actual: { amount: number; date: string; label: string } | null;
  /** Previous checkpoint used as the estimate's starting point. */
  anchor: { amount: number; date: string; label: string } | null;
  /** True when the estimate assumes ₹0 before the first transaction. */
  assumedZeroOpening: boolean;
  /** Recorded credits/debits between anchor (exclusive) and actual date. */
  flowCredits: number;
  flowDebits: number;
  flowNet: number;
  /** Anchor + recorded flow up to the actual balance date. */
  estimatedAtActual: number | null;
  /** actual − estimated. Positive: money in bank that records don't explain. */
  difference: number | null;
  interpretation: "none" | "matched" | "actual-higher" | "actual-lower";
  /** Actual balance plus recorded flow after its date (today's estimate). */
  estimatedNow: number | null;
  flowAfterActual: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export const reconcileBalance = (
  records: MoneyRecord[],
  checkpoints: BalanceCheckpoint[],
): BalanceReconciliation => {
  const sorted = [...checkpoints]
    .filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.date) && Number.isFinite(Number(c.amount)))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        String(a.created_at || "").localeCompare(String(b.created_at || "")),
    );
  const latest = sorted.at(-1);
  if (!latest) {
    return {
      actual: null,
      anchor: null,
      assumedZeroOpening: true,
      flowCredits: 0,
      flowDebits: 0,
      flowNet: 0,
      estimatedAtActual: null,
      difference: null,
      interpretation: "none",
      estimatedNow: null,
      flowAfterActual: 0,
    };
  }
  const actual = {
    amount: Number(latest.amount),
    date: latest.date,
    label: latest.label || "",
  };
  const previous = sorted.at(-2);
  const anchor = previous
    ? { amount: Number(previous.amount), date: previous.date, label: previous.label || "" }
    : null;
  let flowCredits = 0;
  let flowDebits = 0;
  let flowAfterActual = 0;
  for (const r of records) {
    const signed = signedFlowAmount(r);
    if (!signed) continue;
    if (r.date > actual.date) {
      flowAfterActual += signed;
    } else if (!anchor || r.date > anchor.date) {
      if (signed > 0) flowCredits += signed;
      else flowDebits += -signed;
    }
  }
  const flowNet = flowCredits - flowDebits;
  const estimatedAtActual = round2((anchor?.amount ?? 0) + flowNet);
  const difference = round2(actual.amount - estimatedAtActual);
  return {
    actual,
    anchor,
    assumedZeroOpening: !anchor,
    flowCredits: round2(flowCredits),
    flowDebits: round2(flowDebits),
    flowNet: round2(flowNet),
    estimatedAtActual,
    difference,
    interpretation:
      Math.abs(difference) < 1
        ? "matched"
        : difference > 0
          ? "actual-higher"
          : "actual-lower",
    estimatedNow: round2(actual.amount + flowAfterActual),
    flowAfterActual: round2(flowAfterActual),
  };
};

// ---------------------------------------------------------------------------
// Month reconciliation — the owner's mental model, done with real dates:
//
//   Opening balance (start of month)
//   + every credit dated in the month
//   − every debit dated in the month (expenses, repayments, transfers
//     out, cash withdrawals — they are all transfer_out/expense/repayment)
//   = Expected closing balance, compared with the actual balance entered.
//
// This deliberately uses transaction dates, NOT the salary-cycle budget
// allocation: salary credited 30 Nov is December's available income for
// budgeting, but it was already sitting in the 1 Dec opening balance, so
// counting it again as a December credit would double-count it. Salary
// credited at the end of the selected month IS a credit in this view
// (it raises the closing balance) even though it funds next month's budget.
// ---------------------------------------------------------------------------

export type MonthReconciliation = {
  month: string;
  /** Balance at start of month, derived from the latest checkpoint
   *  before the month plus recorded flow up to month start. */
  opening: { amount: number; checkpointDate: string; checkpointAmount: number } | null;
  credits: number;
  debits: number;
  net: number;
  creditsByKind: Record<string, number>;
  debitsByKind: Record<string, number>;
  /** Opening + full-month net. Null when opening is unknown. */
  expectedClosing: number | null;
  /** Latest actual balance entered inside the month, if any. */
  actual: { amount: number; date: string } | null;
  /** Opening + flow from month start up to the actual balance date. */
  expectedAtActual: number | null;
  /** actual − expectedAtActual: missing/unrecorded or misclassified. */
  difference: number | null;
  interpretation: "none" | "matched" | "actual-higher" | "actual-lower";
  /** When opening is unknown but actual is known: actual − net to date. */
  impliedOpening: number | null;
  /** Salary-cycle amounts, for the double-counting explainer. */
  salaryFundingMonth: SalaryInfo | null;
  salaryCreditedInMonth: number;
};

export const reconcileMonth = (
  records: MoneyRecord[],
  checkpoints: BalanceCheckpoint[],
  month: string,
): MonthReconciliation => {
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(lastDayOfMonth(month)).padStart(2, "0")}`;
  const sorted = [...checkpoints]
    .filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.date) && Number.isFinite(Number(c.amount)))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        String(a.created_at || "").localeCompare(String(b.created_at || "")),
    );
  const openingCheckpoint = sorted.filter((c) => c.date < monthStart).at(-1);
  let opening: MonthReconciliation["opening"] = null;
  if (openingCheckpoint) {
    let flowToMonthStart = 0;
    for (const r of records) {
      if (r.date > openingCheckpoint.date && r.date < monthStart)
        flowToMonthStart += signedFlowAmount(r);
    }
    opening = {
      amount: round2(Number(openingCheckpoint.amount) + flowToMonthStart),
      checkpointDate: openingCheckpoint.date,
      checkpointAmount: Number(openingCheckpoint.amount),
    };
  }
  const creditsByKind: Record<string, number> = {};
  const debitsByKind: Record<string, number> = {};
  let credits = 0;
  let debits = 0;
  let salaryCreditedInMonth = 0;
  const actualCheckpoint = sorted
    .filter((c) => c.date >= monthStart && c.date <= monthEnd)
    .at(-1);
  const actual = actualCheckpoint
    ? { amount: Number(actualCheckpoint.amount), date: actualCheckpoint.date }
    : null;
  let netToActual = 0;
  for (const r of records) {
    if (r.date.slice(0, 7) !== month) continue;
    const signed = signedFlowAmount(r);
    if (!signed) continue;
    if (signed > 0) {
      credits += signed;
      creditsByKind[r.kind] = (creditsByKind[r.kind] || 0) + signed;
    } else {
      debits += -signed;
      debitsByKind[r.kind] = (debitsByKind[r.kind] || 0) - signed;
    }
    if (actual && r.date <= actual.date) netToActual += signed;
    if (isSalary(r)) salaryCreditedInMonth += amountOf(r);
  }
  const net = credits - debits;
  const expectedClosing = opening ? round2(opening.amount + net) : null;
  const expectedAtActual =
    opening && actual ? round2(opening.amount + netToActual) : null;
  const difference =
    actual && expectedAtActual !== null
      ? round2(actual.amount - expectedAtActual)
      : null;
  return {
    month,
    opening,
    credits: round2(credits),
    debits: round2(debits),
    net: round2(net),
    creditsByKind,
    debitsByKind,
    expectedClosing,
    actual,
    expectedAtActual,
    difference,
    interpretation:
      difference === null
        ? "none"
        : Math.abs(difference) < 1
          ? "matched"
          : difference > 0
            ? "actual-higher"
            : "actual-lower",
    impliedOpening:
      !opening && actual ? round2(actual.amount - netToActual) : null,
    salaryFundingMonth: detectSalary(records, month),
    salaryCreditedInMonth: round2(salaryCreditedInMonth),
  };
};
