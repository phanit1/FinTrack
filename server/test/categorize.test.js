import test from "node:test";
import assert from "node:assert/strict";
import {
  maskLabel,
  merchantKey,
  validateCategorization,
  catchAllCategorization,
  transactionKnownCategories,
  reviewCategories,
  categorizeGroupKey,
  groupCategorizeTransactions,
  chunkCategorizeGroups,
  splitCategorizeBatch,
  expandCategorizedGroup,
} from "../src/logic.js";

test("maskLabel masks digit sequences, emails, UPI handles and long refs", () => {
  const masked = maskLabel(
    "UPI/ZOMATO/123456789012 paid rahul.sharma@okhdfcbank card 4321 8765 2109 ref TXN987654321 mail a.b@example.com",
  );
  assert.ok(!/\d{4,}/.test(masked), masked);
  assert.ok(!masked.includes("@"), masked);
  assert.ok(!masked.includes("TXN987654321"), masked);
  assert.match(masked, /ZOMATO/);
  assert.match(masked, /\[ref\]/);
});

test("maskLabel keeps short numbers and handles non-strings", () => {
  assert.equal(maskLabel("EMI 12 of 24"), "EMI 12 of 24");
  assert.equal(maskLabel(null), "");
  assert.equal(maskLabel(42), "");
});

test("merchantKey strips UPI prefixes, refs, digits and case", () => {
  assert.equal(merchantKey("UPI/ZOMATO/123456789012"), "zomato");
  assert.equal(merchantKey("upi/dr/9988776655/Zomato Ltd"), "zomato");
  assert.equal(merchantKey("POS 4321 SWIGGY BANGALORE"), "swiggy bangalore");
  assert.equal(merchantKey("NEFT CR ACME TECHNOLOGIES SALARY"), "acme technologies salary");
  assert.equal(merchantKey("IMPS/P2A/123456/RAHUL SHARMA"), "rahul sharma");
});

test("merchantKey is stable across label variations of one merchant", () => {
  assert.equal(
    merchantKey("UPI/BLINKIT/111122223333"),
    merchantKey("UPI payment to Blinkit 44445555"),
  );
});

test("merchantKey returns '' for generic labels and caps at four tokens", () => {
  assert.equal(merchantKey("UPI PAYMENT 123456"), "");
  assert.equal(merchantKey("Payment"), "");
  assert.equal(merchantKey(""), "");
  assert.equal(merchantKey(null), "");
  assert.equal(
    merchantKey("ONE TWO THREE FOUR FIVE SIX"),
    "one two three four",
  );
});

const tx = (extra = {}) => ({ kind: "expense", ...extra });

test("validateCategorization whitelists categories with canonical spelling", () => {
  const results = validateCategorization(
    {
      results: [
        { index: 0, category: "groceries", kind: "expense", confidence: 0.9, reason: "Food app" },
        { index: 1, category: "Yachts", kind: "expense", confidence: 0.9 },
        { index: 2, category: "Recipient / merchant review", kind: "expense" },
      ],
    },
    [tx(), tx(), tx()],
    [...transactionKnownCategories, "Recipient / merchant review"],
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].category, "Groceries");
  assert.equal(results[0].source, "ai");
  assert.equal(results[0].currentKind, "expense");
  assert.equal(results[0].kindChanged, false);
});

test("validateCategorization clamps confidence, defaults invalid, slices reason", () => {
  const results = validateCategorization(
    {
      results: [
        { index: 0, category: "Groceries", confidence: 1.7, reason: "x".repeat(300) },
        { index: 1, category: "Groceries", confidence: -2 },
        { index: 2, category: "Groceries", confidence: "high" },
        { index: 3, category: "Groceries" },
      ],
    },
    [tx(), tx(), tx(), tx()],
    transactionKnownCategories,
  );
  assert.deepEqual(results.map((r) => r.confidence), [1, 0, 0.5, 0.5]);
  assert.equal(results[0].reason.length, 160);
});

test("validateCategorization dedupes and drops bad indexes", () => {
  const results = validateCategorization(
    {
      results: [
        { index: 0, category: "Groceries" },
        { index: 0, category: "Shopping" },
        { index: 5, category: "Groceries" },
        { index: -1, category: "Groceries" },
        { index: 1.5, category: "Groceries" },
        { index: "1", category: "Groceries" },
        null,
      ],
    },
    [tx(), tx()],
    transactionKnownCategories,
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].category, "Groceries");
  assert.deepEqual(validateCategorization(null, [tx()], transactionKnownCategories), []);
  assert.deepEqual(validateCategorization({ results: "nope" }, [tx()], transactionKnownCategories), []);
});

