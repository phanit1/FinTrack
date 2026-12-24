// Universal statement import: detect issuer/layout and normalise rows from
// spreadsheet matrices, delimited text and PDF-extracted text. Pure and
// testable — no I/O, no AI. Every row is previewed by the user before commit.
import { classify, closingBalance as runningClosingBalance } from "./finance.js";

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, "0");
const validYmd = (y, m, d) => {
  const date = `${y}-${pad(m)}-${pad(d)}`;
  return !Number.isNaN(Date.parse(date)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date
    ? date
    : null;
};
export const round2 = (v) => Math.round(Number(v) * 100) / 100;

// --- dates ---------------------------------------------------------------
export function parseStatementDate(value) {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime()))
    return validYmd(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  if (typeof value === "number" && value > 20000 && value < 80000) {
    // Excel serial date (days since 1899-12-30).
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    return validYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const text = String(value).trim().replace(/,/g, " ").replace(/\s+/g, " ");
  let m = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return validYmd(+m[1], +m[2], +m[3]);
  m = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) return validYmd(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = text.match(/^(\d{1,2})[-\s]([A-Za-z]{3,9})[-\s](\d{2,4})/);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()])
    return validYmd(m[3].length === 2 ? 2000 + +m[3] : +m[3], MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1]);
  m = text.match(/^([A-Za-z]{3,9})\s+(\d{1,2})\s+(\d{4})/);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()])
    return validYmd(+m[3], MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2]);
  return null;
}

// --- amounts -------------------------------------------------------------
// Returns { value: signed number, direction: 'credit'|'debit'|null } or null.
// Handles ₹/Rs/INR, Indian commas, (1,234.00) negatives, Dr/Cr suffixes, +/-.
export function parseStatementAmount(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number")
    return Number.isFinite(value) ? { value: round2(value), direction: value < 0 ? "debit" : null } : null;
  let text = String(value).trim();
  if (!text || /^[-–—]$/.test(text) || /^(nil|n\/a|na)$/i.test(text)) return null;
  let direction = null;
  const marker = text.match(/\b(cr|credit|dr|debit)\b\.?$/i) || text.match(/^(cr|credit|dr|debit)\b\.?\s*/i);
  if (marker) direction = /^(cr|credit)/i.test(marker[1]) ? "credit" : "debit";
  let negative = false;
  if (/^\(.*\)$/.test(text.replace(/\s*(cr|dr)\.?$/i, ""))) negative = true;
  text = text
    .replace(/₹/g, "")
    .replace(/\b(?:inr|rs)\b\.?/gi, "")
    .replace(/\b(?:cr|dr|credit|debit)\b\.?/gi, "")
    .replace(/[()]/g, "")
    .replace(/,/g, "")
    .trim();
  if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(text)) return null;
  let num = Number(text);
  if (!Number.isFinite(num) || Math.abs(num) >= 1e12) return null;
  if (negative) num = -Math.abs(num);
  if (num < 0 && !direction) direction = "debit";
  return { value: round2(num), direction };
}

