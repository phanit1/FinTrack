import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSalary, summarizeMonth } from "../../client/src/money.ts";

const rec = (kind, amount, date, category = "Other", label = "x") => ({
  kind, amount, date, category, label,
});

test("no budget: budgetRemaining is null, not negative spending", () => {
  const s = summarizeMonth([rec("expense", 29066, "2026-12-10")], "2026-12");
  assert.equal(s.budget, 0);
  assert.equal(s.budgetRemaining, null);
  assert.equal(s.budgetUsedPct, null);
});

test("budget exists: remaining and % used, negative only when over", () => {
  const rows = [rec("budget", 30000, "2026-12-01"), rec("expense", 29066, "2026-12-10")];
  const s = summarizeMonth(rows, "2026-12");
  assert.equal(s.budgetRemaining, 934);
  assert.ok(Math.abs(s.budgetUsedPct - 96.89) < 0.01);
  const over = summarizeMonth([...rows, rec("expense", 2000, "2026-12-11")], "2026-12");
  assert.equal(over.budgetRemaining, -1066);
});

test("salary credited end of previous month funds selected month", () => {
  const rows = [
    rec("income", 89862, "2026-11-30", "Salary", "SALARY"),
    rec("expense", 29066, "2026-12-10"),
    rec("repayment", 879, "2026-12-12", "Card payments"),
  ];
  const s = summarizeMonth(rows, "2026-12");
  assert.equal(s.salaryAmount, 89862);
  assert.equal(s.availableIncome, 89862);
  assert.equal(s.netCashFlow, 89862 - 29066 - 879);
});

test("other credits count in available; transfers/borrowing do not", () => {
  const rows = [
    rec("income", 80000, "2026-11-30", "Salary"),
    rec("income", 5000, "2026-12-05", "Interest"),
    rec("credit_review", 19934, "2026-12-06", "Credits / review"),
    rec("transfer_in", 10000, "2026-12-07", "Transfers"),
    rec("borrowing", 20000, "2026-12-08", "Loans"),
    rec("expense", 29066, "2026-12-10"),
    rec("transfer_out", 3000, "2026-12-11", "Transfers"),
  ];
  const s = summarizeMonth(rows, "2026-12");
  assert.equal(s.otherIncome, 5000);
  assert.equal(s.otherCredits, 19934);
  assert.equal(s.availableIncome, 80000 + 5000 + 19934);
  // Net reconciles: available + borrowed + transfers in - spending - transfers out
  assert.equal(s.netCashFlow, s.availableIncome + 20000 + 10000 - 29066 - 3000);
});

test("refunds net against spending only, not double-counted in available", () => {
  const rows = [
    rec("income", 80000, "2026-11-30", "Salary"),
    rec("expense", 10000, "2026-12-10"),
    rec("refund", 1500, "2026-12-12"),
  ];
  const s = summarizeMonth(rows, "2026-12");
  assert.equal(s.spending, 8500);
  assert.equal(s.availableIncome, 80000);
  assert.equal(s.netCashFlow, 80000 - 8500);
});

test("end-of-selected-month salary is next month's money, not double counted", () => {
  const rows = [
    rec("income", 80000, "2026-11-30", "Salary"),
    rec("income", 82000, "2026-12-31", "Salary"),
  ];
  assert.equal(summarizeMonth(rows, "2026-12").availableIncome, 80000);
  assert.equal(summarizeMonth(rows, "2027-01").salaryAmount, 82000);
});

test("early-month salary fallback is counted once", () => {
  const rows = [rec("income", 80000, "2026-12-02", "Salary")];
  const s = summarizeMonth(rows, "2026-12");
  assert.equal(s.salary.source, "selected-month-early");
  assert.equal(s.availableIncome, 80000);
  assert.equal(s.otherIncome, 0);
});

test("detectSalary ignores mid-previous-month salary", () => {
  assert.equal(detectSalary([rec("income", 80000, "2026-11-15", "Salary")], "2026-12"), null);
});

import { reconcileBalance, reconcileMonth, summarizeAllTime } from "../../client/src/money.ts";

