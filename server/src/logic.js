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

// --- AI transaction categorisation ---
// Import/review rows carry placeholder "review" categories until a human (or
// the AI, with consent) assigns a real one. Review categories are never valid
// AI/learned output.
export const reviewCategories = [
  "Recipient / merchant review",
  "Credits / review",
  "Transfers / review",
];
const reviewCategorySet = new Set(reviewCategories.map((c) => c.toLowerCase()));

// Kinds a categorisation may assign/keep. Obligation/planning kinds (card,
// emi, insurance, budget, goal, account) are not transaction kinds.
export const categorizeKinds = [
  "expense", "income", "repayment", "transfer_in", "transfer_out",
  "refund", "borrowing", "credit_review",
];
const categorizeKindSet = new Set(categorizeKinds);
const moneyOutKinds = new Set(["expense", "repayment", "transfer_out"]);
const moneyInKinds = new Set(["income", "credit_review", "refund", "transfer_in", "borrowing"]);

// Baseline category whitelist for transactions (the endpoint merges in the
// user's own existing categories). Extends the budget planner's list with
// income/transfer/credit-side categories.
export const transactionKnownCategories = [
  "Salary", "Other income", "Interest & dividends", "Refunds", "Borrowing",
  "Transfers", "Cash withdrawals",
  "Food & dining", "Groceries", "Petrol & travel", "Travel & transport",
  "House rent", "Utilities", "Internet & mobile", "Subscriptions",
  "Insurance", "Term life insurance", "Health insurance",
  "EMI & loans", "Phone EMI", "Card payments",
  "Healthcare", "Education", "Investments", "Savings", "Emergency reserve",
  "Shopping & movies", "Shopping", "Personal expenses", "Entertainment",
  "Gifts & donations", "Fees & charges", "Taxes", "Other expenses",
];

