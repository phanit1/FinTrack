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
