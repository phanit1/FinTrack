export function cycle(month,closingDay,dueDay){const [y,m]=month.split('-').map(Number);const date=(offset,day)=>new Date(Date.UTC(y,m-1+offset,day)).toISOString().slice(0,10);return {closing:date(0,closingDay),due:date(dueDay<=closingDay?1:0,dueDay)}}
const pdfDate = /(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})|\b(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})\b/;
const pdfAmount = /(?:₹|INR|Rs\.?\s*)?-?\d[\d,]*(?:\.\d{1,2})?/gi;
const pdfCredit = /\b(?:CR|CREDIT|CREDITED|DEPOSIT)\b/i;
const pdfDebit = /\b(?:DR|DEBIT|DEBITED|WITHDRAWAL|WITHDRAWN)\b/i;

function parsePdfDate(value) {
  const match = value.match(pdfDate);
  if (!match) return null;
  const date = match[4]
    ? `${match[4]}-${match[5].padStart(2, "0")}-${match[6].padStart(2, "0")}`
    : `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return !isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
    ? { date, index: match.index ?? 0, length: match[0].length }
    : null;
}

function parsePdfAmount(value) {
  return Number(value.replace(/[^\d.-]/g, "").replaceAll(",", ""));
}

export function extractRows(text) {
  return text.split(/\r?\n/).flatMap((line) => {
    const date = parsePdfDate(line);
    if (!date) return [];
    const body = line.slice(date.index + date.length).trim();
    const matches = [...body.matchAll(pdfAmount)]
      .map((match) => ({ value: parsePdfAmount(match[0]), index: match.index ?? 0 }))
      .filter((match) => Number.isFinite(match.value));
    if (!matches.length) return [];

    const credit = pdfCredit.test(body);
    const debit = pdfDebit.test(body);
    const marker = credit ? pdfCredit.exec(body) : debit ? pdfDebit.exec(body) : null;
    const markedAmount = marker
      ? matches.filter((match) => match.index <= (marker.index ?? 0)).at(-1)
      : null;
    const nonZero = matches.filter((match) => match.value > 0);
    const selected = markedAmount || nonZero[0] || matches[0];
    if (!selected || selected.value <= 0) return [];

    const label = body
      .replace(pdfAmount, " ")
      .replace(/\b(?:CR|CREDIT|CREDITED|DEPOSIT|DR|DEBIT|DEBITED|WITHDRAWAL|WITHDRAWN)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!label) return [];

    return [{ date: date.date, label: label.slice(0, 200), amount: selected.value, kind: credit && !debit ? "income" : "expense", reference: "" }];
  });
}

// --- AI monthly budget planner ---
// Salary-cycle rule: salary credited in the last ~10 days of the previous
// month funds the selected month's budget (e.g. credited 30 Nov, spent in
// December). If none is found there, a salary credited in the first few
// days of the selected month is used instead and flagged as such.
const monthKey = (date) => String(date).slice(0, 7);
export function shiftMonth(month, offset) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return d.toISOString().slice(0, 7);
}
const isSalaryRecord = (r) =>
  r &&
  r.kind === "income" &&
  Number(r.amount) > 0 &&
  /^\d{4}-\d{2}-\d{2}$/.test(String(r.date)) &&
  (String(r.category || "").trim().toLowerCase() === "salary" ||
    /salary/i.test(String(r.label || "")));

export function detectSalary(records, month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "")) return null;
  const previousMonth = shiftMonth(month, -1);
  const candidates = (records || []).filter(isSalaryRecord);
  // Latest credit date wins; credits split across rows on that date are summed.
  const pickLatest = (rows) => {
    if (!rows.length) return null;
    const latestDate = rows.map((r) => r.date).sort().at(-1);
    const amount = rows
      .filter((r) => r.date === latestDate)
      .reduce((sum, r) => sum + Number(r.amount), 0);
    return { amount: Math.round(amount * 100) / 100, date: latestDate };
  };
  const prevEnd = new Date(Date.UTC(...(() => { const [y, m] = previousMonth.split("-").map(Number); return [y, m, 0]; })()));
  const windowStart = new Date(prevEnd.getTime() - 9 * 86400000).toISOString().slice(0, 10);
  const prevRows = candidates.filter(
    (r) => monthKey(r.date) === previousMonth && r.date >= windowStart,
  );
  const prev = pickLatest(prevRows);
  if (prev) return { ...prev, source: "previous-month", month, previousMonth };
  const earlyRows = candidates.filter(
    (r) => monthKey(r.date) === month && Number(r.date.slice(8, 10)) <= 5,
  );
  const early = pickLatest(earlyRows);
  if (early) return { ...early, source: "selected-month-early", month, previousMonth };
  return null;
}

export function parseAiJson(text) {
  if (typeof text !== "string") return null;
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

// Sanitise an AI budget plan: only allowed categories, positive amounts,
// merged duplicates, and total + savings never above salary (scaled down
// proportionally, flagged via `scaled`, when the AI overshoots).
export function validateBudgetPlan(raw, salary, allowedCategories) {
  if (!raw || typeof raw !== "object" || !(Number(salary) > 0)) return null;
  const allowed = new Map(
    (allowedCategories || []).map((c) => [String(c).trim().toLowerCase(), String(c).trim()]),
  );
  const byCategory = new Map();
  for (const item of Array.isArray(raw.items) ? raw.items.slice(0, 30) : []) {
    const category = allowed.get(String(item?.category || "").trim().toLowerCase());
    const amount = Number(item?.amount);
    if (!category || !Number.isFinite(amount) || amount <= 0) continue;
    const existing = byCategory.get(category);
    const reason = String(item?.reason || "").trim().slice(0, 160);
    if (existing) {
      existing.amount += amount;
      if (!existing.reason && reason) existing.reason = reason;
    } else {
      byCategory.set(category, { category, amount, reason });
    }
  }
  let items = [...byCategory.values()].slice(0, 20);
  if (!items.length) return null;
  let savings = Number(raw.savings);
  if (!Number.isFinite(savings) || savings < 0) savings = 0;
  const totalOf = () => items.reduce((sum, i) => sum + i.amount, 0);
  let scaled = false;
  if (totalOf() + savings > salary) {
    const factor = salary / (totalOf() + savings);
    items = items.map((i) => ({ ...i, amount: Math.floor(i.amount * factor) }));
    savings = Math.floor(savings * factor);
    scaled = true;
  }
  items = items
    .map((i) => ({ ...i, amount: Math.round(i.amount) }))
    .filter((i) => i.amount > 0);
  savings = Math.round(savings);
  if (!items.length) return null;
  // Rounding must not push the plan back over salary.
  while (totalOf() + savings > salary && savings > 0) savings -= 1;
  while (totalOf() + savings > salary) {
    const largest = items.reduce((a, b) => (b.amount > a.amount ? b : a));
    largest.amount -= 1;
    items = items.filter((i) => i.amount > 0);
    if (!items.length) return null;
  }
  const notes = (Array.isArray(raw.notes) ? raw.notes : [])
    .map((n) => String(n || "").trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 5);
  return { items, total: totalOf(), savings, notes, scaled };
}
