// Voice command parser for FinTrack.
//
// Pure and dependency-free so it can be unit-tested from server/test
// (same pattern as money.ts). It turns a spoken sentence into a
// *draft* record — the UI always shows the draft in the normal record
// dialog for edit/confirm, and nothing is ever saved from voice alone.
// Missing or guessed fields are listed in `uncertain` instead of being
// silently invented; a missing amount stays empty so Save stays
// disabled until the user types it.

export type VoiceRecordDraft = {
  kind: string;
  label: string;
  category: string;
  /** Empty string when no amount was heard — never guessed. */
  amount: string;
  date: string;
  method: string;
  recurring: boolean;
  saved_amount: string;
};

export type VoiceCommand =
  | {
      action: "record";
      transcript: string;
      draft: VoiceRecordDraft;
      /** Field names the user should double-check in the preview. */
      uncertain: string[];
      notes: string[];
      confidence: number;
    }
  | { action: "navigate"; transcript: string; page: string }
  | { action: "search"; transcript: string; query: string }
  | { action: "unknown"; transcript: string; message: string };

export type VoiceParseOptions = {
  /** YYYY-MM-DD used as "today" (injectable for tests). */
  today?: string;
  /** YYYY-MM budget month for "set budget ..." (defaults to today's month). */
  month?: string;
};

export const VOICE_EXAMPLES = [
  "Add expense 500 rupees for groceries at BigBasket today",
  "Spent 1200 on fuel yesterday",
  "Paid 3000 to Rinku UPI",
  "Received salary 90000",
  "Add income 5000 freelance",
  "Transfer 10000 to savings",
  "Add credit card HDFC limit 2 lakh due date 5th",
  "Card repayment 20000 for HDFC card",
  "Add EMI 5000 per month for phone",
  "Set budget 8000 for food",
  "Add goal bike 1.5 lakh",
  "Show reports",
  "Search Swiggy",
];

// ---------------------------------------------------------------- amounts

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19,
  // Hinglish (romanised Hindi) — recognition may return these in en-IN.
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6,
  chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12,
  terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18,
  unnees: 19, bees: 20, tees: 30, chalis: 40, pachaas: 50, pachas: 50,
  saath: 60, sattar: 70, assi: 80, nabbe: 90,
  // Romanised Telugu basics.
  okati: 1, rendu: 2, moodu: 3, nalugu: 4, aidu: 5, aaru: 6, edu: 7,
  enimidi: 8, tommidi: 9, padi: 10, iruvai: 20, muppai: 30, nalabhai: 40,
  yabhai: 50,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};
const SCALES: Record<string, number> = {
  hundred: 100, sau: 100, vandha: 100, vanda: 100,
  thousand: 1000, hazaar: 1000, hazar: 1000, veyyi: 1000, velu: 1000,
  lakh: 100000, lac: 100000, lakhs: 100000, laksha: 100000,
  crore: 10000000, crores: 10000000, koti: 10000000,
};

const NUMBER_WORDS = new Set([
  ...Object.keys(ONES), ...Object.keys(TENS), ...Object.keys(SCALES),
  "and", "point", "half", "k",
]);

/** Parse an English/Hinglish number-word run, e.g. "two lakh fifty thousand". */
function parseNumberWords(words: string[]): number | null {
  let total = 0;
  let current = 0;
  let seen = false;
  let decimal = false;
  let decimalValue = 0;
  let decimalPlace = 0.1;
  for (const word of words) {
    if (word === "and") continue;
    if (word === "point") { decimal = true; continue; }
    if (word === "half") { current += 0.5; seen = true; continue; }
    if (decimal && word in ONES && ONES[word] < 10) {
      decimalValue += ONES[word] * decimalPlace;
      decimalPlace /= 10;
      seen = true;
      continue;
    }
    if (word in ONES) { current += ONES[word]; seen = true; continue; }
    if (word in TENS) { current += TENS[word]; seen = true; continue; }
    if (word === "k") { current = (current || 1) * 1000; seen = true; continue; }
    if (word in SCALES) {
      const scale = SCALES[word];
      if (scale === 100) current = (current || 1) * 100;
      else { total += (current || 1) * scale; current = 0; }
      seen = true;
      continue;
    }
    return null;
  }
  if (!seen) return null;
  return total + current + decimalValue;
}

type AmountHit = { value: number; start: number; end: number; text: string };