// Mask identifiers in a transaction label before it leaves the server:
// emails, UPI handles (name@bank), long alphanumeric references, and digit
// sequences of 4+ (account/card/phone/UTR numbers, including grouped forms).
export function maskLabel(label) {
  if (typeof label !== "string") return "";
  return label
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[ref]")
    .replace(/[A-Za-z0-9._-]{2,}@[A-Za-z][A-Za-z0-9]{1,}/g, "[ref]")
    .replace(/\b(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{8,}\b/g, "[ref]")
    .replace(/\b\d+(?:[ -]\d+){2,}\b/g, "[ref]")
    .replace(/\d{4,}(?:[ -]\d+)*/g, "[ref]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

const merchantNoiseTokens = new Set([
  // Payment rails / statement boilerplate
  "upi", "imps", "neft", "rtgs", "pos", "mmt", "ach", "nach", "ecs", "si", "p2a", "p2p",
  "txn", "txns", "ref", "refno", "utr", "rrn", "id", "no", "number",
  "payment", "payments", "pay", "paid", "debit", "credit", "debited",
  "credited", "dr", "cr", "transfer", "transfers", "trf", "cheque", "chq",
  "atm", "ac", "acct", "account", "amt", "amount", "rs", "inr",
  // Corporate / web filler
  "bank", "ltd", "limited", "pvt", "private", "india", "com", "www",
  "http", "https", "the", "and", "for", "to", "from", "by", "via", "on",
  "of", "a", "an", "your", "you",
]);
const genericMerchantKeys = new Set([
  "other", "misc", "miscellaneous", "unknown", "review", "transaction",
  "purchase", "spent", "received", "money",
]);

// Normalised merchant key for learned rules: lowercase, payment-type noise,
// digits, references and punctuation stripped, first ~4 meaningful tokens.
// Returns "" when nothing distinctive remains (too generic to learn from).
export function merchantKey(label) {
  if (typeof label !== "string") return "";
  const tokens = label
    .toLowerCase()
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+/g, " ")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    // Long alphanumeric tokens are references (UTR/IFSC-style), not names.
    .filter((t) => !(t.length >= 8 && /\d/.test(t)) && !merchantNoiseTokens.has(t))
    .map((t) => t.replace(/\d+/g, ""))
    .filter((t) => t.length >= 2 && !merchantNoiseTokens.has(t));
  const key = tokens.slice(0, 4).join(" ");
  if (key.length < 3 || genericMerchantKeys.has(key)) return "";
  return key;
}

// Decide whether an AI-proposed kind change is safe. Direction must be
// consistent (money-in kinds never become money-out kinds or vice versa),
// and only clear cases may change kind at all; otherwise the current kind
// is kept. See README "Gemini AI transaction categorisation".
function safeCategorizedKind(currentKind, proposedKind, category) {
  if (!categorizeKindSet.has(proposedKind) || proposedKind === currentKind)
    return currentKind;
  const moneyOut = moneyOutKinds.has(currentKind);
  const moneyIn = moneyInKinds.has(currentKind);
  if (category === "Salary" && proposedKind === "income" && moneyIn) return "income";
  if (category === "Card payments" && proposedKind === "repayment" && moneyOut)
    return "repayment";
  if (category === "Transfers" && proposedKind === "transfer_out" && moneyOut)
    return "transfer_out";
  if (category === "Transfers" && proposedKind === "transfer_in" && moneyIn)
    return "transfer_in";
  if (
    currentKind === "credit_review" &&
    ["income", "refund", "transfer_in", "borrowing"].includes(proposedKind)
  )
    return proposedKind;
  if (currentKind === "expense" && ["repayment", "transfer_out"].includes(proposedKind))
    return proposedKind;
  return currentKind;
}

// Sanitise parsed AI categorisation JSON. `raw` is {results:[...]} where
// each result's `index` is the position in `transactions` (the list sent to
// the AI). Output rows carry the transaction's own `index`/`id` when present
// (so a filtered/pending subset maps back to the caller's rows), the
// canonical category spelling, clamped confidence, and the safe kind.
// Invalid/duplicate/out-of-range rows are dropped.
export function validateCategorization(raw, transactions, allowedCategories) {
  if (!raw || typeof raw !== "object" || !Array.isArray(transactions)) return [];
  const allowed = new Map();
  for (const c of allowedCategories || []) {
    const name = String(c || "").trim();
    if (name && !reviewCategorySet.has(name.toLowerCase()))
      allowed.set(name.toLowerCase(), name);
  }
  const seen = new Set();
  const results = [];
  for (const item of Array.isArray(raw.results) ? raw.results : []) {
    const position = item?.index;
    if (!Number.isInteger(position) || position < 0 || position >= transactions.length)
      continue;
    if (seen.has(position)) continue;
    const category = allowed.get(String(item?.category || "").trim().toLowerCase());
    if (!category) continue;
    seen.add(position);
    const tx = transactions[position] || {};
    const currentKind = categorizeKindSet.has(tx.currentKind)
      ? tx.currentKind
      : categorizeKindSet.has(tx.kind)
        ? tx.kind
        : "expense";
    const proposedKind = String(item?.kind || "").trim().toLowerCase();
    const kind = safeCategorizedKind(currentKind, proposedKind, category);
    const rawConfidence =
      typeof item?.confidence === "number" ||
      (typeof item?.confidence === "string" && item.confidence.trim() !== "")
        ? Number(item.confidence)
        : NaN;
    const confidence = Number.isFinite(rawConfidence)
      ? Math.min(1, Math.max(0, rawConfidence))
      : 0.5;
    results.push({
      index: Number.isInteger(tx.index) ? tx.index : position,
      id: tx.id ?? null,
      category,
      kind,
      currentKind,
      kindChanged: kind !== currentKind,
      confidence,
      reason: String(item?.reason || "").trim().slice(0, 160),
      source: "ai",
    });
  }
  return results.sort((a, b) => a.index - b.index);
}

// Last-resort real category when the AI omits a transaction even after a
// retry: every transaction must end in a proper category, never a review
// placeholder. Direction-based catch-all, low confidence, user approves in
// preview before anything is saved.
export function catchAllCategorization(tx) {
  const currentKind = categorizeKindSet.has(tx?.kind) ? tx.kind : "expense";
  let category = "Other expenses";
  let kind = currentKind;
  if (currentKind === "transfer_in" || currentKind === "transfer_out") {
    category = "Transfers";
  } else if (moneyInKinds.has(currentKind)) {
    category = "Other income";
    if (currentKind === "credit_review") kind = "income";
  }
  return {
    index: Number.isInteger(tx?.index) ? tx.index : 0,
    id: tx?.id ?? null,
    category,
    kind,
    currentKind,
    kindChanged: kind !== currentKind,
    confidence: 0.3,
    reason: "AI could not identify this confidently — placed in a catch-all category for your review.",
    source: "ai",
    catchAll: true,
  };
}


// Group transactions that will categorise identically: same normalised
// merchant, same kind (which also fixes money direction). Repeated
// merchants (food apps, recharge, the same person) are sent to the AI
// once and the result is mapped back to every row in the group — this is
// what keeps an 847-row review backlog to a manageable number of AI
// items. Labels with no distinctive merchant key stay in their own group.
export function categorizeGroupKey(tx) {
  const key = merchantKey(tx?.label);
  if (!key) return "";
  const kind = categorizeKindSet.has(tx?.kind) ? tx.kind : "expense";
  return `${key}|${kind}`;
}

export function groupCategorizeTransactions(transactions) {
  const groups = [];
  const byKey = new Map();
  (Array.isArray(transactions) ? transactions : []).forEach((tx, position) => {
    const key = categorizeGroupKey(tx);
    if (key && byKey.has(key)) {
      byKey.get(key).rows.push(tx);
      return;
    }
    const group = {
      key: key || `__row_${Number.isInteger(tx?.index) ? tx.index : position}`,
      representative: tx,
      rows: [tx],
    };
    groups.push(group);
    if (key) byKey.set(key, group);
  });
  return groups;
}

// Split grouped items into AI batches (25 unique merchants by default:
// small enough that one Gemini call answers well inside its timeout).
export function chunkCategorizeGroups(groups, size = 25) {
  const batchSize = Math.max(1, Math.floor(Number(size)) || 25);
  const batches = [];
  const list = Array.isArray(groups) ? groups : [];
  for (let start = 0; start < list.length; start += batchSize)
    batches.push(list.slice(start, start + batchSize));
  return batches;
}

// Halve a failed batch for retry; a single item cannot split further.
export function splitCategorizeBatch(batch) {
  const list = Array.isArray(batch) ? batch : [];
  if (list.length <= 1) return list.length ? [list] : [];
  const middle = Math.ceil(list.length / 2);
  return [list.slice(0, middle), list.slice(middle)];
}

// Map one representative result back to every row in its group, keeping
// each row's own index/id/current kind for preview and apply.
export function expandCategorizedGroup(result, group) {
  if (!result || !group?.rows?.length) return [];
  return group.rows.map((row) => ({
    ...result,
    index: Number.isInteger(row?.index) ? row.index : result.index,
    id: row?.id ?? null,
    currentKind: categorizeKindSet.has(row?.kind) ? row.kind : result.currentKind,
    kindChanged: result.kind !== (categorizeKindSet.has(row?.kind) ? row.kind : result.currentKind),
    groupSize: group.rows.length,
  }));
}

// --- AI provider resilience ---
// Env values pasted into dashboards often carry stray whitespace/newlines.
export const cleanEnv = (value) => String(value ?? "").trim();

// Gemini free-tier model availability varies by project/key, so a single
// configured model name can 404 even with a valid key. Try the configured
// model first, then known Flash-Lite/Flash fallbacks (deduped).
export const geminiFallbackModels = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
];
export function geminiModelCandidates(configured) {
  const seen = new Set();
  const out = [];
  for (const model of [cleanEnv(configured), ...geminiFallbackModels]) {
    const name = cleanEnv(model);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

// Strip anything key-like and cap length before a provider message is
// logged or shown to the user.
export function sanitiseProviderMessage(message) {
  return String(message ?? "")
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[key]")
    .replace(/sk-[0-9A-Za-z_-]{10,}/g, "[key]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

// Map a provider failure to a safe, specific user message and decide
// whether trying the next Gemini model could help. Auth failures will
// fail on every model (no retry); model-not-found, per-model quota,
// empty/truncated responses and provider 5xx may succeed on a fallback.
export function aiProviderError({ provider = "Gemini", status = 0, providerMessage = "", model = "", empty = false } = {}) {
  const detail = sanitiseProviderMessage(providerMessage);
  const lower = detail.toLowerCase();
  const suffix = detail ? `: ${detail}` : "";
  const modelPart = model ? ` (model ${model})` : "";
  if (status === 401 || status === 403 || /api key not valid|api_key_invalid|invalid api key|permission denied/.test(lower)) {
    return {
      kind: "auth",
      retryNextModel: false,
      message: `${provider} rejected the API key (${status || 403})${modelPart}. Check GEMINI_API_KEY in the server environment is the key from Google AI Studio, with no extra spaces${suffix}`,
    };
  }
  if (/timed out|timeout|deadline exceeded/.test(lower)) {
    return {
      kind: "timeout",
      // Escalating to a bigger/slower model after a timeout only compounds
      // the delay; callers retry with a smaller batch instead.
      retryNextModel: false,
      message: `${provider} request timed out${modelPart}. Retrying with a smaller batch usually fixes this${suffix}`,
    };
  }
  if (status === 429 || /quota|rate limit|resource_exhausted|too many requests/.test(lower)) {
    return {
      kind: "quota",
      retryNextModel: true,
      message: `${provider} free-tier quota/rate limit reached (429)${modelPart}. Wait a minute (or until the daily reset) and try again${suffix}`,
    };
  }
  if (
    status === 404 ||
    /model.*(not found|not supported|not available|does not exist)|not found.*model|unsupported model/.test(lower)
  ) {
    return {
      kind: "model",
      retryNextModel: true,
      message: `${provider} model ${model || "(configured)"} is not available for this API key (${status || 404})${suffix}`,
    };
  }
  if (empty) {
    return {
      kind: "empty",
      retryNextModel: true,
      message: `${provider} returned an empty response${modelPart}. Please try again${suffix}`,
    };
  }
  if (status >= 500) {
    return {
      kind: "provider",
      retryNextModel: true,
      message: `${provider} had a temporary error (${status})${modelPart}. Please try again later${suffix}`,
    };
  }
  if (status === 400) {
    return {
      kind: "request",
      retryNextModel: false,
      message: `${provider} rejected the request (400)${modelPart}${suffix}`,
    };
  }
  return {
    kind: "unknown",
    retryNextModel: true,
    message: detail
      ? `${provider} request failed${status ? ` (${status})` : ""}${modelPart}: ${detail}`
      : `${provider} request failed${status ? ` (${status})` : ""}${modelPart}. Please try again later.`,
  };
}

// --- Voice transcription (iPhone/Safari recording fallback) ---
// iOS Safari has no SpeechRecognition but does have MediaRecorder, so the
// client records a short clip and the server transcribes it with Gemini
// audio inlineData. These helpers are pure so validation and request
// building are unit-tested without a network or API key. Audio is never
// stored or logged; only the transcript is returned to the client.
export const transcribeLanguages = ["en-IN", "hi-IN", "te-IN"];
export const transcribeLanguageNames = {
  "en-IN": "Indian English",
  "hi-IN": "Hindi",
  "te-IN": "Telugu",
};
// Base types only; codec parameters (e.g. audio/webm;codecs=opus) are
// stripped before the allowlist check.
export const transcribeMimeTypes = [
  "audio/mp4",
  "audio/m4a",
  "audio/webm",
  "audio/ogg",
  "audio/wav",
  "audio/mpeg",
  "audio/aac",
];
// 1.2 MB of audio is ~1.6 MB of base64, inside the server's 2 MB JSON
// body limit with room for the rest of the payload. A 30 s clip at
// speech bitrates is far smaller; anything bigger is not a voice command.
export const MAX_TRANSCRIBE_AUDIO_BYTES = 1_200_000;

export function normaliseTranscribeMime(mimeType) {
  if (typeof mimeType !== "string") return null;
  const base = mimeType.split(";")[0].trim().toLowerCase();
  return transcribeMimeTypes.includes(base) ? base : null;
}

// Gemini audio inlineData wants audio/m4a for Safari's audio/mp4
// recordings; other allowlisted types pass through unchanged.
export function geminiAudioMime(mimeType) {
  const base = normaliseTranscribeMime(mimeType);
  if (!base) return null;
  return base === "audio/mp4" ? "audio/m4a" : base;
}

export function validateTranscribeRequest(body) {
  const { audioBase64, mimeType, language } = body || {};
  const lang = language === undefined || language === "" ? "en-IN" : language;
  if (!transcribeLanguages.includes(lang))
    return {
      ok: false,
      status: 400,
      error: `Unsupported voice language. Use one of: ${transcribeLanguages.join(", ")}.`,
    };
  const baseMime = normaliseTranscribeMime(mimeType);
  if (!baseMime)
    return {
      ok: false,
      status: 400,
      error: `Unsupported audio format (${typeof mimeType === "string" && mimeType ? mimeType.split(";")[0].slice(0, 60) : "none"}). Supported: ${transcribeMimeTypes.join(", ")}.`,
    };
  if (
    typeof audioBase64 !== "string" ||
    audioBase64.length === 0 ||
    audioBase64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(audioBase64)
  )
    return { ok: false, status: 400, error: "Audio data is missing or not valid base64." };
  const padding = audioBase64.endsWith("==") ? 2 : audioBase64.endsWith("=") ? 1 : 0;
  const audioBytes = (audioBase64.length / 4) * 3 - padding;
  if (audioBytes > MAX_TRANSCRIBE_AUDIO_BYTES)
    return {
      ok: false,
      status: 413,
      error: `Recording is too large (${(audioBytes / 1_000_000).toFixed(1)} MB; limit ${(MAX_TRANSCRIBE_AUDIO_BYTES / 1_000_000).toFixed(1)} MB). Keep voice commands under about 30 seconds and try again.`,
    };
  if (audioBytes < 100)
    return { ok: false, status: 400, error: "Recording was empty or too short. Tap the mic and speak, then tap stop." };
  return {
    ok: true,
    audioBase64,
    mimeType: baseMime,
    geminiMimeType: geminiAudioMime(baseMime),
    language: lang,
    audioBytes,
  };
}

export function transcribePrompt(language) {
  const name = transcribeLanguageNames[language] || "Indian English";
  return (
    `Transcribe this audio verbatim. The speaker is using ${name} (${language}); ` +
    "they may mix in English words, Indian merchant/app names, and amounts such as " +
    "\"500 rupees\", \"2 lakh\" or \"five hundred\" — preserve numbers and amounts exactly as spoken. " +
    "Output ONLY the transcript text: no quotes, no labels, no explanation, no translation. " +
    "If there is no intelligible speech, output nothing at all."
  );
}

// Request body for Gemini generateContent with the clip as inlineData.
export function geminiTranscribeRequest({ audioBase64, mimeType, language }) {
  return {
    contents: [
      {
        role: "user",
        parts: [
          { text: transcribePrompt(language) },
          { inlineData: { mimeType: geminiAudioMime(mimeType), data: audioBase64 } },
        ],
      },
    ],
    generationConfig: { maxOutputTokens: 500, temperature: 0 },
  };
}

// The model is told to output the transcript only; strip stray wrapping
// quotes/labels defensively and treat "no speech" style replies as empty.
export function cleanTranscript(text) {
  let out = String(text ?? "").trim();
  out = out.replace(/^(transcript|transcription)\s*:\s*/i, "").trim();
  if (out.length >= 2 && /^["“].*["”]$/.test(out)) out = out.slice(1, -1).trim();
  if (/^(no speech|no intelligible speech|silence|\[.*\])\.?$/i.test(out)) return "";
  return out;
}
