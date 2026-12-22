import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVoiceCommand } from "../../client/src/voice.ts";

const opts = { today: "2026-12-22", month: "2026-12" };
const draft = (text) => {
  const result = parseVoiceCommand(text, opts);
  assert.equal(result.action, "record", text);
  return result;
};

test("expense with merchant, category and today", () => {
  const r = draft("Add expense 500 rupees for groceries at BigBasket today");
  assert.equal(r.draft.kind, "expense");
  assert.equal(r.draft.amount, "500");
  assert.equal(r.draft.label, "BigBasket");
  assert.equal(r.draft.category, "Groceries");
  assert.equal(r.draft.date, "2026-12-22");
  assert.deepEqual(r.uncertain, []);
});

test("spent yesterday with category keyword", () => {
  const r = draft("Spent 1200 on fuel yesterday");
  assert.equal(r.draft.kind, "expense");
  assert.equal(r.draft.category, "Petrol & travel");
  assert.equal(r.draft.date, "2026-12-21");
});

test("paid person by UPI keeps label, category uncertain", () => {
  const r = draft("Paid 3000 to Rinku UPI");
  assert.equal(r.draft.kind, "expense");
  assert.equal(r.draft.label, "Rinku");
  assert.equal(r.draft.method, "UPI");
  assert.ok(r.uncertain.includes("category"));
});

test("salary and freelance income", () => {
  const salary = draft("Received salary 90000");
  assert.equal(salary.draft.kind, "income");
  assert.equal(salary.draft.category, "Salary");
  assert.equal(salary.draft.amount, "90000");
  const freelance = draft("Add income 5000 freelance");
  assert.equal(freelance.draft.kind, "income");
  assert.equal(freelance.draft.category, "Freelance");
});

test("transfer out and transfer in are distinct", () => {
  assert.equal(draft("Transfer 10000 to savings").draft.kind, "transfer_out");
  const received = draft("Received 5000 from Arun");
  assert.equal(received.draft.kind, "transfer_in");
  assert.equal(received.draft.label, "Arun");
});

test("credit card with lakh limit; due day is not the amount", () => {
  const r = draft("Add credit card HDFC limit 2 lakh due date 5th");
  assert.equal(r.draft.kind, "card");
  assert.equal(r.draft.amount, "200000");
  assert.equal(r.draft.label, "HDFC card");
  assert.ok(r.notes.some((n) => n.includes("Due day 5")));
});

test("card repayment", () => {
  const r = draft("Card repayment 20000 for HDFC card");
  assert.equal(r.draft.kind, "repayment");
  assert.equal(r.draft.amount, "20000");
  assert.match(r.draft.label, /HDFC/);
});

test("EMI per month is recurring", () => {
  const r = draft("Add EMI 5000 per month for phone");
  assert.equal(r.draft.kind, "emi");
  assert.equal(r.draft.recurring, true);
  assert.equal(r.draft.label, "Phone EMI");
});

test("budget lands on the first of the selected month", () => {
  const r = draft("Set budget 8000 for food");
  assert.equal(r.draft.kind, "budget");
  assert.equal(r.draft.category, "Food & dining");
  assert.equal(r.draft.date, "2026-12-01");
});

test("goal with decimal lakh amount", () => {
  const r = draft("Add goal bike 1.5 lakh");
  assert.equal(r.draft.kind, "goal");
  assert.equal(r.draft.amount, "150000");
  assert.equal(r.draft.label, "Bike");
});

test("number words and Hinglish amounts", () => {
  assert.equal(draft("Spent five hundred rupees on groceries").draft.amount, "500");
  assert.equal(
    draft("Paid two thousand five hundred to landlord").draft.amount,
    "2500",
  );
  assert.equal(draft("Spent paanch sau on groceries").draft.amount, "500");
  assert.equal(draft("Add expense 2k for shopping").draft.amount, "2000");
  assert.equal(draft("Add expense 1,250 for medicine").draft.amount, "1250");
});

test("explicit calendar date", () => {
  const r = draft("Paid 8000 to landlord on 15 December");
  assert.equal(r.draft.date, "2026-12-15");
  assert.equal(r.draft.category, "House rent");
});

test("missing amount is never guessed", () => {
  const r = draft("Add expense for groceries");
  assert.equal(r.draft.amount, "");
  assert.ok(r.uncertain.includes("amount"));
});

test("navigation and search commands", () => {
  assert.deepEqual(parseVoiceCommand("Show reports", opts), {
    action: "navigate",
    transcript: "Show reports",
    page: "Reports",
  });
  const search = parseVoiceCommand("Search Swiggy", opts);
  assert.equal(search.action, "search");
  assert.equal(search.query, "swiggy");
  // Record commands mentioning a page name are not hijacked.
  assert.equal(draft("Add expense 300 for reports printing").draft.kind, "expense");
});

test("empty transcript is unknown, not a record", () => {
  assert.equal(parseVoiceCommand("   ", opts).action, "unknown");
});