/** Find every amount-like mention (digits or number words) in the text. */
function findAmounts(text: string): AmountHit[] {
  const hits: AmountHit[] = [];
  const lower = text.toLowerCase();

  // Digit amounts: 500, 1,200, 1.5 lakh, 2k, ₹90000, 500rs
  const digitRe =
    /(?:₹|rs\.?|inr|rupees?)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|hazaar|hazar|lakh|lac|lakhs|crore|crores)?\b/gi;
  let match: RegExpExecArray | null;
  while ((match = digitRe.exec(lower))) {
    const raw = match[1].replace(/,/g, "");
    let value = Number(raw);
    if (!Number.isFinite(value)) continue;
    const suffix = match[2];
    if (suffix === "k" || suffix === "thousand" || suffix === "hazaar" || suffix === "hazar") value *= 1000;
    else if (suffix && /la(c|kh)/.test(suffix)) value *= 100000;
    else if (suffix && /crore/.test(suffix)) value *= 10000000;
    // A bare 1–31 right after "due/closing/on" is a day, handled by caller
    // stripping those phrases first; a bare year-like value is not money.
    if (!suffix && value >= 1900 && value <= 2100 && /^(19|20)\d\d$/.test(raw)) continue;
    hits.push({ value, start: match.index, end: match.index + match[0].length, text: match[0] });
  }

  // Number-word amounts: "five hundred", "two lakh", "paanch sau"
  const tokens = [...lower.matchAll(/[a-z]+/g)].map((m) => ({
    word: m[0], start: m.index!, end: m.index! + m[0].length,
  }));
  let i = 0;
  while (i < tokens.length) {
    if (!NUMBER_WORDS.has(tokens[i].word) || tokens[i].word === "and") { i += 1; continue; }
    let j = i;
    const words: string[] = [];
    while (j < tokens.length && NUMBER_WORDS.has(tokens[j].word)) {
      words.push(tokens[j].word);
      j += 1;
    }
    // Trim trailing "and"/"point" so "five and groceries" stays clean.
    while (words.length && (words[words.length - 1] === "and" || words[words.length - 1] === "point")) {
      words.pop();
      j -= 1;
    }
    const overlapsDigit = hits.some(
      (h) => tokens[i].start < h.end && tokens[j - 1].end > h.start,
    );
    const value = words.length ? parseNumberWords(words) : null;
    // A lone small word ("one card") is usually not an amount; require a
    // scale word or a multi-word run for word-only amounts.
    const hasScale = words.some((w) => w in SCALES || w === "k");
    if (value !== null && value > 0 && !overlapsDigit && (hasScale || words.length >= 2)) {
      hits.push({
        value,
        start: tokens[i].start,
        end: tokens[j - 1].end,
        text: lower.slice(tokens[i].start, tokens[j - 1].end),
      });
    }
    i = Math.max(j, i + 1);
  }

  return hits.sort((a, b) => a.start - b.start);
}

// ------------------------------------------------------------------- dates

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4,
  apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11,
  nov: 11, december: 12, dec: 12,
};

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function shiftDays(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  return iso(new Date(y, m - 1, d + days));
}

/** Extract a spoken date; returns the date and the text with it removed. */
function extractDate(text: string, todayIso: string): { date: string; rest: string; heard: boolean } {
  const lower = text.toLowerCase();
  const strip = (re: RegExp) => text.replace(re, " ");
  if (/\bday before yesterday\b/.test(lower))
    return { date: shiftDays(todayIso, -2), rest: strip(/\bday before yesterday\b/i), heard: true };
  if (/\byesterday\b/.test(lower))
    return { date: shiftDays(todayIso, -1), rest: strip(/\byesterday\b/i), heard: true };
  if (/\btomorrow\b/.test(lower))
    return { date: shiftDays(todayIso, 1), rest: strip(/\btomorrow\b/i), heard: true };
  if (/\btoday\b/.test(lower))
    return { date: todayIso, rest: strip(/\btoday\b/i), heard: true };

  // "on 15 December", "15th december 2026", "december 15"
  const monthNames = Object.keys(MONTHS).join("|");
  const dmy = lower.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})\\b(?:\\s+(\\d{4}))?`));
  const mdy = lower.match(new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s+(\\d{4}))?`));
  const found = dmy
    ? { day: Number(dmy[1]), month: MONTHS[dmy[2]], year: dmy[3] ? Number(dmy[3]) : null, span: dmy[0] }
    : mdy
      ? { day: Number(mdy[2]), month: MONTHS[mdy[1]], year: mdy[3] ? Number(mdy[3]) : null, span: mdy[0] }
      : null;
  if (found && found.day >= 1 && found.day <= 31) {
    const [ty, tm] = todayIso.split("-").map(Number);
    let year = found.year ?? ty;
    // "on 30 December" said in January means last December, not next.
    if (!found.year && found.month > tm + 1) year -= 1;
    const date = iso(new Date(year, found.month - 1, found.day));
    return { date, rest: text.replace(new RegExp(found.span.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " "), heard: true };
  }
  return { date: todayIso, rest: text, heard: false };
}