// --- issuer / statement type ---------------------------------------------
const ISSUERS = [
  [/sbi\s*card|sbicard/i, "SBI Card", "card"],
  [/state bank of india|\bsbi\b/i, "SBI", "bank"],
  [/icici/i, "ICICI Bank", "bank"],
  [/hdfc/i, "HDFC Bank", "bank"],
  [/axis bank|\baxis\b/i, "Axis Bank", "bank"],
  [/kotak/i, "Kotak Mahindra Bank", "bank"],
  [/paytm/i, "Paytm", "wallet"],
  [/phonepe/i, "PhonePe", "wallet"],
  [/google pay|\bgpay\b/i, "Google Pay", "wallet"],
  [/amazon pay/i, "Amazon Pay", "wallet"],
  [/rbl/i, "RBL Bank", "bank"],
  [/idfc/i, "IDFC FIRST Bank", "bank"],
  [/yes bank/i, "YES Bank", "bank"],
  [/indusind/i, "IndusInd Bank", "bank"],
  [/punjab national|\bpnb\b/i, "PNB", "bank"],
  [/bank of baroda|\bbob\b/i, "Bank of Baroda", "bank"],
  [/canara/i, "Canara Bank", "bank"],
  [/union bank/i, "Union Bank", "bank"],
  [/federal bank/i, "Federal Bank", "bank"],
  [/au small finance|au bank/i, "AU Small Finance Bank", "bank"],
  [/cred\b/i, "CRED", "wallet"],
];
export function detectIssuer(text, filename = "") {
  const haystack = `${filename}\n${String(text || "").slice(0, 20000)}`;
  let issuer = "Generic statement";
  let type = "bank";
  for (const [re, name, kind] of ISSUERS) {
    if (re.test(haystack)) { issuer = name; type = kind; break; }
  }
  const cardHints = /credit card statement|card statement|total amount due|minimum amount due|payment due date|credit limit|available credit|card number|masked card/i;
  if (cardHints.test(haystack) && type !== "wallet") {
    type = "card";
    if (issuer === "HDFC Bank") issuer = "HDFC Bank Credit Card";
    if (issuer === "ICICI Bank") issuer = "ICICI Bank Credit Card";
    if (issuer === "Axis Bank") issuer = "Axis Bank Credit Card";
    if (issuer === "SBI") issuer = "SBI Card";
  }
  if (/upi statement|wallet statement|passbook/i.test(haystack) && type === "bank" && issuer === "Generic statement")
    type = "wallet";
  return { issuer, statementType: type };
}

// --- labels / kinds --------------------------------------------------------
export function cleanLabel(raw) {
  let label = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (/^upi\//i.test(label)) {
    const parts = label.split("/").map((p) => p.trim()).filter(Boolean);
    // UPI/<merchant>/<ref>/... — merchant segment is the readable label.
    if (parts[1] && !/^\d+$/.test(parts[1])) label = parts[1];
  }
  return label
    .replace(/\b\d{9,}\b/g, "[ref]")
    .replace(/([A-Za-z0-9._-]{2,})@[A-Za-z][A-Za-z0-9]{1,}/g, "$1@[ref]")
    .slice(0, 200)
    .trim();
}

export function kindFor(label, direction, statementType) {
  const credit = direction === "credit";
  if (statementType === "card") {
    if (!credit) {
      if (/finance charge|interest|late (?:payment )?fee|annual fee|joining fee|overlimit|gst|tax/i.test(label))
        return ["expense", "Fees & interest"];
      if (/\bemi\b|instalment|installment/i.test(label)) return ["expense", "EMI"];
      const [, category] = classify(label, false);
      return ["expense", category];
    }
    if (/refund|reversal|cashback|reward|chargeback/i.test(label)) return ["refund", "Refunds"];
    return ["repayment", "Card payments"];
  }
  return classify(label, credit);
}

function makeRow({ date, label, amount, direction, statementType, reference = "", balance = null }) {
  const clean = cleanLabel(label) || "Transaction";
  const [kind, category] = kindFor(clean, direction, statementType);
  return {
    date,
    label: clean,
    amount: round2(Math.abs(amount)),
    direction,
    kind,
    category,
    reference: String(reference || "").trim().slice(0, 200),
    ...(balance !== null && Number.isFinite(balance) ? { balance: round2(balance) } : {}),
  };
}