test("validateCategorization maps pending rows back to caller index/id", () => {
  const results = validateCategorization(
    { results: [{ index: 0, category: "Groceries", kind: "expense" }] },
    [{ index: 7, id: "rec-1", kind: "expense" }],
    transactionKnownCategories,
  );
  assert.equal(results[0].index, 7);
  assert.equal(results[0].id, "rec-1");
});

test("salary credit resolves credit_review to income", () => {
  const [r] = validateCategorization(
    { results: [{ index: 0, category: "Salary", kind: "income", confidence: 0.95 }] },
    [tx({ kind: "credit_review" })],
    transactionKnownCategories,
  );
  assert.equal(r.kind, "income");
  assert.equal(r.kindChanged, true);
});

test("card bill payment resolves expense to repayment", () => {
  const [r] = validateCategorization(
    { results: [{ index: 0, category: "Card payments", kind: "repayment" }] },
    [tx()],
    transactionKnownCategories,
  );
  assert.equal(r.kind, "repayment");
  assert.equal(r.kindChanged, true);
});

test("transfers only change kind in the matching money direction", () => {
  const out = validateCategorization(
    { results: [{ index: 0, category: "Transfers", kind: "transfer_out" }] },
    [tx()],
    transactionKnownCategories,
  )[0];
  assert.equal(out.kind, "transfer_out");

  const wrongDirection = validateCategorization(
    { results: [{ index: 0, category: "Transfers", kind: "transfer_in" }] },
    [tx()],
    transactionKnownCategories,
  )[0];
  assert.equal(wrongDirection.kind, "expense");
  assert.equal(wrongDirection.kindChanged, false);

  const incoming = validateCategorization(
    { results: [{ index: 0, category: "Transfers", kind: "transfer_in" }] },
    [tx({ kind: "credit_review" })],
    transactionKnownCategories,
  )[0];
  assert.equal(incoming.kind, "transfer_in");

  const incomingWrong = validateCategorization(
    { results: [{ index: 0, category: "Transfers", kind: "transfer_out" }] },
    [tx({ kind: "credit_review" })],
    transactionKnownCategories,
  )[0];
  assert.equal(incomingWrong.kind, "credit_review");
});

test("disallowed flips are rejected: expense never becomes income", () => {
  const [r] = validateCategorization(
    { results: [{ index: 0, category: "Salary", kind: "income" }] },
    [tx()],
    transactionKnownCategories,
  );
  assert.equal(r.kind, "expense");
  assert.equal(r.kindChanged, false);

  const [refundAsExpense] = validateCategorization(
    { results: [{ index: 0, category: "Groceries", kind: "expense" }] },
    [tx({ kind: "refund" })],
    transactionKnownCategories,
  );
  assert.equal(refundAsExpense.kind, "refund");
});

test("credit_review may resolve to refund or borrowing; unsafe kinds ignored", () => {
  const results = validateCategorization(
    {
      results: [
        { index: 0, category: "Refunds", kind: "refund" },
        { index: 1, category: "Borrowing", kind: "borrowing" },
        { index: 2, category: "Groceries", kind: "budget" },
      ],
    },
    [tx({ kind: "credit_review" }), tx({ kind: "credit_review" }), tx()],
    transactionKnownCategories,
  );
  assert.deepEqual(results.map((r) => r.kind), ["refund", "borrowing", "expense"]);
});

test("known categories cover income/transfer side and exclude review categories", () => {
  for (const c of ["Salary", "Other income", "Transfers", "Cash withdrawals", "EMI & loans", "Utilities", "Education", "Investments", "Refunds", "Borrowing", "Travel & transport"])
    assert.ok(transactionKnownCategories.includes(c), c);
  for (const c of reviewCategories)
    assert.ok(!transactionKnownCategories.includes(c), c);
});

test('catch-all always gives a real category, never a review placeholder', () => {
  const expense = catchAllCategorization({ index: 2, id: 'x', kind: 'expense' });
  assert.equal(expense.category, 'Other expenses');
  assert.equal(expense.kind, 'expense');
  assert.equal(expense.confidence, 0.3);
  const credit = catchAllCategorization({ index: 3, kind: 'credit_review' });
  assert.equal(credit.category, 'Other income');
  assert.equal(credit.kind, 'income');
  assert.equal(credit.kindChanged, true);
  const transfer = catchAllCategorization({ index: 4, kind: 'transfer_out' });
  assert.equal(transfer.category, 'Transfers');
  for (const r of [expense, credit, transfer])
    assert.ok(!reviewCategories.includes(r.category));
  assert.ok(transactionKnownCategories.includes('Other expenses'));
  assert.ok(transactionKnownCategories.includes('Other income'));
});