// -------------------------------------------------------------- categories

// Keyword → existing FinTrack category names (custom categories are fine
// too; these match the defaults in main.tsx so budgets line up).
const CATEGORY_RULES: [RegExp, string][] = [
  [/\b(grocer\w*|bigbasket|blinkit|zepto|vegetable|kirana|supermarket|milk)\b/i, "Groceries"],
  [/\b(swiggy|zomato|restaurant|food|lunch|dinner|breakfast|biryani|pizza|burger|cafe|coffee|hotel|tiffin|snacks?)\b/i, "Food & dining"],
  [/\b(fuel|petrol|diesel|cng|uber|ola|rapido|metro|bus|train|flight|travel|toll|parking|auto)\b/i, "Petrol & travel"],
  [/\b(rent|house rent|landlord)\b/i, "House rent"],
  [/\b(internet|broadband|wifi|mobile recharge|recharge|jio|airtel|bsnl|vi\b|phone bill|dth)\b/i, "Internet & mobile"],
  [/\b(movie|cinema|shopping|amazon|flipkart|myntra|clothes|shoes|netflix|prime|hotstar|spotify)\b/i, "Shopping & movies"],
  [/\b(term life|life insurance)\b/i, "Term life insurance"],
  [/\b(health insurance|mediclaim)\b/i, "Health insurance"],
  [/\b(insurance|premium|policy)\b/i, "Health insurance"],
  [/\b(salary|payroll)\b/i, "Salary"],
  [/\b(freelance|consulting|gig)\b/i, "Freelance"],
  [/\b(interest|dividend)\b/i, "Interest"],
  [/\b(medicine|pharmacy|hospital|doctor|medical)\b/i, "Personal expenses"],
  [/\b(electricity|water bill|gas|maintenance|utility|utilities)\b/i, "Personal expenses"],
];

function guessCategory(text: string): string | null {
  for (const [re, category] of CATEGORY_RULES) if (re.test(text)) return category;
  return null;
}

function guessMethod(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\bupi\b|gpay|google pay|phonepe|paytm/.test(lower)) return "UPI";
  if (/\bcash\b/.test(lower)) return "Cash";
  if (/credit card/.test(lower)) return "Credit card";
  if (/debit card/.test(lower)) return "Debit card";
  if (/auto ?debit|nach|ecs/.test(lower)) return "Auto debit";
  if (/bank transfer|neft|imps|rtgs/.test(lower)) return "Bank transfer";
  return null;
}

// ------------------------------------------------------------------ labels

const LABEL_STOP = new Set([
  "add", "create", "new", "expense", "income", "spent", "spend", "paid",
  "pay", "payment", "received", "receive", "got", "transfer", "transferred",
  "rupees", "rupee", "rs", "inr", "for", "on", "at", "to", "from", "the",
  "a", "an", "my", "me", "i", "today", "yesterday", "tomorrow", "please",
  "per", "month", "monthly", "every", "card", "credit", "debit", "bill",
  "repayment", "repay", "emi", "budget", "goal", "set", "limit", "due",
  "date", "closing", "day", "upi", "cash", "via", "using", "with", "of",
  "and", "in", "into", "towards", "toward",
]);