// --- header detection ------------------------------------------------------
const normHeader = (v) => String(v ?? "").toLowerCase().replace(/[^a-z]/g, "").replace(/(inr|rs)$/, "");
const COLUMN_SYNONYMS = [
  ["date", ["transactiondate", "txndate", "transdate", "postingdate", "date", "dated", "transactiondatetime", "datetime"]],
  ["valueDate", ["valuedate", "valuedt"]],
  ["description", ["transactiondetails", "description", "narration", "particulars", "transactiondescription", "details", "merchant", "payee", "remarks", "transactionremarks", "descriptionnarration", "name", "transaction"]],
  ["debit", ["debitamount", "withdrawalamount", "withdrawals", "withdrawal", "amountdebited", "debitinr", "debit", "moneyout", "paidout", "dr"]],
  ["credit", ["creditamount", "depositamount", "deposits", "deposit", "amountcredited", "creditinr", "credit", "moneyin", "receivedin", "cr"]],
  ["amount", ["transactionamount", "txnamount", "amountinr", "amount", "value", "totalamount", "amt"]],
  ["balance", ["runningbalance", "closingbalance", "availablebalance", "balanceamount", "balance", "outstandingbalance", "bal"]],
  ["type", ["transactiontype", "type", "drorcr", "drcr", "debitcredit", "creditdebit", "paidreceived"]],
  ["reference", ["referencenumber", "referenceno", "reference", "refno", "ref", "utr", "transactionid", "txnid", "upirefno", "upiref", "chqno", "chequenumber", "chequeno", "orderid", "refnochequeno", "chqrefno", "chequenumberreferencenumber"]],
];
function mapHeaderRow(row) {
  const cells = (row || []).map(normHeader);
  const columns = {};
  for (const [field, synonyms] of COLUMN_SYNONYMS) {
    for (const synonym of synonyms) {
      const idx = cells.findIndex((c, i) => c === synonym && !Object.values(columns).includes(i));
      if (idx >= 0) { columns[field] = idx; break; }
    }
  }
  // HDFC "Withdrawal Amt." -> withdrawalamount handled; "Deposit Amt." too.
  const hasMoney = columns.debit !== undefined || columns.credit !== undefined || columns.amount !== undefined;
  const score =
    (columns.date !== undefined ? 3 : 0) +
    (columns.description !== undefined ? 3 : 0) +
    (hasMoney ? 3 : 0) +
    (columns.balance !== undefined ? 1 : 0) +
    (columns.type !== undefined ? 1 : 0);
  return { columns, score, valid: columns.date !== undefined && columns.description !== undefined && hasMoney };
}
export function findHeader(matrix) {
  let best = null;
  const limit = Math.min(matrix.length, 60);
  for (let i = 0; i < limit; i++) {
    const mapped = mapHeaderRow(matrix[i]);
    if (mapped.valid && (!best || mapped.score > best.score)) best = { index: i, ...mapped };
  }
  return best;
}

const directionFromType = (value) => {
  const t = String(value ?? "").trim().toLowerCase();
  if (/^(cr|credit|credited|deposit|received|in|refund|payment received|\+)$/.test(t)) return "credit";
  if (/^(dr|debit|debited|withdrawal|paid|out|purchase|spent|-)$/.test(t)) return "debit";
  if (/credit|received|deposit/.test(t)) return "credit";
  if (/debit|paid|withdraw|purchase|spent/.test(t)) return "debit";
  return null;
};