test("all-time summary separates flow kinds and ignores plans", () => {
  const rows = [
    rec("income", 1000, "2026-11-30", "Salary"),
    rec("credit_review", 200, "2026-12-02", "Credits / review"),
    rec("expense", 300, "2026-12-03", "Recipient / merchant review"),
    rec("transfer_out", 100, "2026-12-04", "Transfers"),
    rec("budget", 5000, "2026-12-01"),
    rec("goal", 9999, "2026-12-01"),
    rec("account", 12345, "2026-12-01"),
  ];
  const s = summarizeAllTime(rows);
  assert.equal(s.totalCredits, 1200);
  assert.equal(s.totalDebits, 400);
  assert.equal(s.netFlow, 800);
  assert.equal(s.transactionCount, 4);
  assert.equal(s.reviewCount, 2);
  assert.equal(s.otherCredits, 200);
});

test("reconcile: no checkpoint yet", () => {
  const r = reconcileBalance([rec("income", 100, "2026-12-01")], []);
  assert.equal(r.actual, null);
  assert.equal(r.interpretation, "none");
});

test("reconcile: opening balance shows as positive difference", () => {
  // Records explain 800 of flow, bank actually has 5000: opening money.
  const rows = [rec("income", 1000, "2026-12-01"), rec("expense", 200, "2026-12-05")];
  const r = reconcileBalance(rows, [{ amount: 5000, date: "2026-12-10" }]);
  assert.equal(r.assumedZeroOpening, true);
  assert.equal(r.estimatedAtActual, 800);
  assert.equal(r.difference, 4200);
  assert.equal(r.interpretation, "actual-higher");
});

test("reconcile: previous checkpoint anchors the estimate", () => {
  const rows = [
    rec("income", 1000, "2026-11-15"), // before anchor, ignored
    rec("expense", 300, "2026-12-05"),
    rec("expense", 50, "2026-12-20"), // after actual, projected only
  ];
  const r = reconcileBalance(rows, [
    { amount: 1000, date: "2026-11-30" },
    { amount: 650, date: "2026-12-10" },
  ]);
  assert.equal(r.estimatedAtActual, 700);
  assert.equal(r.difference, -50);
  assert.equal(r.interpretation, "actual-lower");
  assert.equal(r.estimatedNow, 600);
});

test("month reconciliation: opening + credits - debits = expected closing", () => {
  const rows = [
    rec("income", 90000, "2026-11-30", "Salary", "SALARY"),
    rec("credit_review", 5000, "2026-12-03", "Credits / review"),
    rec("expense", 20000, "2026-12-10"),
    rec("repayment", 5000, "2026-12-12", "Card payments"),
    rec("transfer_out", 10000, "2026-12-15", "Transfers"),
    rec("income", 92000, "2026-12-31", "Salary", "SALARY"),
  ];
  const r = reconcileMonth(rows, [
    { amount: 95000, date: "2026-11-30", label: "Opening" },
    { amount: 150000, date: "2026-12-31" },
  ], "2026-12");
  // Nov salary is in opening, not a December credit; Dec salary is.
  assert.equal(r.opening.amount, 95000);
  assert.equal(r.credits, 5000 + 92000);
  assert.equal(r.debits, 35000);
  assert.equal(r.expectedClosing, 95000 + 97000 - 35000);
  assert.equal(r.difference, 150000 - r.expectedClosing);
  assert.equal(r.salaryFundingMonth.amount, 90000);
  assert.equal(r.salaryCreditedInMonth, 92000);
});

test("month reconciliation: implied opening when none entered", () => {
  const rows = [rec("expense", 1000, "2026-12-05"), rec("income", 3000, "2026-12-06")];
  const r = reconcileMonth(rows, [{ amount: 2500, date: "2026-12-10" }], "2026-12");
  assert.equal(r.opening, null);
  assert.equal(r.expectedClosing, null);
  assert.equal(r.impliedOpening, 500);
  assert.equal(r.difference, null);
});

test("month reconciliation: expected at actual date ignores later rows", () => {
  const rows = [
    rec("expense", 1000, "2026-12-05"),
    rec("expense", 9999, "2026-12-25"),
  ];
  const r = reconcileMonth(rows, [
    { amount: 10000, date: "2026-11-30" },
    { amount: 9000, date: "2026-12-10" },
  ], "2026-12");
  assert.equal(r.expectedAtActual, 9000);
  assert.equal(r.difference, 0);
  assert.equal(r.interpretation, "matched");
});

import { monthPeriod, periodRecords } from "../../client/src/money.ts";

