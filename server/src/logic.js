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