function cleanLabel(raw: string): string {
  const words = raw
    .replace(/[₹,]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9&.'-]+$/g, ""))
    .filter(Boolean)
    .filter((w) => !LABEL_STOP.has(w.toLowerCase()))
    .filter((w) => !/^\d+(st|nd|rd|th)?$/i.test(w))
    .filter((w) => !NUMBER_WORDS.has(w.toLowerCase()));
  const label = words.join(" ").trim();
  if (!label) return "";
  // Title-case plain words but keep short all-caps brands (HDFC, SBI, RBL).
  return label
    .split(" ")
    .map((w) => (w.length <= 4 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

/** Text after a marker phrase, e.g. labelAfter("paid 3000 to rinku", /\bto\b/) */
function afterPhrase(text: string, re: RegExp): string {
  const m = text.match(re);
  if (!m || m.index === undefined) return "";
  return text.slice(m.index + m[0].length);
}

// -------------------------------------------------------------- navigation

const NAV_PAGES: [RegExp, string][] = [
  [/\bdashboard|home\b/i, "Dashboard"],
  [/\breports?\b/i, "Reports"],
  [/\btransactions?|activity\b/i, "Transactions"],
  [/\bbudgets?\b/i, "Budgets"],
  [/\bincome\b/i, "Income & debt"],
  [/\bcredit cards?\b/i, "Credit cards"],
  [/\bemis?\b/i, "EMIs"],
  [/\binsurance\b/i, "Insurance"],
  [/\bgoals?|savings goals?\b/i, "Savings goals"],
  [/\bbank accounts?|accounts?\b/i, "Bank accounts"],
  [/\bbilling\b/i, "Billing cycles"],
  [/\breminders?\b/i, "Reminders"],
  [/\bstatement import|import\b/i, "Statement import"],
  [/\bai assistant|assistant\b/i, "AI assistant"],
];

// ------------------------------------------------------------------- parse

export function parseVoiceCommand(
  transcript: string,
  options: VoiceParseOptions = {},
): VoiceCommand {
  const todayIso = options.today || iso(new Date());
  const month = options.month || todayIso.slice(0, 7);
  const original = transcript.trim();
  const lower = original.toLowerCase();
  if (!original) return { action: "unknown", transcript: original, message: "Nothing was heard. Try again or type the command." };

  // Navigation / search first — only when the command starts that way, so
  // "add expense for reports printing" is not hijacked.
  const navMatch = lower.match(/^(show|open|go to|take me to|view)\s+(.+)$/);
  if (navMatch) {
    for (const [re, page] of NAV_PAGES)
      if (re.test(navMatch[2])) return { action: "navigate", transcript: original, page };
  }
  const searchMatch = lower.match(/^(search|find)\s+(?:for\s+)?(.+)$/);
  if (searchMatch) {
    const query = searchMatch[2].replace(/\b(transactions?|records?)\b/gi, "").trim();
    if (query) return { action: "search", transcript: original, query };
  }

  const uncertain: string[] = [];
  const notes: string[] = [];

  // Card due/closing day is not an amount — pull it out before amounts.
  let working = original;
  let dueDay: number | null = null;
  let closingDay: number | null = null;
  const dueMatch = working.match(/\bdue(?:\s+date|\s+day)?\s*(?:on\s*)?(\d{1,2})(?:st|nd|rd|th)?\b/i);
  if (dueMatch) {
    dueDay = Number(dueMatch[1]);
    working = working.replace(dueMatch[0], " ");
  }
  const closingMatch = working.match(/\bclosing(?:\s+date|\s+day)?\s*(?:on\s*)?(\d{1,2})(?:st|nd|rd|th)?\b/i);
  if (closingMatch) {
    closingDay = Number(closingMatch[1]);
    working = working.replace(closingMatch[0], " ");
  }

  const { date, rest, heard: dateHeard } = extractDate(working, todayIso);
  working = rest;

  const amounts = findAmounts(working);
  // Prefer the amount next to "limit" for cards, else the first amount.
  let amountHit: AmountHit | null = amounts[0] || null;
  const limitAt = working.toLowerCase().indexOf("limit");
  if (limitAt >= 0 && amounts.length > 1) {
    amountHit =
      amounts.find((h) => Math.abs(h.start - limitAt) < 24) || amountHit;
  }
  const amount = amountHit ? String(Math.round(amountHit.value * 100) / 100) : "";
  if (!amountHit) uncertain.push("amount");

  // Text with the chosen amount removed, for label extraction.
  const withoutAmount = amountHit
    ? `${working.slice(0, amountHit.start)} ${working.slice(amountHit.end)}`
    : working;

  const method = guessMethod(original);
  const recurring = /\b(per month|every month|monthly|recurring)\b/i.test(lower);

  const draft: VoiceRecordDraft = {
    kind: "expense",
    label: "",
    category: "Other",
    amount,
    date,
    method: method || "UPI",
    recurring,
    saved_amount: "0",
  };

  const setLabel = (raw: string, fallback: string) => {
    draft.label = cleanLabel(raw) || fallback;
    if (!cleanLabel(raw)) uncertain.push("label");
  };
  const setCategory = (fallback: string) => {
    const guessed = guessCategory(original);
    draft.category = guessed || fallback;
    if (!guessed && fallback === "Other") uncertain.push("category");
  };

  // --- credit card creation -------------------------------------------
  if (/\b(add|create|new)\b.*\bcredit card\b/i.test(lower) || /^\s*credit card\b/i.test(lower)) {
    draft.kind = "card";
    draft.method = "Credit card";
    draft.recurring = false;
    const nameRaw = afterPhrase(withoutAmount, /\bcredit card\b/i).replace(/\blimit\b/i, " ");
    setLabel(nameRaw, "Credit card");
    if (!/card$/i.test(draft.label)) draft.label = `${draft.label} card`;
    draft.category = draft.label;
    if (dueDay) notes.push(`Due day ${dueDay} heard — set the billing cycle under Tools → Billing cycles; the limit is saved as the card amount.`);
    if (closingDay) notes.push(`Closing day ${closingDay} heard — add it under Billing cycles.`);
    if (!amountHit) notes.push("No limit heard — type the card limit in the preview.");
    return finish(original, draft, uncertain, notes, dateHeard);
  }

  // --- card repayment ---------------------------------------------------
  if (/\b(repayment|repay|card bill|bill payment)\b/i.test(lower) ||
      (/\bpaid\b/i.test(lower) && /\bcard\b/i.test(lower))) {
    draft.kind = "repayment";
    const nameRaw =
      afterPhrase(withoutAmount, /\b(?:for|towards?|to)\b/i) || withoutAmount;
    setLabel(nameRaw, "Card repayment");
    if (!/card|repayment/i.test(draft.label)) draft.label = `${draft.label} card repayment`;
    const guessed = guessCategory(original);
    draft.category = guessed && guessed !== "Other" ? guessed : cleanLabel(nameRaw) || "Card payments";
    if (!method) draft.method = "Bank transfer";
    return finish(original, draft, uncertain, notes, dateHeard);
  }

  // --- EMI ---------------------------------------------------------------
  if (/\bemi\b/i.test(lower)) {
    draft.kind = "emi";
    draft.recurring = true;
    if (!method) draft.method = "Auto debit";
    const nameRaw = afterPhrase(withoutAmount, /\bfor\b/i) || withoutAmount;
    setLabel(nameRaw, "EMI");
    if (!/emi/i.test(draft.label)) draft.label = `${draft.label} EMI`;
    draft.category = draft.label;
    return finish(original, draft, uncertain, notes, dateHeard);
  }

  // --- budget -------------------------------------------------------------
  if (/\bbudget\b/i.test(lower)) {
    draft.kind = "budget";
    draft.date = `${month}-01`;
    draft.method = "Not applicable";
    draft.recurring = false;
    const nameRaw = afterPhrase(withoutAmount, /\bfor\b/i) || withoutAmount;
    const guessed = guessCategory(original);
    draft.category = guessed || cleanLabel(nameRaw) || "Other";
    if (!guessed && !cleanLabel(nameRaw)) uncertain.push("category");
    draft.label = `Budget — ${draft.category}`;
    notes.push(`Budget dated 1 ${month} so it belongs to the selected month.`);
    return finish(original, draft, uncertain, notes, true);
  }

  // --- goal ----------------------------------------------------------------
  if (/\bgoal\b/i.test(lower)) {
    draft.kind = "goal";
    draft.method = "Not applicable";
    draft.recurring = false;
    const nameRaw = afterPhrase(withoutAmount, /\bgoal\b/i).replace(/\bfor\b/i, " ") || withoutAmount;
    setLabel(nameRaw, "Savings goal");
    draft.category = "Savings";
    const savedHit = amounts.find((h) => h !== amountHit);
    if (savedHit && /\bsaved\b/i.test(lower)) {
      draft.saved_amount = String(Math.round(savedHit.value * 100) / 100);
      notes.push("Second amount taken as saved-so-far — check it in the preview.");
    }
    return finish(original, draft, uncertain, notes, dateHeard);
  }

  // --- insurance ------------------------------------------------------------
  if (/\binsurance\b|\bpremium\b|\bpolicy\b/i.test(lower) && /\b(add|create|new|premium)\b/i.test(lower)) {
    draft.kind = "insurance";
    draft.recurring = recurring || /\bper year|yearly|annual\b/i.test(lower);
    const nameRaw = afterPhrase(withoutAmount, /\b(?:for|insurance|policy)\b/i) || withoutAmount;
    setLabel(nameRaw, "Insurance");
    if (!/insurance/i.test(draft.label)) draft.label = `${draft.label} insurance`;
    setCategory(/health|mediclaim/i.test(lower) ? "Health insurance" : "Term life insurance");
    return finish(original, draft, uncertain, notes, dateHeard);
  }

  // --- income / salary -------------------------------------------------------
  if (/\bsalary\b/i.test(lower) || /\b(income|received|credited|earned)\b/i.test(lower)) {
    // "received from X" without salary/income words is a transfer in.
    if (!/\bsalary|income|freelance|interest|dividend|bonus\b/i.test(lower) &&
        /\breceived\b.*\bfrom\b/i.test(lower)) {
      draft.kind = "transfer_in";
      setLabel(afterPhrase(withoutAmount, /\bfrom\b/i) || withoutAmount, "Transfer in");
      draft.category = "Transfers";
      return finish(original, draft, uncertain, notes, dateHeard);
    }
    draft.kind = "income";
    if (!method) draft.method = "Bank transfer";
    const nameRaw =
      afterPhrase(withoutAmount, /\b(?:income|from)\b/i) || withoutAmount;
    setLabel(/\bsalary\b/i.test(lower) ? "Salary" : nameRaw, "Income");
    setCategory(/\bsalary\b/i.test(lower) ? "Salary" : "Other income");
    return finish(original, draft, uncertain, notes, dateHeard);
  }

  // --- refund ------------------------------------------------------------------
  if (/\brefund\b/i.test(lower)) {
    draft.kind = "refund";
    setLabel(afterPhrase(withoutAmount, /\b(?:from|for)\b/i) || withoutAmount, "Refund");
    setCategory("Other");
    return finish(original, draft, uncertain, notes, dateHeard);
  }

  // --- borrowing -----------------------------------------------------------------
  if (/\b(borrowed|borrowing|loan taken|took a loan)\b/i.test(lower)) {
    draft.kind = "borrowing";
    setLabel(afterPhrase(withoutAmount, /\bfrom\b/i) || withoutAmount, "Borrowing");
    draft.category = "Loans";
    return finish(original, draft, uncertain, notes, dateHeard);
  }

  // --- transfer out ----------------------------------------------------------------
  if (/\btransfer(?:red)?\b/i.test(lower) || /\bsent\b.*\bto\b/i.test(lower)) {
    draft.kind = "transfer_out";
    setLabel(afterPhrase(withoutAmount, /\bto\b/i) || withoutAmount, "Transfer out");
    draft.category = "Transfers";
    return finish(original, draft, uncertain, notes, dateHeard);
  }

  // --- expense (default) -------------------------------------------------------------
  draft.kind = "expense";
  const merchantRaw =
    afterPhrase(withoutAmount, /\bat\b/i) ||
    afterPhrase(withoutAmount, /\bto\b/i) ||
    afterPhrase(withoutAmount, /\bfor\b/i) ||
    afterPhrase(withoutAmount, /\bon\b/i) ||
    withoutAmount;
  setLabel(merchantRaw, "Expense");
  setCategory("Other");
  if (draft.category !== "Other" && draft.label.toLowerCase() === "expense") {
    draft.label = draft.category;
    const at = uncertain.indexOf("label");
    if (at >= 0) uncertain.splice(at, 1);
  }
  return finish(original, draft, uncertain, notes, dateHeard);
}

function finish(
  transcript: string,
  draft: VoiceRecordDraft,
  uncertain: string[],
  notes: string[],
  dateHeard: boolean,
): VoiceCommand {
  const uniqueUncertain = [...new Set(uncertain)];
  if (!dateHeard && draft.kind !== "budget")
    notes.push("Date not mentioned — today is used; change it in the preview if needed.");
  const confidence = Math.max(
    0.3,
    1 - uniqueUncertain.length * 0.22 - (dateHeard ? 0 : 0.05),
  );
  return {
    action: "record",
    transcript,
    draft,
    uncertain: uniqueUncertain,
    notes,
    confidence,
  };
}