test("categorizeGroupKey groups by merchant and kind/direction", () => {
  assert.equal(
    categorizeGroupKey({ label: "UPI/ZOMATO/123456789012", kind: "expense" }),
    categorizeGroupKey({ label: "upi payment to Zomato 99887766", kind: "expense" }),
  );
  assert.notEqual(
    categorizeGroupKey({ label: "UPI/ZOMATO/123456789012", kind: "expense" }),
    categorizeGroupKey({ label: "UPI/ZOMATO/123456789012", kind: "refund" }),
  );
  assert.equal(categorizeGroupKey({ label: "UPI PAYMENT 123456", kind: "expense" }), "");
});

test("groupCategorizeTransactions dedupes repeated merchants, keeps order", () => {
  const rows = [
    { index: 0, id: "a", label: "UPI/ZOMATO/111122223333", kind: "expense" },
    { index: 1, id: "b", label: "UPI/AIRTEL/444455556666", kind: "expense" },
    { index: 2, id: "c", label: "Zomato Ltd payment 77778888", kind: "expense" },
    { index: 3, id: "d", label: "UPI/ZOMATO/999900001111", kind: "refund" },
    { index: 4, id: "e", label: "UPI PAYMENT 123456", kind: "expense" },
    { index: 5, id: "f", label: "UPI PAYMENT 654321", kind: "expense" },
    { index: 6, id: "g", label: "IMPS/P2A/123456/RINKU", kind: "expense" },
    { index: 7, id: "h", label: "IMPS/P2A/654321/Rinku", kind: "expense" },
  ];
  const groups = groupCategorizeTransactions(rows);
  // zomato expense, airtel, zomato refund, two generic singletons, rinku
  assert.equal(groups.length, 6);
  assert.deepEqual(groups[0].rows.map((r) => r.id), ["a", "c"]);
  assert.equal(groups[0].representative.id, "a");
  assert.deepEqual(groups.at(-1).rows.map((r) => r.id), ["g", "h"]);
  assert.equal(groups.reduce((sum, g) => sum + g.rows.length, 0), rows.length);
  assert.deepEqual(groupCategorizeTransactions(null), []);
});

test("chunkCategorizeGroups makes 25-item batches by default", () => {
  const groups = Array.from({ length: 847 }, (_, i) => ({ key: `m${i}`, rows: [{}] }));
  const batches = chunkCategorizeGroups(groups);
  assert.equal(batches.length, Math.ceil(847 / 25));
  assert.ok(batches.every((b) => b.length <= 25));
  assert.equal(batches.at(-1).length, 847 % 25);
  assert.deepEqual(chunkCategorizeGroups([], 25), []);
  assert.equal(chunkCategorizeGroups(groups.slice(0, 3), 0).length, 1); // invalid size falls back to 25
});

test("splitCategorizeBatch halves until singletons", () => {
  assert.deepEqual(splitCategorizeBatch([1, 2, 3, 4, 5]).map((b) => b.length), [3, 2]);
  assert.deepEqual(splitCategorizeBatch([1, 2]), [[1], [2]]);
  assert.deepEqual(splitCategorizeBatch([1]), [[1]]);
  assert.deepEqual(splitCategorizeBatch([]), []);
  // Repeated splitting always terminates at singletons covering all items.
  let batches = [Array.from({ length: 25 }, (_, i) => i)];
  while (batches.some((b) => b.length > 1))
    batches = batches.flatMap((b) => (b.length > 1 ? splitCategorizeBatch(b) : [b]));
  assert.equal(batches.length, 25);
  assert.deepEqual(batches.flat().sort((a, b) => a - b), Array.from({ length: 25 }, (_, i) => i));
});

test("expandCategorizedGroup maps one result to every row in the group", () => {
  const group = {
    key: "zomato|expense",
    representative: { index: 0, id: "a", kind: "expense" },
    rows: [
      { index: 0, id: "a", kind: "expense" },
      { index: 5, id: "c", kind: "expense" },
    ],
  };
  const expanded = expandCategorizedGroup(
    { index: 0, id: "a", category: "Food & dining", kind: "expense", currentKind: "expense", confidence: 0.9, source: "ai" },
    group,
  );
  assert.deepEqual(expanded.map((r) => [r.index, r.id, r.category, r.groupSize]), [
    [0, "a", "Food & dining", 2],
    [5, "c", "Food & dining", 2],
  ]);
  assert.deepEqual(expandCategorizedGroup(null, group), []);
});