test("salary cycle: late-Nov repayments after salary count in December", () => {
  const rows = [
    rec("income", 89862, "2026-11-30", "Salary", "SALARY"),
    rec("repayment", 12000, "2026-11-30", "Card payments"),
    rec("repayment", 8000, "2026-11-30", "Card payments"),
    rec("expense", 2000, "2026-11-29", "Food & dining"), // before salary: November's
    rec("repayment", 879, "2026-12-12", "Card payments"),
    rec("expense", 5000, "2026-12-10", "Groceries"),
    rec("budget", 60000, "2026-12-01", "All"),
  ];
  const period = monthPeriod(rows, "2026-12");
  assert.equal(period.mode, "salary-cycle");
  assert.equal(period.start, "2026-11-30");
  assert.equal(period.end, "2026-12-31"); // next salary not landed yet
  const s = summarizeMonth(rows, "2026-12");
  assert.equal(s.repayments, 12000 + 8000 + 879);
  assert.equal(s.spending, 5000);
  assert.equal(s.availableIncome, 89862); // funding salary counted once
  assert.equal(s.budgetRemaining, 60000 - 5000);
  // Calendar mode keeps the old view: only the ₹879 December repayment.
  const cal = summarizeMonth(rows, "2026-12", "calendar");
  assert.equal(cal.period.mode, "calendar");
  assert.equal(cal.repayments, 879);
});

test("salary cycle ends day before next salary; next salary excluded", () => {
  const rows = [
    rec("income", 89862, "2026-11-30", "Salary"),
    rec("expense", 1000, "2026-12-30", "Groceries"),
    rec("income", 91000, "2026-12-31", "Salary"),
    rec("repayment", 7000, "2026-12-31", "Card payments"), // next cycle
    rec("expense", 500, "2027-01-05", "Groceries"),
  ];
  const period = monthPeriod(rows, "2026-12");
  assert.equal(period.nextSalaryDate, "2026-12-31");
  assert.equal(period.end, "2026-12-30");
  const dec = summarizeMonth(rows, "2026-12");
  assert.equal(dec.availableIncome, 89862);
  assert.equal(dec.spending, 1000);
  assert.equal(dec.repayments, 0);
  const jan = summarizeMonth(rows, "2027-01");
  assert.equal(jan.period.start, "2026-12-31");
  assert.equal(jan.repayments, 7000);
  assert.equal(jan.availableIncome, 91000);
});

test("salary cycle: early-month salary fallback starts cycle on credit date", () => {
  const rows = [
    rec("expense", 999, "2026-12-01", "Groceries"), // before salary landed
    rec("income", 80000, "2026-12-02", "Salary"),
    rec("repayment", 4000, "2026-12-02", "Card payments"),
    rec("budget", 50000, "2026-12-01", "All"), // budget month still counts
  ];
  const period = monthPeriod(rows, "2026-12");
  assert.equal(period.mode, "salary-cycle");
  assert.equal(period.start, "2026-12-02");
  const s = summarizeMonth(rows, "2026-12");
  assert.equal(s.spending, 0);
  assert.equal(s.repayments, 4000);
  assert.equal(s.availableIncome, 80000);
  assert.equal(s.budget, 50000);
  assert.equal(periodRecords(rows, period).length, 3);
});

test("salary cycle: no salary falls back to calendar month", () => {
  const rows = [rec("expense", 1000, "2026-12-10"), rec("repayment", 500, "2026-11-30", "Card payments")];
  const period = monthPeriod(rows, "2026-12");
  assert.equal(period.requestedMode, "salary-cycle");
  assert.equal(period.mode, "calendar");
  assert.equal(period.start, "2026-12-01");
  assert.equal(period.end, "2026-12-31");
  assert.equal(summarizeMonth(rows, "2026-12").repayments, 0);
});

test("salary cycle: year rollover Dec salary funds January", () => {
  const rows = [
    rec("income", 90000, "2026-12-31", "Salary"),
    rec("repayment", 6000, "2026-12-31", "Card payments"),
    rec("expense", 3000, "2027-01-15", "Groceries"),
    rec("income", 92000, "2027-01-31", "Salary"),
  ];
  const period = monthPeriod(rows, "2027-01");
  assert.equal(period.start, "2026-12-31");
  assert.equal(period.end, "2027-01-30");
  const s = summarizeMonth(rows, "2027-01");
  assert.equal(s.repayments, 6000);
  assert.equal(s.availableIncome, 90000);
});