function preambleBalances(matrix) {
  let openingBalance = null;
  let closing = null;
  for (const row of matrix.slice(0, 80)) {
    const text = (row || []).map((c) => String(c ?? "")).join(" ");
    const grab = (re) => {
      const m = text.match(re);
      if (!m) return null;
      const parsed = parseStatementAmount(m[1]);
      return parsed ? parsed.value : null;
    };
    openingBalance ??= grab(/opening balance[^0-9(+-]*(\(?-?[\d,]+(?:\.\d{1,2})?\)?\s*(?:cr|dr)?)/i);
    closing ??= grab(/(?:closing balance|total amount due|amount due)[^0-9(+-]*(\(?-?[\d,]+(?:\.\d{1,2})?\)?\s*(?:cr|dr)?)/i);
  }
  return { openingBalance, closingBalance: closing };
}

// Parse a spreadsheet-like matrix (array of row arrays).
export function parseMatrix(matrix, { filename = "", sheetName = "" } = {}) {
  const rowsIn = (matrix || []).filter((r) => Array.isArray(r));
  const blob = rowsIn.slice(0, 60).map((r) => r.map((c) => String(c ?? "")).join(" ")).join("\n");
  const { issuer, statementType } = detectIssuer(blob, filename);
  const header = findHeader(rowsIn);
  const warnings = [];
  const rejected = [];
  const rows = [];
  let statementTotals = null;
  const { openingBalance, closingBalance: preambleClosing } = preambleBalances(rowsIn);

  if (!header) {
    return { rows, rejected, issuer, statementType, headerRow: null, openingBalance, preambleClosing, statementTotals, warnings: ["No recognisable transaction header row found."] };
  }
  const col = header.columns;
  for (let i = header.index + 1; i < rowsIn.length; i++) {
    const cells = rowsIn[i] || [];
    const cell = (field) => (col[field] !== undefined ? cells[col[field]] : undefined);
    const joined = cells.map((c) => String(c ?? "")).join(" ").trim();
    if (!joined) continue;
    if (mapHeaderRow(cells).valid) continue; // repeated header (page breaks)
    const description = String(cell("description") ?? "").replace(/\s+/g, " ").trim();
    const date = parseStatementDate(cell("date")) || parseStatementDate(cell("valueDate"));
    const debit = parseStatementAmount(cell("debit"));
    const credit = parseStatementAmount(cell("credit"));
    const single = parseStatementAmount(cell("amount"));
    const balanceParsed = parseStatementAmount(cell("balance"));
    const balance = balanceParsed ? balanceParsed.value : null;

    if (!date) {
      if (/total/i.test(joined) && (debit || credit || single)) {
        statementTotals = {
          debits: debit ? Math.abs(debit.value) : null,
          credits: credit ? Math.abs(credit.value) : null,
        };
        continue;
      }
      // Multi-line narration: description-only row continues previous row.
      const onlyText = !debit && !credit && !single && description;
      if (onlyText && rows.length && !/^(page|statement|generated|this is|note|disclaimer)/i.test(description)) {
        rows[rows.length - 1].label = cleanLabel(`${rows[rows.length - 1].label} ${description}`);
        continue;
      }
      if (debit || credit || single)
        rejected.push({ row: i + 1, reason: "Amount found but date could not be read", text: joined.slice(0, 160) });
      continue;
    }

    let amount = null;
    let direction = null;
    const debitVal = debit && Math.abs(debit.value) > 0 ? Math.abs(debit.value) : 0;
    const creditVal = credit && Math.abs(credit.value) > 0 ? Math.abs(credit.value) : 0;
    if (debitVal && creditVal) {
      rejected.push({ row: i + 1, reason: "Both debit and credit amounts present", text: joined.slice(0, 160) });
      continue;
    }
    if (debitVal) { amount = debitVal; direction = "debit"; }
    else if (creditVal) { amount = creditVal; direction = "credit"; }
    else if (single && Math.abs(single.value) > 0) {
      amount = Math.abs(single.value);
      direction =
        single.direction ||
        directionFromType(cell("type")) ||
        (statementType === "card" ? "debit" : single.value < 0 ? "debit" : "credit");
      // Bank/wallet single signed amount: negative = money out (handled
      // above); positive with no marker on a bank statement is ambiguous,
      // so flag it via a warning once.
      if (!single.direction && !directionFromType(cell("type")) && statementType !== "card" && single.value > 0)
        warnings.push("Some amounts had no Dr/Cr marker and were treated as credits — check the Type column in preview.");
    }
    if (!amount) {
      if (description && !/total|opening|closing/i.test(description))
        rejected.push({ row: i + 1, reason: "Date found but no readable amount", text: joined.slice(0, 160) });
      continue;
    }
    rows.push(makeRow({
      date,
      label: description || String(cell("type") ?? "Transaction"),
      amount,
      direction,
      statementType,
      reference: cell("reference") ?? "",
      balance,
    }));
  }
  return {
    rows, rejected, issuer, statementType,
    headerRow: header.index + 1, sheetName,
    openingBalance, preambleClosing, statementTotals,
    warnings: [...new Set(warnings)],
  };
}

// --- delimited text --------------------------------------------------------
export function parseDelimited(text) {
  const lines = String(text || "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const candidates = ["\t", ",", ";", "|"];
  const delimiter = candidates
    .map((d) => ({ d, n: lines.slice(0, 20).reduce((s, l) => s + l.split(d).length - 1, 0) }))
    .sort((a, b) => b.n - a.n)[0];
  if (!delimiter || delimiter.n === 0) return lines.map((l) => [l]);
  const parseLine = (line) => {
    const out = [];
    let current = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
        else if (ch === '"') quoted = false;
        else current += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === delimiter.d) { out.push(current.trim()); current = ""; }
      else current += ch;
    }
    out.push(current.trim());
    return out;
  };
  return lines.map(parseLine);
}

// --- free text (PDF extraction / TXT) --------------------------------------
const TEXT_DATE = /(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-\s][A-Za-z]{3,9}[-\s]\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})/;
const TEXT_AMOUNT = /(?:₹|Rs\.?|INR)?\s*\(?-?\d[\d,]*\.\d{2}\)?\s*(?:Cr|Dr)?\b|(?:₹|Rs\.?|INR)\s*\(?-?\d[\d,]+\)?\s*(?:Cr|Dr)?\b/gi;

