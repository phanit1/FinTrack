// Rule-based classification for statement import. Anything unrecognised
// lands in a "review" placeholder category for AI/user categorisation.
export const classify = (label, credit = false) => {
  if (/salary/i.test(label) && credit) return ['income', 'Salary'];
  if (/CC BillPay|SBI Cards|PZ HDFC CC|RBL Bank C|CheQ Credi/i.test(label))
    return [credit ? 'refund' : 'repayment', 'Card payments'];
  if (/MMT\/IMPS|THOTA PHAN/i.test(label))
    return [credit ? 'transfer_in' : 'transfer_out', 'Transfers / review'];
  if (/CASH WDL/i.test(label)) return ['transfer_out', 'Cash withdrawals'];
  if (credit) return ['credit_review', 'Credits / review'];
  for (const [re, cat] of [
    [/MAXLIFE|POLICYBAZA|LIC BILLDE/i, 'Insurance'],
    [/Indian Rai|TOLL|MAKEMYTRIP|UBER|ROPPEN/i, 'Travel & transport'],
    [/Airtel|BSNL|Bharti Air/i, 'Internet & mobile'],
    [/ZOMATO|KFC|The Idly|CHAITANYAS|Biryani|FOOD|CHUTNEYS/i, 'Food & dining'],
    [/Zepto|Blinkit|VIJETHA/i, 'Groceries'],
    [/PHARM|APOLLO PHA/i, 'Healthcare'],
    [/Google Pla|Openai/i, 'Subscriptions'],
    [/CC BillPay/i, 'Card payments'],
  ])
    if (re.test(label)) return ['expense', cat];
  return ['expense', 'Recipient / merchant review'];
};

// ICICI-style positional layout: [?, serial, ?, date DD/MM/YYYY, ?,
// description, withdrawal, deposit, running balance]. The balance column
// (index 8) is the account balance after that row — the last row's value
// is the statement closing balance, which the import can offer as an
// "actual balance" checkpoint for reconciliation.
export function parseStatementBalance(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  const debitBalance = /\bdr\.?$/i.test(text) || text.startsWith('-');
  const cleaned = text.replace(/,/g, '').replace(/\b(cr|dr)\.?$/i, '').trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const amount = Number(cleaned);
  if (!Number.isFinite(amount) || Math.abs(amount) >= 1e12) return null;
  return debitBalance ? -Math.abs(amount) : amount;
}

export function bankRows(matrix) {
  const out = [];
  for (const row of matrix) {
    const n = row[1], date = row[3], raw = String(row[5] ?? '');
    if (!/^\d+$/.test(String(n)) || !/^\d{2}\/\d{2}\/\d{4}$/.test(String(date))) continue;
    const [d, m, y] = date.split('/');
    const label = raw.startsWith('UPI/') ? raw.split('/')[1] : raw.replace(/\d{5,}/g, '[ref]');
    const debit = Number(String(row[6]).replaceAll(',', ''));
    const credit = Number(String(row[7]).replaceAll(',', ''));
    if (!Number.isFinite(debit) || !Number.isFinite(credit) || debit < 0 || credit < 0 || Boolean(debit) === Boolean(credit)) continue;
    const [kind, category] = classify(raw.startsWith('UPI/') ? label : raw, credit > 0);
    const balance = parseStatementBalance(row[8]);
    out.push({
      date: `${y}-${m}-${d}`,
      label: label.slice(0, 200),
      amount: debit || credit,
      kind,
      category,
      reference: raw.match(/\d{12,}/)?.[0] || `${n}:${row[8]}`,
      ...(balance !== null ? { balance } : {}),
    });
  }
  return out;
}

// The statement's closing balance: the running balance on the latest-dated
// row (last such row in file order). Only offered when the balance column
// actually behaves like a running balance — consecutive rows must move by
// exactly their credit/debit (in file order or reverse) for at least most
// checkable pairs — so a stray numeric column is never mistaken for it.
export function closingBalance(rows) {
  const withBalance = rows.filter((r) => Number.isFinite(r.balance));
  if (!withBalance.length) return null;
  if (withBalance.length > 1) {
    let forwardOk = 0, reverseOk = 0, pairs = 0;
    for (let i = 1; i < withBalance.length; i++) {
      const prev = withBalance[i - 1], curr = withBalance[i];
      const signed = (r) =>
        ['income', 'borrowing', 'transfer_in', 'credit_review', 'refund'].includes(r.kind)
          ? r.amount
          : -r.amount;
      pairs += 1;
      if (Math.abs(curr.balance - prev.balance - signed(curr)) < 0.01) forwardOk += 1;
      if (Math.abs(prev.balance - curr.balance - signed(prev)) < 0.01) reverseOk += 1;
    }
    if (Math.max(forwardOk, reverseOk) < Math.ceil(pairs * 0.6)) return null;
  }
  const latestDate = withBalance.map((r) => r.date).sort().at(-1);
  const closing = withBalance.filter((r) => r.date === latestDate).at(-1);
  return { amount: closing.balance, date: closing.date };
}

export function summarize(rows) {
  const cents = (v) => Math.round(Number(v) * 100);
  const sum = (k) => rows.filter((r) => r.kind === k).reduce((s, r) => s + cents(r.amount), 0) / 100;
  return {
    income: sum('income'),
    expenses: sum('expense'),
    repayments: sum('repayment'),
    refunds: sum('refund'),
    borrowing: sum('borrowing'),
    transferIn: sum('transfer_in'),
    transferOut: sum('transfer_out'),
    creditsReview: sum('credit_review'),
  };
}
