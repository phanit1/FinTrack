import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseMatrix, parseDelimited, parseTextStatement, parseStatementDate,
  parseStatementAmount, detectIssuer, markDuplicates, summariseImport,
  validateAiStatementRows,
} from "../src/statement.js";

test("date and amount primitives", () => {
  assert.equal(parseStatementDate("31/12/2026"), "2026-12-31");
  assert.equal(parseStatementDate("05-Jan-26"), "2026-01-05");
  assert.equal(parseStatementDate("2026-12-05"), "2026-12-05");
  assert.equal(parseStatementDate("05.12.2026"), "2026-12-05");
  assert.equal(parseStatementDate("Dec 5, 2026"), "2026-12-05");
  assert.equal(parseStatementDate("32/13/2026"), null);
  assert.deepEqual(parseStatementAmount("₹1,25,000.50"), { value: 125000.5, direction: null });
  assert.deepEqual(parseStatementAmount("(1,234.00)"), { value: -1234, direction: "debit" });
  assert.deepEqual(parseStatementAmount("500.00 Cr"), { value: 500, direction: "credit" });
  assert.deepEqual(parseStatementAmount("-250"), { value: -250, direction: "debit" });
  assert.equal(parseStatementAmount("-"), null);
});

test("issuer detection", () => {
  assert.deepEqual(detectIssuer("SBI Card statement Total Amount Due"), { issuer: "SBI Card", statementType: "card" });
  assert.equal(detectIssuer("HDFC Bank Credit Card Statement").statementType, "card");
  assert.equal(detectIssuer("Paytm UPI Statement").issuer, "Paytm");
  assert.equal(detectIssuer("ICICI Bank").issuer, "ICICI Bank");
});

test("ICICI spreadsheet with preamble, header synonyms and balance", () => {
  const parsed = parseMatrix([
    ["ICICI Bank Statement"],
    ["Account Number", "XXXX1234"],
    ["Opening Balance", "10,000.00"],
    ["S No.", "Value Date", "Transaction Date", "Cheque Number", "Transaction Remarks", "Withdrawal Amount (INR)", "Deposit Amount (INR)", "Balance (INR)"],
    ["1", "30/11/2026", "30/11/2026", "", "SALARY ACME", "0.00", "90,000.00", "1,00,000.00"],
    ["2", "01/12/2026", "01/12/2026", "", "UPI/SWIGGY/ref123", "500.00", "0.00", "99,500.00"],
    ["", "", "", "", "Total", "500.00", "90,000.00", ""],
  ], { filename: "icici.xlsx" });
  assert.equal(parsed.issuer, "ICICI Bank");
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[1].label, "SWIGGY");
  assert.equal(parsed.rows[1].direction, "debit");
  assert.equal(parsed.rows[0].kind, "income");
  assert.equal(parsed.rows[0].category, "Salary");
  const summary = summariseImport(parsed);
  assert.equal(summary.debitTotal, 500);
  assert.equal(summary.creditTotal, 90000);
  assert.equal(summary.closingBalance.amount, 99500);
});

test("SBI bank layout with Ref No and Dr/Cr columns", () => {
  const parsed = parseMatrix([
    ["State Bank of India"],
    ["Txn Date", "Value Date", "Description", "Ref No./Cheque No.", "Debit", "Credit", "Balance"],
    ["02/12/2026", "02/12/2026", "UPI/DR/123456789012/ZOMATO", "123456789012", "750.00", "", "4,250.00"],
    ["03/12/2026", "03/12/2026", "NEFT SALARY", "NEFT123", "", "50,000.00", "54,250.00"],
    ["04/12/2026", "04/12/2026", "BROKEN ROW", "", "not-a-number", "", ""],
  ]);
  assert.equal(parsed.issuer, "SBI");
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].reference, "123456789012");
  assert.equal(parsed.rejected.length, 1);
});

test("SBI Card: purchases expense, payment received repayment, refund, fee", () => {
  const parsed = parseMatrix([
    ["SBI Card Credit Card Statement", "Total Amount Due", "12,345.00"],
    ["Date", "Transaction Details", "Amount"],
    ["05/12/2026", "AMAZON INDIA", "2,499.00"],
    ["06/12/2026", "PAYMENT RECEIVED - THANK YOU", "10,000.00 Cr"],
    ["07/12/2026", "REFUND FLIPKART", "999.00 Cr"],
    ["08/12/2026", "FINANCE CHARGE", "450.00"],
    ["09/12/2026", "EMI AMAZON", "1,500.00"],
  ]);
  assert.equal(parsed.statementType, "card");
  assert.deepEqual(parsed.rows.map((r) => r.kind), ["expense", "repayment", "refund", "expense", "expense"]);
  assert.equal(parsed.rows[3].category, "Fees & interest");
  assert.equal(parsed.rows[4].category, "EMI");
  // Card closing due is never offered as a bank-balance checkpoint.
  assert.equal(summariseImport(parsed).closingBalance, null);
});