export function parseTextStatement(text, { filename = "" } = {}) {
  const { issuer, statementType } = detectIssuer(text, filename);
  const rows = [];
  const rejected = [];
  const warnings = [];
  let openingBalance = null;
  let preambleClosing = null;
  let statementTotals = null;
  let headerHasBalance = false;

  for (const [index, rawLine] of String(text || "").split(/\r?\n/).entries()) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (/opening balance/i.test(line)) {
      const amounts = [...line.matchAll(TEXT_AMOUNT)];
      if (amounts.length) openingBalance = parseStatementAmount(amounts.at(-1)[0])?.value ?? openingBalance;
      continue;
    }
    if (/closing balance|total amount due/i.test(line) && !TEXT_DATE.test(line.slice(0, 12))) {
      const amounts = [...line.matchAll(TEXT_AMOUNT)];
      if (amounts.length) preambleClosing = parseStatementAmount(amounts.at(-1)[0])?.value ?? preambleClosing;
      continue;
    }
    if (/^(date|txn date|transaction date)\b/i.test(line) && /description|narration|particulars|details/i.test(line)) {
      headerHasBalance = /balance/i.test(line);
      continue;
    }
    if (/^(page \d+|statement of|generated|this is a computer|disclaimer|note\s*:)/i.test(line)) continue;

    const dateMatch = line.match(TEXT_DATE);
    const date = dateMatch && dateMatch.index <= 4 ? parseStatementDate(dateMatch[1]) : null;
    if (!date) {
      if (/total/i.test(line)) {
        const amounts = [...line.matchAll(TEXT_AMOUNT)].map((m) => parseStatementAmount(m[0])).filter(Boolean);
        if (amounts.length >= 2)
          statementTotals = { debits: Math.abs(amounts.at(-2).value), credits: Math.abs(amounts.at(-1).value) };
        continue;
      }
      // Continuation of a wrapped narration.
      if (rows.length && line.length > 2 && !/^\d+$/.test(line) && !TEXT_AMOUNT.test(line)) {
        rows[rows.length - 1].label = cleanLabel(`${rows[rows.length - 1].label} ${line}`);
      }
      TEXT_AMOUNT.lastIndex = 0;
      continue;
    }
    const body = line.slice(dateMatch.index + dateMatch[0].length).trim();
    const amounts = [...body.matchAll(TEXT_AMOUNT)]
      .map((m) => ({ raw: m[0], index: m.index ?? 0, ...parseStatementAmount(m[0]) }))
      .filter((a) => a.value !== undefined && Number.isFinite(a.value));
    if (!amounts.length) {
      rejected.push({ row: index + 1, reason: "Date found but no readable amount", text: line.slice(0, 160) });
      continue;
    }
    let txn = null;
    let balance = null;
    let direction = null;
    const marked = amounts.find((a) => a.direction);
    if (amounts.length >= 3) {
      // debit | credit | balance columns (one of debit/credit is 0.00)
      const [a, b, bal] = amounts.slice(-3);
      balance = bal.value;
      if (Math.abs(a.value) > 0 && Math.abs(b.value) === 0) { txn = a; direction = "debit"; }
      else if (Math.abs(b.value) > 0 && Math.abs(a.value) === 0) { txn = b; direction = "credit"; }
      else if (marked) { txn = marked; direction = marked.direction; }
      else { txn = amounts.at(-2); }
    } else if (amounts.length === 2) {
      txn = amounts[0];
      balance = amounts[1].value;
      direction = txn.direction;
    } else {
      txn = amounts[0];
      direction = txn.direction;
    }
    if (!txn || Math.abs(txn.value) === 0) {
      rejected.push({ row: index + 1, reason: "Amount is zero or unreadable", text: line.slice(0, 160) });
      continue;
    }
    if (!direction) {
      if (/payment received|thank you for your payment/i.test(body)) direction = "credit";
      else if (/paid to|payment to|sent to/i.test(body)) direction = "debit";
      else if (/received from|money received/i.test(body)) direction = "credit";
      else if (statementType === "card") direction = "debit";
      else if (txn.value < 0) direction = "debit";
      else {
        direction = "debit";
        warnings.push("Some PDF rows had no Dr/Cr marker and were treated as debits — check the Type column in preview.");
      }
    }
    let label = body;
    for (const a of amounts) label = label.replace(a.raw, " ");
    label = label.replace(/\b(?:cr|dr)\b\.?/gi, " ").replace(/\s+/g, " ").trim();
    const refMatch = body.match(/\b\d{12,}\b/);
    rows.push(makeRow({
      date, label: label || "Transaction", amount: txn.value, direction,
      statementType, reference: refMatch ? refMatch[0] : "", balance,
    }));
  }
  // Only keep the trailing-amount-as-balance assumption when it behaves
  // like a running balance (or a header said so); otherwise drop balances
  // so a wrong closing balance is never offered.
  if (rows.some((r) => Number.isFinite(r.balance)) && !headerHasBalance) {
    const check = runningClosingBalance(rows.map((r) => ({ ...r, kind: r.direction === "credit" ? "income" : "expense" })));
    if (!check) for (const r of rows) delete r.balance;
  }
  return {
    rows, rejected, issuer, statementType, headerRow: null,
    openingBalance, preambleClosing, statementTotals,
    warnings: [...new Set(warnings)],
  };
}

