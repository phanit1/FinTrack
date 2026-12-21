import test from "node:test";
import assert from "node:assert/strict";
import { detectSalary, parseAiJson, validateBudgetPlan } from "../src/logic.js";

const salary = (date, amount, extra = {}) => ({
  kind: "income",
  category: "Salary",
  label: "Salary credit",
  amount,
  date,
  ...extra,
});

test("salary credited at end of previous month funds selected month", () => {
  const found = detectSalary([salary("2026-11-30", 120000)], "2026-12");
  assert.equal(found.amount, 120000);
  assert.equal(found.date, "2026-11-30");
  assert.equal(found.source, "previous-month");
  assert.equal(found.previousMonth, "2026-11");
});

test("latest salary credit in the window wins and same-day splits are summed", () => {
  const found = detectSalary(
    [salary("2026-11-25", 5000), salary("2026-11-30", 70000), salary("2026-11-30", 50000)],
    "2026-12",
  );
  assert.equal(found.amount, 120000);
  assert.equal(found.date, "2026-11-30");
});

test("salary label match works without Salary category; non-salary income ignored", () => {
  const found = detectSalary(
    [
      { kind: "income", category: "Other", label: "ACME SALARY NOV", amount: 90000, date: "2026-11-28" },
      { kind: "income", category: "Other", label: "Refund", amount: 999999, date: "2026-11-30" },
    ],
    "2026-12",
  );
  assert.equal(found.amount, 90000);
});

test("falls back to salary credited in first days of selected month", () => {
  const found = detectSalary([salary("2026-12-02", 110000)], "2026-12");
  assert.equal(found.source, "selected-month-early");
  assert.equal(found.amount, 110000);
});

test("mid-previous-month salary does not fund selected month", () => {
  assert.equal(detectSalary([salary("2026-11-10", 120000)], "2026-12"), null);
  assert.equal(detectSalary([], "2026-12"), null);
});

test("year rollover: December salary funds January", () => {
  const found = detectSalary([salary("2026-12-31", 100000)], "2027-01");
  assert.equal(found.previousMonth, "2026-12");
  assert.equal(found.amount, 100000);
});

test("validateBudgetPlan keeps only allowed categories with positive amounts", () => {
  const plan = validateBudgetPlan(
    {
      items: [
        { category: "groceries", amount: 15000, reason: "Usual spend" },
        { category: "Yachts", amount: 500000, reason: "Nope" },
        { category: "House rent", amount: -5 },
        { category: "Groceries", amount: 1000 },
      ],
      savings: 20000,
      notes: ["Keep an eye on dining"],
    },
    120000,
    ["Groceries", "House rent"],
  );
  assert.deepEqual(plan.items, [{ category: "Groceries", amount: 16000, reason: "Usual spend" }]);
  assert.equal(plan.total, 16000);
  assert.equal(plan.savings, 20000);
  assert.equal(plan.scaled, false);
});

test("validateBudgetPlan scales down when total + savings exceeds salary", () => {
  const plan = validateBudgetPlan(
    {
      items: [
        { category: "Groceries", amount: 60000 },
        { category: "House rent", amount: 60000 },
      ],
      savings: 60000,
    },
    90000,
    ["Groceries", "House rent"],
  );
  assert.equal(plan.scaled, true);
  assert.ok(plan.total + plan.savings <= 90000);
  assert.ok(plan.items.every((i) => i.amount > 0));
});

test("validateBudgetPlan rejects empty or invalid plans", () => {
  assert.equal(validateBudgetPlan({ items: [] }, 100000, ["Groceries"]), null);
  assert.equal(validateBudgetPlan(null, 100000, ["Groceries"]), null);
  assert.equal(validateBudgetPlan({ items: [{ category: "Groceries", amount: 10 }] }, 0, ["Groceries"]), null);
});

test("parseAiJson handles fences and surrounding text", () => {
  assert.deepEqual(parseAiJson('```json\n{"items":[]}\n```'), { items: [] });
  assert.deepEqual(parseAiJson('Here is the plan: {"savings":5} hope it helps'), { savings: 5 });
  assert.equal(parseAiJson("no json here"), null);
});