test("HDFC card text PDF rows with Cr marker", () => {
  const parsed = parseTextStatement([
    "HDFC Bank Credit Card Statement",
    "Date Transaction Details Amount",
    "05/12/2026 SWIGGY BANGALORE 640.00",
    "06/12/2026 PAYMENT RECEIVED 15,000.00 Cr",
    "07/12/2026 NETFLIX 649.00",
  ].join("\n"));
  assert.equal(parsed.statementType, "card");
  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.rows[1].kind, "repayment");
  assert.equal(parsed.rows[0].amount, 640);
});

test("Paytm wallet CSV via delimited parsing, signed amounts", () => {
  const csv = [
    "Paytm UPI Statement",
    "Date,Transaction Details,Amount,UPI Ref No",
    '01/12/2026,"Paid to Chai Point",-120.00,123456789012',
    '02/12/2026,"Received from Arun",500.00,123456789013',
  ].join("\n");
  const parsed = parseMatrix(parseDelimited(csv), { filename: "paytm.csv" });
  assert.equal(parsed.issuer, "Paytm");
  assert.equal(parsed.statementType, "wallet");
  assert.equal(parsed.rows[0].direction, "debit");
  assert.equal(parsed.rows[1].direction, "credit");
});

test("generic CSV with amount + type column and multi-line narration", () => {
  const parsed = parseMatrix([
    ["Date", "Description", "Amount", "Type"],
    ["2026-12-01", "Grocery store", "1,200.00", "Debit"],
    ["", "weekly vegetables", "", ""],
    ["2026-12-02", "Freelance payment", "8,000.00", "Credit"],
  ]);
  assert.equal(parsed.rows.length, 2);
  assert.match(parsed.rows[0].label, /weekly vegetables/);
  assert.equal(parsed.rows[1].direction, "credit");
});

test("bank PDF text with debit/credit/balance columns and continuation", () => {
  const parsed = parseTextStatement([
    "ICICI Bank Statement",
    "Date Remarks Withdrawal Deposit Balance",
    "01/12/2026 UPI/SWIGGY 500.00 0.00 9,500.00",
    "02/12/2026 SALARY ACME LTD 0.00 90,000.00 99,500.00",
    "03/12/2026 ATM CASH WDL 2,000.00 0.00 97,500.00",
  ].join("\n"));
  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.rows[1].kind, "income");
  assert.equal(summariseImport(parsed).closingBalance.amount, 97500);
});

test("duplicate detection: existing and within-file, similar labels", () => {
  const rows = [
    { date: "2026-12-01", label: "SWIGGY BANGALORE", amount: 500, direction: "debit", reference: "" },
    { date: "2026-12-01", label: "Swiggy Bangalore UPI", amount: 500, direction: "debit", reference: "" },
    { date: "2026-12-02", label: "ZOMATO", amount: 300, direction: "debit", reference: "" },
  ];
  const existing = [{ date: "2026-12-02", label: "Zomato order", amount: 300, reference: "" }];
  markDuplicates(rows, existing);
  assert.equal(rows[0].duplicate, null);
  assert.equal(rows[1].duplicate, "file");
  assert.equal(rows[2].duplicate, "existing");
});

test("AI-extracted rows are strictly validated", () => {
  const { rows, rejected } = validateAiStatementRows({
    transactions: [
      { date: "2026-12-01", description: "SWIGGY", amount: 500, direction: "debit" },
      { date: "not-a-date", description: "BROKEN", amount: 100, direction: "debit" },
      { date: "2026-12-02", description: "SALARY", amount: "90,000.00", direction: "credit" },
    ],
  }, "bank");
  assert.equal(rows.length, 2);
  assert.equal(rejected.length, 1);
  assert.equal(rows[1].kind, "income");
});

test("reconciliation against opening and closing balance", () => {
  const parsed = parseMatrix([
    ["Generic Bank", "Opening Balance", "1,000.00"],
    ["Date", "Description", "Debit", "Credit", "Balance"],
    ["01/12/2026", "SHOP", "200.00", "", "800.00"],
    ["02/12/2026", "SALARY", "", "5,000.00", "5,800.00"],
  ]);
  const summary = summariseImport(parsed);
  assert.equal(summary.reconciliation.matches, true);
  assert.equal(summary.closingBalance.amount, 5800);
});