// --- duplicates -------------------------------------------------------------
const normaliseLabel = (label) =>
  String(label || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\b\d+\b/g, " ").replace(/\s+/g, " ").trim();
function labelSimilarity(a, b) {
  const ta = new Set(normaliseLabel(a).split(" ").filter((t) => t.length > 2));
  const tb = new Set(normaliseLabel(b).split(" ").filter((t) => t.length > 2));
  if (!ta.size || !tb.size) return normaliseLabel(a) === normaliseLabel(b) ? 1 : 0;
  const overlap = [...ta].filter((t) => tb.has(t)).length;
  return overlap / Math.min(ta.size, tb.size);
}
const sameTxn = (a, b) =>
  a.date === b.date &&
  Math.abs(Number(a.amount) - Number(b.amount)) < 0.005 &&
  ((a.reference && b.reference && String(a.reference) === String(b.reference)) ||
    labelSimilarity(a.label, b.label) >= 0.6);

export function markDuplicates(rows, existing = []) {
  const seen = [];
  for (const row of rows) {
    if (existing.some((e) => sameTxn(row, e))) row.duplicate = "existing";
    else if (seen.some((s) => sameTxn(row, s))) row.duplicate = "file";
    else row.duplicate = null;
    seen.push(row);
  }
  return rows;
}

