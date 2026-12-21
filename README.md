# FinTrack — personal finance MVP

React/TypeScript + MUI, Express, PostgreSQL. Separate user accounts, owner-scoped CRUD, monthly budgets and reports. Card, EMI and insurance records are planned obligations; enter actual payments as repayments or expenses. Borrowing is separate from income. Dashboard cash flow is a recorded-flow estimate, not a bank balance. Do not enter a credit-funded purchase and its repayment as two cash expenses: record cash settlement only in this MVP. No bank connectivity or real card numbers required.

## Local setup
Requires Node 20+, npm and Docker. From the root:

1. `docker compose up -d`
2. Copy `server/.env.example` to `server/.env`; replace JWT_SECRET with a random secret (e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
3. `npm install`
4. `npm run dev`
5. Open http://localhost:5173 and register.

Database tables initialize on API startup. For production, serve the built frontend and API under the same HTTPS origin, configure a managed database, set NODE_ENV=production and use managed secrets. Never use the local database password in production.

## Scope and next steps
This is a starter MVP, not a production-certified large-scale product. No real financial data is preloaded. Planned enhancements: normalized accounts and double-entry ledger, card statement cycles and payment allocation, amortization, recurring reminders, custom categories, password recovery/email verification, MFA, audit trails, migration tooling, import/export, AI statement extraction with consent, automated tests, accessibility/security review, backups, monitoring, deployment and load tests. Card/EMI/insurance screens currently use generic record CRUD rather than full lifecycle models. Financial calculations are client-side and need decimal-safe server-side aggregation for production. No deployment or runtime integration test has been performed.

## Version 2 — advanced modules
- Billing cycles: configure closing/due days 1–28, enter statement totals and minimums, record partial repayments. Repayments create ledger entries; do not enter them twice. Confirm actual issuer due dates; no interest calculation or bank integration.
- Reminders: manual due dates and automatic card-bill reminders, checked every minute when RUN_REMINDERS=true. SMTP_URL and MAIL_FROM required. Delivery is best-effort, may repeat after a worker crash, and paid bills are not automatically suppressed.
- Statement import: PDF up to 5 MB, first 100 pages, only text lines formatted DD/MM/YYYY description amount DR/CR. Review and correct all rows before committing. No OCR or universal bank support. Identical rows can be deduplicated even if legitimately repeated; check imported counts. Credits may be refunds, not income.
- AI assistant: configure `AI_PROVIDER=gemini` (default), `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite`; explicit consent sends six-month category totals and the question, not raw PDFs. To switch providers, change only `AI_PROVIDER` to `openai` and set `OPENAI_API_KEY`/`OPENAI_MODEL`. Guidance only; no financial actions.
- Password recovery: configure SMTP and PUBLIC_URL. Reset links expire in 30 minutes, are single-use, and invalidate existing sessions. Use HTTPS in production.

## Deployment starter
Set POSTGRES_PASSWORD in root .env and configure server/.env with DATABASE_URL=postgresql://finance:YOUR_URL_ENCODED_PASSWORD@db:5432/finance, JWT_SECRET, PUBLIC_URL (HTTPS origin), SMTP_URL, MAIL_FROM, optional AI credentials. Run `docker compose -f compose.production.yaml up -d --build`. App binds localhost:4000; configure an HTTPS reverse proxy and restrict access. Backups, restore drills, secret management, monitoring, dependency audits, distributed rate limits and load testing remain operator responsibilities. CI checks unit tests, frontend build and Docker build on GitHub Actions. No production deployment performed.

## Verification
`npm test -w server` passes four pure logic tests. Node syntax checks pass. Dependency installation unavailable in the authoring environment, so frontend compilation, database integration, SMTP, AI, PDF runtime and Docker deployment are unverified. This is an expanded MVP, not certified production-ready.

## V3 changes and deployment

Run `npm install` from the root, copy `server/.env.example` to `server/.env`, configure PostgreSQL (Supabase connection string), JWT_SECRET and OPENAI_API_KEY, then `npm run dev`. Open http://localhost:5173. Register a new account and import your original statement via Statement import. No personal statement or credentials are bundled. Excel/CSV import supports the ICICI-style positional statement layout (not arbitrary spreadsheets). Review categories, credit types and duplicate references before confirming. PDF parser supports explicit DR/CR text rows only. Bank account and savings goal screens are simple records, not linked ledgers or goal progress engines.

Deploy the entire application to Render using render.yaml. The Render Blueprint creates a managed PostgreSQL database and one Node web service. The web service installs development dependencies during its build, builds the React client, and the Express server serves client/dist, so the frontend and backend use the same HTTPS origin and session cookies work correctly. Set PUBLIC_URL to the Render web-service URL after the first deployment. Add GEMINI_API_KEY for the Gemini assistant, and optionally add SMTP_URL/MAIL_FROM for password recovery and email reminders. Keep RUN_REMINDERS=false unless reminders are deliberately configured. Verify login, logout, password reset, import, AI and reminders on the deployed service before use. Do not upload sensitive data until deployment security has been reviewed.

AI assistant uses OpenAI with explicit consent and six-month category aggregates. Import categorization is rule-based, not AI classification. Card bill payments and purchases are shown separately; manually reconcile imported repayments with recorded bill payments to avoid duplicates. Refunds and transfers require review. This version uses PostgreSQL via pg, JavaScript Express, React TypeScript and bcryptjs (bcrypt algorithm), not Prisma or Redux. JWT session is one day, not a refresh-token flow. No automated bank synchronization, live payment execution, predictive model, full financial health score or comprehensive export module is included. Seven pure unit tests passed; dependency installation and full integration/build tests were blocked by unavailable npm cache/network. Not production-certified.

## V4 — user-friendly pass
- Light/dark theme toggle (persisted), mobile bottom navigation, quick-add expense button/FAB, snackbar feedback, loading skeletons and friendly empty states.
- Dashboard: budget-usage hints, near/over-budget alerts (≥80%), 6-month income vs spending trend, savings-goal progress and upcoming recurring items.
- Records: search plus category/type/date-range filters, CSV export of the filtered view, Indian date formatting, custom categories (type your own in the category field; import categorisation unchanged).
- Records gain two additive columns via `ADD COLUMN IF NOT EXISTS` on startup: `recurring` (monthly flag; upcoming list only, no auto-created transactions) and `saved_amount` (goal progress against the goal target amount). Savings goals list shows all goals, not just the selected month.

## AI monthly budget planner
- On the Budgets page, "Create budget with AI" plans the selected month from your salary transaction. Salary credited in the last ~10 days of the previous month funds the selected month (e.g. credited 30 Nov, spent in December); if none is found there, a salary credited in the first 5 days of the selected month is used and clearly labelled. With no salary credit found, no budget is invented — add/import the salary (category "Salary") first.
- With explicit consent, only aggregates are sent to the configured AI provider (`AI_PROVIDER` gemini/openai, same keys as the assistant): salary amount/date, last-6-months category spending averages/medians, recurring expenses, EMI/insurance/card obligation averages and goal target/saved/remaining. The AI must return strict JSON category budgets with reasons plus savings; the server validates categories/amounts and scales the plan down if total + savings would exceed salary. If no AI key is configured the endpoint returns a clear 503 — there is no non-AI fallback.
- The preview is fully editable (amounts, savings, remove rows) before applying. Applying replaces only the selected month's `budget` records (after explicit confirmation when some exist) and saves the savings line as a "Savings" budget. Use the month picker or "Plan next month" to budget any month.

## Gemini AI transaction categorisation
- `POST /api/categorize/ai` categorises up to 60 transactions per request (import review rows or a quick-add entry). It requires explicit consent (`consent: true`); without it, or with invalid input, it returns 400. Each result carries the row index/id, category, kind, whether the kind changed, confidence, a short reason, and whether it came from `ai` or a `learned` rule.
- Learned rules first: when you confirm a categorisation, `POST /api/categorize/learn` (up to 200 rules) stores an owner-scoped merchant rule in the additive `category_rules` table, keyed by a normalised merchant key (payment-type noise, references and digits stripped; generic labels are skipped). Matching rows are categorised locally and are never sent to the AI — if every row is learned, no AI call is made and the endpoint works without an API key. A rule only applies when its money direction matches the row.
- Privacy: only masked labels leave the server — emails, UPI handles, long references and digit sequences of 4+ (account/card/UTR numbers) are replaced with `[ref]` — along with amount, date, kind and current category. The AI must pick from an allowed category list (built-in transaction categories plus your own existing categories, excluding the import "review" placeholders) and return strict JSON, which the server validates: unknown categories are dropped, confidence is clamped, and kind changes are only accepted for clear, direction-consistent cases (salary credit → income, card bill → repayment, transfers matching money direction, unresolved credits resolving to income/refund/transfer/borrowing). Money in never flips to money out.
- Provider: same configuration as the assistant/budget planner (`AI_PROVIDER` gemini by default, `GEMINI_API_KEY`/`GEMINI_MODEL`, or openai). If AI is needed but no key is configured, the endpoint returns a clear 503 — there is no silent rule-based fallback. Categorisation endpoints are rate-limited to 120 requests per 15 minutes.

- Every transaction gets a real category: the AI is instructed to categorise all rows, omitted rows are retried once, and any still missing are placed in a direction-based catch-all ("Other expenses" / "Other income" / "Transfers") at low confidence for user approval — nothing remains in the old "Recipient / merchant review", "Credits / review" or "Transfers / review" placeholders, which were rule-based fallbacks for unidentified transactions. The existing-transactions flow defaults to all transactions, shows already-correct rows without updating them, and only applies user-approved changes.