// --- summary / reconciliation ----------------------------------------------
export function summariseImport(parsed) {
  const rows = parsed.rows || [];
  const credits = rows.filter((r) => r.direction === "credit");
  const debits = rows.filter((r) => r.direction === "debit");
  const sum = (list) => round2(list.reduce((s, r) => s + Number(r.amount || 0), 0));
  const creditTotal = sum(credits);
  const debitTotal = sum(debits);
  let closing = null;
  if (parsed.statementType !== "card") {
    closing = runningClosingBalance(
      rows.map((r) => ({ ...r, kind: r.direction === "credit" ? "income" : "expense" })),
    );
    if (!closing && parsed.preambleClosing !== null && parsed.preambleClosing !== undefined && rows.length) {
      const latest = rows.map((r) => r.date).sort().at(-1);
      closing = { amount: parsed.preambleClosing, date: latest };
    }
  }
  let reconciliation = null;
  if (parsed.openingBalance !== null && parsed.openingBalance !== undefined && closing) {
    const expected = round2(parsed.openingBalance + creditTotal - debitTotal);
    reconciliation = {
      openingBalance: parsed.openingBalance,
      expectedClosing: expected,
      closingBalance: closing.amount,
      difference: round2(closing.amount - expected),
      matches: Math.abs(closing.amount - expected) < 0.01,
    };
  }
  const totalsCheck = parsed.statementTotals
    ? {
        statementDebits: parsed.statementTotals.debits,
        statementCredits: parsed.statementTotals.credits,
        debitsMatch:
          parsed.statementTotals.debits === null || Math.abs(parsed.statementTotals.debits - debitTotal) < 0.01,
        creditsMatch:
          parsed.statementTotals.credits === null || Math.abs(parsed.statementTotals.credits - creditTotal) < 0.01,
      }
    : null;
  return {
    count: rows.length,
    creditCount: credits.length,
    debitCount: debits.length,
    creditTotal,
    debitTotal,
    duplicateCount: rows.filter((r) => r.duplicate).length,
    rejectedCount: (parsed.rejected || []).length,
    closingBalance: closing,
    statementClosing: parsed.preambleClosing ?? null,
    openingBalance: parsed.openingBalance ?? null,
    reconciliation,
    totalsCheck,
  };
}

// Validate Gemini-extracted rows (scanned PDF fallback). Strict shape,
// amounts/dates re-parsed here — model output is never trusted as-is.
export function validateAiStatementRows(payload, statementType = "bank") {
  const list = Array.isArray(payload) ? payload : payload?.transactions;
  if (!Array.isArray(list)) return { rows: [], rejected: [{ row: 0, reason: "AI returned no transaction list", text: "" }] };
  const rows = [];
  const rejected = [];
  list.slice(0, 5000).forEach((item, i) => {
    const date = parseStatementDate(item?.date);
    const parsedAmount = parseStatementAmount(item?.amount);
    const direction =
      directionFromType(item?.direction) ||
      directionFromType(item?.type) ||
      parsedAmount?.direction ||
      (statementType === "card" ? "debit" : null);
    if (!date || !parsedAmount || Math.abs(parsedAmount.value) === 0 || !direction) {
      rejected.push({ row: i + 1, reason: "AI row missing a readable date, amount or direction", text: JSON.stringify(item).slice(0, 160) });
      return;
    }
    const balance = parseStatementAmount(item?.balance);
    rows.push(makeRow({
      date,
      label: item?.description || item?.label || "Transaction",
      amount: parsedAmount.value,
      direction,
      statementType,
      reference: item?.reference || "",
      balance: balance ? balance.value : null,
    }));
  });
  return { rows, rejected };
}
