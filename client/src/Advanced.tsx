import React, { useEffect, useState } from "react";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import { DictationButton, useVoiceLanguage } from "./Voice";
import { InputAdornment } from "@mui/material";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  LinearProgress,
  MenuItem,
  Pagination,
  Paper,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";

type AdvancedProps = {
  page: string;
  month: string;
  api: (path: string, method?: string, body?: unknown) => Promise<any>;
  refresh: () => void;
};

type AssistantSession = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

type AssistantMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

function BoxTitle({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <Box>
      <Typography variant="h6">{title}</Typography>
      {description && (
        <Typography variant="body2" color="text.secondary">
          {description}
        </Typography>
      )}
    </Box>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <BoxTitle title={title} description={description} />
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
}

function inlineAssistantText(value: string) {
  return value.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <Box component="strong" key={index} sx={{ fontWeight: 800, color: "primary.dark" }}>
          {part.slice(2, -2)}
        </Box>
      );
    }
    return part.replace(/\*([^*]+)\*/g, "$1");
  });
}

function AssistantResponse({ text }: { text: string }) {
  const displayText = text.replace(/\$(?=\s*[\d,])/g, "₹");
  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 3 },
        bgcolor: "background.paper",
        borderColor: "divider",
        boxShadow: "0 16px 38px rgba(4,18,30,.16)",
      }}
    >
      <Stack spacing={1.25}>
        {displayText.split(/\r?\n/).map((line, index) => {
          const value = line.trim();
          if (!value) return <Box key={index} sx={{ height: 4 }} />;
          const heading = value.match(/^#{1,6}\s+(.+)/);
          if (heading) {
            return (
              <Typography key={index} variant="h6" sx={{ mt: index ? 1 : 0, color: "primary.dark" }}>
                {inlineAssistantText(heading[1])}
              </Typography>
            );
          }
          const numbered = value.match(/^(\d+)\.\s+(.+)/);
          if (numbered) {
            return (
              <Stack key={index} direction="row" spacing={1.25} alignItems="flex-start">
                <Chip label={numbered[1]} size="small" color="primary" sx={{ minWidth: 28, fontWeight: 800 }} />
                <Typography sx={{ lineHeight: 1.7, flex: 1 }}>{inlineAssistantText(numbered[2])}</Typography>
              </Stack>
            );
          }
          const bullet = value.match(/^[-*]\s+(.+)/);
          if (bullet) {
            return (
              <Stack key={index} direction="row" spacing={1.25} alignItems="flex-start" sx={{ pl: 1 }}>
                <Box component="span" sx={{ color: "secondary.main", fontSize: 20, lineHeight: 1.35 }}>•</Box>
                <Typography sx={{ lineHeight: 1.7, flex: 1 }}>{inlineAssistantText(bullet[1])}</Typography>
              </Stack>
            );
          }
          return (
            <Typography key={index} sx={{ lineHeight: 1.75, color: "text.primary" }}>
              {inlineAssistantText(value)}
            </Typography>
          );
        })}
      </Stack>
    </Paper>
  );
}

export function Advanced({ page, month, api, refresh }: AdvancedProps) {
  const [cards, setCards] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [reminders, setReminders] = useState<any[]>([]);
  const [billPage, setBillPage] = useState(1);
  const [reminderPage, setReminderPage] = useState(1);
  const [label, setLabel] = useState("");
  const [closing, setClosing] = useState("20");
  const [due, setDue] = useState("5");
  const [card, setCard] = useState("");
  const [total, setTotal] = useState("");
  const [minimum, setMinimum] = useState("");
  const [date, setDate] = useState(month + "-01");
  const [payment, setPayment] = useState("");
  const [bill, setBill] = useState("");
  const [rows, setRows] = useState<any[]>([]);
  const [importAiConsent, setImportAiConsent] = useState(false);
  const [importAiLoading, setImportAiLoading] = useState(false);
  const [importAiProgress, setImportAiProgress] = useState("");
  const [importWarning, setImportWarning] = useState("");
  const [closingBalance, setClosingBalance] = useState<{ amount: number; date: string } | null>(null);
  const [closingBalanceSaved, setClosingBalanceSaved] = useState(false);
  const [importPage, setImportPage] = useState(1);
  const [importMeta, setImportMeta] = useState<any>(null);
  const [importRejected, setImportRejected] = useState<any[]>([]);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [needsAiConsent, setNeedsAiConsent] = useState(false);
  const [statementPassword, setStatementPassword] = useState("");
  const [aiExtractConsent, setAiExtractConsent] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [question, setQuestion] = useState("");
  const { lang: voiceLang } = useVoiceLanguage();
  const [answer, setAnswer] = useState("");
  const [assistantSessions, setAssistantSessions] = useState<AssistantSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([]);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [operationLoading, setOperationLoading] = useState(false);
  const loadAssistantMessages = async (sessionId: string) => {
    const messages = await api(`/assistant/sessions/${sessionId}/messages`);
    setAssistantMessages(messages);
    const lastAnswer = [...messages].reverse().find((item: AssistantMessage) => item.role === "assistant");
    setAnswer(lastAnswer?.content || "");
  };
  const loadAssistantSessions = async () => {
    setAssistantLoading(true);
    try {
      let sessions: AssistantSession[] = await api("/assistant/sessions");
      if (!sessions.length) {
        const created = await api("/assistant/sessions", "POST", { title: "New conversation" });
        sessions = [created];
      }
      setAssistantSessions(sessions);
      const activeId = selectedSessionId && sessions.some((item) => item.id === selectedSessionId)
        ? selectedSessionId
        : sessions[0].id;
      setSelectedSessionId(activeId);
      await loadAssistantMessages(activeId);
    } finally {
      setAssistantLoading(false);
    }
  };
  const createAssistantSession = async () => {
    try {
      setOperationLoading(true);
      const session = await api("/assistant/sessions", "POST", { title: "New conversation" });
      setAssistantSessions((items) => [session, ...items]);
      setSelectedSessionId(session.id);
      setAssistantMessages([]);
      setAnswer("");
      setQuestion("");
      setConsent(false);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOperationLoading(false);
    }
  };
  const renameAssistantSession = async () => {
    const current = assistantSessions.find((item) => item.id === selectedSessionId);
    const title = window.prompt("Conversation name", current?.title || "New conversation")?.trim();
    if (!title || !selectedSessionId) return;
    try {
      const updated = await api(`/assistant/sessions/${selectedSessionId}`, "PATCH", { title });
      setAssistantSessions((items) => items.map((item) => item.id === updated.id ? updated : item));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const deleteAssistantSession = async () => {
    if (!selectedSessionId || !window.confirm("Delete this conversation?")) return;
    try {
      await api(`/assistant/sessions/${selectedSessionId}`, "DELETE");
      const remaining = assistantSessions.filter((item) => item.id !== selectedSessionId);
      if (!remaining.length) {
        await createAssistantSession();
        return;
      }
      setAssistantSessions(remaining);
      setSelectedSessionId(remaining[0].id);
      await loadAssistantMessages(remaining[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const load = async () => {
    setLoading(true);
    try {
      if (page === "Billing cycles") {
        setCards(await api("/cards"));
        setBills(await api("/bills"));
      }
      if (page === "Reminders") setReminders(await api("/reminders"));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load().catch((e) => setError(e.message));
    if (page === "AI assistant") loadAssistantSessions().catch((e) => setError(e.message));
  }, [page]);
  const run = async (operation: () => Promise<any>) => {
    try {
      setOperationLoading(true);
      setError("");
      setMessage("");
      const result = await operation();
      await load();
      refresh();
      setMessage(typeof result === "string" ? result : "Saved successfully");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOperationLoading(false);
    }
  };
  const importPageSize = 50;
  const listPageSize = 5;
  const visibleRows = rows.slice(
    (importPage - 1) * importPageSize,
    importPage * importPageSize,
  );
  const visibleBills = bills.slice(
    (billPage - 1) * listPageSize,
    billPage * listPageSize,
  );
  const visibleReminders = reminders.slice(
    (reminderPage - 1) * listPageSize,
    reminderPage * listPageSize,
  );
  const updateRow = (index: number, changes: Record<string, unknown>) =>
    setRows(
      rows.map((item, i) => (i === index ? { ...item, ...changes } : item)),
    );
  const learnImportRules = (rules: { label: string; category: string; kind: string }[]) => {
    const valid = rules.filter((rule) => rule.label?.trim() && rule.category?.trim() && rule.kind);
    for (let start = 0; start < valid.length; start += 200) {
      // Fire-and-forget: learning must never block or fail the import.
      void api("/categorize/learn", "POST", { rules: valid.slice(start, start + 200) }).catch(
        () => undefined,
      );
    }
  };

  const uploadStatement = async (file: File, extra: { password?: string; aiConsent?: boolean } = {}) => {
    if (file.size > 10 * 1024 * 1024) {
      setError("Files must be 10 MB or smaller.");
      return;
    }
    setImportFile(file);
    setOperationLoading(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.append("file", file);
      if (extra.password) form.append("password", extra.password);
      if (extra.aiConsent) form.append("aiConsent", "true");
      const data = await api("/import/preview", "POST", form);
      setImportWarning(data.warning || "");
      setNeedsPassword(Boolean(data.needsPassword));
      setNeedsAiConsent(Boolean(data.needsAiConsent));
      if (data.needsPassword || data.needsAiConsent) {
        setRows([]);
        setImportMeta(null);
        return;
      }
      const previewRows = (data.rows || []).map((row: any) => ({
        ...row,
        _selected: !row.duplicate,
      }));
      setRows(previewRows);
      setImportMeta(data);
      setImportRejected(data.rejected || []);
      setClosingBalance(data.closingBalance || null);
      setClosingBalanceSaved(false);
      setImportAiConsent(false);
      setAiExtractConsent(false);
      setStatementPassword("");
      setImportPage(1);
      if (!previewRows.length)
        setError("No transactions could be detected in that file. Try downloading the statement again as XLSX, CSV or PDF from your bank/card app.");
      else
        setMessage(
          `Detected ${data.issuer || "statement"} (${data.format || "file"}): ${previewRows.length} transactions ready for review. Nothing is saved until you confirm.`,
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOperationLoading(false);
    }
  };
  const categoriseImportRows = async () => {
    if (!rows.length || !importAiConsent || importAiLoading) return;
    const snapshot = rows;
    const total = snapshot.length;
    let updated = [...snapshot];
    let categorised = 0;
    let changed = 0;
    let missing = 0;
    let processed = 0;
    let fatalError = "";
    // Small batches (25 rows; the server dedupes repeated merchants inside
    // each batch) with one retry, then split-in-half on timeout/5xx, so a
    // large statement import cannot stall on one slow Gemini call.
    const processRange = async (start: number, end: number, attempt: number): Promise<void> => {
      if (fatalError || start >= end) return;
      const batch = snapshot.slice(start, end);
      setImportAiProgress(`Categorising ${processed}/${total}…`);
      try {
        const data = await api("/categorize/ai", "POST", {
          consent: true,
          transactions: batch.map((row) => ({
            label: row.label,
            amount: Number(row.amount) || 0,
            date: row.date,
            kind: row.kind,
            currentCategory: row.category || "",
          })),
        });
        const seenIndices = new Set<number>();
        for (const result of data.results || []) {
          const rowIndex = start + Number(result.index);
          if (!Number.isInteger(rowIndex) || rowIndex < start || rowIndex >= end) continue;
          if (seenIndices.has(rowIndex)) continue;
          seenIndices.add(rowIndex);
          const previous = updated[rowIndex];
          if (!previous) continue;
          if ((previous.category || "") !== result.category) changed += 1;
          updated[rowIndex] = {
            ...previous,
            category: result.category,
            kind: result.kindChanged && result.kind ? result.kind : previous.kind,
            _confidence: Number(result.confidence) || 0,
            _reason: result.reason || "",
            _source: result.source === "learned" ? "learned" : "ai",
            _aiCategorised: true,
            _manualCategory: false,
            _wasReview: [
              "Recipient / merchant review",
              "Credits / review",
              "Transfers / review",
              "",
            ].includes((previous.category || "").trim()),
          };
          categorised += 1;
        }
        missing += batch.length - seenIndices.size;
        processed += batch.length;
        // Apply each successful batch immediately so a later failure keeps it.
        setRows([...updated]);
        setImportAiProgress(`Categorising ${processed}/${total}…`);
      } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        if (/rejected the api key|not configured|quota|rate limit/i.test(detail)) {
          fatalError = detail;
          return;
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 700));
          return processRange(start, end, 1);
        }
        if (end - start > 1) {
          const middle = start + Math.ceil((end - start) / 2);
          await processRange(start, middle, 0);
          await processRange(middle, end, 0);
          return;
        }
        fatalError = detail;
      }
    };
    try {
      setImportAiLoading(true);
      setError("");
      setMessage("");
      for (let start = 0; start < total && !fatalError; start += 25)
        await processRange(start, Math.min(start + 25, total), 0);
      if (fatalError) throw Error(fatalError);
      setMessage(
        `AI categorised ${categorised} rows, ${changed} changed category` +
          (missing > 0
            ? `; ${missing} row${missing === 1 ? " was" : "s were"} not returned and ${missing === 1 ? "is" : "are"} unchanged — run categorisation again to retry ${missing === 1 ? "it" : "them"}.`
            : ""),
      );
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      setError(
        categorised > 0 || processed > 0
          ? `${detail} Categorised ${categorised} of ${total} rows before the failure; successful batches were kept and the remaining rows are unchanged.`
          : detail,
      );
    } finally {
      setImportAiLoading(false);
      setImportAiProgress("");
    }
  };

  return (
    <Stack spacing={2.5}>
      {error && (
        <Alert severity="error" onClose={() => setError("")}>
          {error}
        </Alert>
      )}
      {message && <Alert severity="success">{message}</Alert>}
      {loading && <LinearProgress aria-label="Loading section" />}
      {page === "Billing cycles" && (
        <>
          <Section
            title="Add credit card cycle"
            description="Set the statement closing and payment due dates for a card."
          >
            <TextField
              label="Card name"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField
                label="Closing day (1–28)"
                type="number"
                value={closing}
                onChange={(e) => setClosing(e.target.value)}
              />
              <TextField
                label="Due day (1–28)"
                type="number"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </Stack>
            <Button
              variant="contained"
              sx={{ alignSelf: "flex-start" }}
              disabled={operationLoading || !label.trim()}
              startIcon={operationLoading ? <CircularProgress size={18} color="inherit" /> : undefined}
              onClick={() =>
                run(() =>
                  api("/cards", "POST", {
                    label,
                    closing_day: Number(closing),
                    due_day: Number(due),
                  }),
                )
              }
            >
              {operationLoading ? "Adding…" : "Add card"}
            </Button>
            <Divider />
            <BoxTitle title={`Record statement for ${month}`} />
            <TextField
              select
              label="Card"
              value={card}
              onChange={(e) => setCard(e.target.value)}
            >
              {cards.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.label}
                </MenuItem>
              ))}
            </TextField>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField
                label="Statement total"
                type="number"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
              />
              <TextField
                label="Minimum due"
                type="number"
                value={minimum}
                onChange={(e) => setMinimum(e.target.value)}
              />
            </Stack>
            <Button
              variant="contained"
              sx={{ alignSelf: "flex-start" }}
              disabled={operationLoading || !card || !total || !minimum}
              startIcon={operationLoading ? <CircularProgress size={18} color="inherit" /> : undefined}
              onClick={() =>
                run(() =>
                  api("/bills", "POST", {
                    card_id: card,
                    month,
                    total: Number(total),
                    minimum: Number(minimum),
                  }),
                )
              }
            >
              {operationLoading ? "Saving…" : "Save statement"}
            </Button>
          </Section>
          {!loading && cards.length === 0 && (
            <Alert severity="warning">
              Add a credit card cycle before recording a statement.
            </Alert>
          )}
          {bills.length > 0 && (
            <Section
              title="Statements"
              description="Review outstanding balances before recording a repayment."
            >
              <Stack spacing={1}>
                {visibleBills.map((b) => (
                  <Paper key={b.id} variant="outlined" sx={{ p: 2 }}>
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      justifyContent="space-between"
                      spacing={1}
                    >
                      <BoxTitle
                        title={b.label}
                        description={`Due ${String(b.due).slice(0, 10)}`}
                      />
                      <Chip
                        label={`Outstanding ₹${b.outstanding}`}
                        color={
                          Number(b.outstanding) > 0 ? "warning" : "success"
                        }
                        size="small"
                      />
                    </Stack>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mt: 1 }}
                    >
                      Total ₹{b.total} · Minimum ₹{b.minimum} · Paid ₹{b.paid}
                    </Typography>
                  </Paper>
                ))}
              </Stack>
              <Pagination
                page={billPage}
                count={Math.ceil(bills.length / listPageSize)}
                onChange={(_, value) => setBillPage(value)}
                sx={{ alignSelf: "center" }}
              />
              <Divider />
              <BoxTitle title="Record repayment" />
              <TextField
                select
                label="Statement to repay"
                value={bill}
                onChange={(e) => setBill(e.target.value)}
              >
                {bills.map((b) => (
                  <MenuItem key={b.id} value={b.id}>
                    {b.label} — {String(b.closing).slice(0, 10)}
                  </MenuItem>
                ))}
              </TextField>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField
                  label="Payment date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
                <TextField
                  label="Payment amount"
                  type="number"
                  value={payment}
                  onChange={(e) => setPayment(e.target.value)}
                />
              </Stack>
              <Button
                variant="contained"
                sx={{ alignSelf: "flex-start" }}
                disabled={operationLoading || !bill || !payment || !date}
                startIcon={operationLoading ? <CircularProgress size={18} color="inherit" /> : undefined}
                onClick={() =>
                  run(() =>
                    api("/bills/" + bill + "/pay", "POST", {
                      value: Number(payment),
                      date,
                    }),
                  )
                }
              >
                {operationLoading ? "Recording…" : "Record repayment"}
              </Button>
            </Section>
          )}
        </>
      )}
      {page === "Reminders" && (
        <Section
          title="Payment reminders"
          description="Schedule a reminder for an upcoming payment."
        >
          <TextField
            label="Payment reminder"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <TextField
            label="Due date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Button
            variant="contained"
            sx={{ alignSelf: "flex-start" }}
            disabled={operationLoading || !label.trim() || !date}
            startIcon={operationLoading ? <CircularProgress size={18} color="inherit" /> : undefined}
            onClick={() =>
              run(() => api("/reminders", "POST", { label, due: date }))
            }
          >
            {operationLoading ? "Scheduling…" : "Schedule email reminder"}
          </Button>
          {!loading && reminders.length === 0 && (
            <Alert severity="warning">
              No reminders are scheduled yet. Email delivery also requires SMTP settings on the server.
            </Alert>
          )}
          {visibleReminders.map((r) => (
            <Paper key={r.id} variant="outlined" sx={{ p: 1.5 }}>
              <Stack direction="row" justifyContent="space-between">
                <Typography>{r.label}</Typography>
                <Chip
                  label={r.sent ? "Sent" : "Pending"}
                  size="small"
                  color={r.sent ? "success" : "default"}
                />
              </Stack>
              <Typography variant="caption" color="text.secondary">
                {String(r.due).slice(0, 10)}
              </Typography>
            </Paper>
          ))}
          {reminders.length > listPageSize && (
            <Pagination
              page={reminderPage}
              count={Math.ceil(reminders.length / listPageSize)}
              onChange={(_, value) => setReminderPage(value)}
              sx={{ alignSelf: "center" }}
            />
          )}
        </Section>
      )}
      {page === "Statement import" && (
        <Section
          title="Import a statement"
          description="Upload any statement — bank, credit card or UPI/wallet — review every row, then confirm the import."
        >
          <Alert severity="info">
            Supports PDF, XLS, XLSX, CSV, TSV and TXT from ICICI, SBI, SBI Card,
            HDFC, Axis, Kotak, Paytm, PhonePe, Google Pay and most other banks.
            The issuer and layout are detected automatically; credits are not
            necessarily income, and possible duplicates are flagged and
            unselected. Nothing is saved until you confirm.
          </Alert>
          {importWarning && <Alert severity="warning" onClose={() => setImportWarning("")}>{importWarning}</Alert>}
          <Paper
            variant="outlined"
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void uploadStatement(file);
            }}
            sx={{
              p: 3, textAlign: "center", borderStyle: "dashed",
              borderColor: dragOver ? "primary.main" : "divider",
              bgcolor: dragOver ? "action.hover" : "transparent",
            }}
          >
            <Stack spacing={1.5} alignItems="center">
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Drag &amp; drop your statement here
              </Typography>
              <Typography variant="body2" color="text.secondary">
                PDF · XLS · XLSX · CSV · TSV · TXT — up to 10 MB
                {importFile ? ` · Last file: ${importFile.name}` : ""}
              </Typography>
              <Button component="label" variant="contained" disabled={operationLoading}>
                {operationLoading ? "Reading statement…" : "Choose statement file"}
                <input
                  hidden
                  type="file"
                  accept=".pdf,.xlsx,.xls,.csv,.tsv,.txt"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void uploadStatement(file);
                  }}
                />
              </Button>
            </Stack>
          </Paper>
          {needsPassword && importFile && (
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
              <TextField
                label="Statement password"
                type="password"
                value={statementPassword}
                autoComplete="off"
                helperText="Used only to read this file. Never stored or logged."
                onChange={(e) => setStatementPassword(e.target.value)}
                sx={{ flex: 1 }}
              />
              <Button
                variant="contained"
                disabled={!statementPassword || operationLoading}
                onClick={() => void uploadStatement(importFile, { password: statementPassword })}
              >
                Unlock &amp; read
              </Button>
            </Stack>
          )}
          {needsAiConsent && importFile && (
            <Stack spacing={1}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={aiExtractConsent}
                    onChange={(e) => setAiExtractConsent(e.target.checked)}
                  />
                }
                label="I agree to send this PDF to Gemini AI (using my existing key) to extract its transactions for preview. I will review every row before importing."
              />
              <Button
                variant="contained"
                sx={{ alignSelf: "flex-start" }}
                disabled={!aiExtractConsent || operationLoading}
                startIcon={operationLoading ? <CircularProgress size={18} color="inherit" /> : <AutoAwesomeIcon />}
                onClick={() => void uploadStatement(importFile, { aiConsent: true })}
              >
                {operationLoading ? "Extracting with Gemini…" : "Extract with Gemini AI"}
              </Button>
            </Stack>
          )}
          {rows.length > 0 && (
            <>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {rows.length} rows ready for review
                {importMeta?.issuer ? ` — ${importMeta.issuer}` : ""}
                {importMeta?.statementType ? ` (${importMeta.statementType === "card" ? "credit card" : importMeta.statementType})` : ""}
              </Typography>
              {importMeta?.summary && (
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Chip label={`${importMeta.summary.count} transactions`} />
                  <Chip color="success" variant="outlined" label={`${importMeta.summary.creditCount} credits · ₹${Number(importMeta.summary.creditTotal).toLocaleString("en-IN")}`} />
                  <Chip color="error" variant="outlined" label={`${importMeta.summary.debitCount} debits · ₹${Number(importMeta.summary.debitTotal).toLocaleString("en-IN")}`} />
                  {importMeta.summary.duplicateCount > 0 && (
                    <Chip color="warning" label={`${importMeta.summary.duplicateCount} possible duplicates`} />
                  )}
                  {importMeta.summary.rejectedCount > 0 && (
                    <Chip color="warning" variant="outlined" label={`${importMeta.summary.rejectedCount} rows could not be read`} />
                  )}
                  {importMeta.summary.reconciliation && (
                    <Chip
                      color={importMeta.summary.reconciliation.matches ? "success" : "warning"}
                      variant="outlined"
                      label={importMeta.summary.reconciliation.matches ? "Balance reconciles ✓" : "Balance does not reconcile"}
                    />
                  )}
                </Stack>
              )}
              {importRejected.length > 0 && (
                <Alert severity="warning">
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    Rows that could not be read (not imported):
                  </Typography>
                  {importRejected.slice(0, 10).map((r: any, i: number) => (
                    <Typography key={i} variant="caption" display="block">
                      Row {r.row}: {r.reason}{r.text ? ` — ${r.text}` : ""}
                    </Typography>
                  ))}
                  {importRejected.length > 10 && (
                    <Typography variant="caption" display="block">
                      …and {importRejected.length - 10} more.
                    </Typography>
                  )}
                </Alert>
              )}
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                <Typography variant="body2">
                  {rows.filter((r) => r._selected !== false).length} of {rows.length} selected
                </Typography>
                <Button size="small" onClick={() => setRows(rows.map((r) => ({ ...r, _selected: true })))}>Select all</Button>
                <Button size="small" onClick={() => setRows(rows.map((r) => ({ ...r, _selected: false })))}>Select none</Button>
                <Button size="small" onClick={() => setRows(rows.map((r) => ({ ...r, _selected: !r.duplicate })))}>Exclude duplicates</Button>
              </Stack>
              {closingBalance && (
                <Alert
                  severity="success"
                  action={
                    closingBalanceSaved ? undefined : (
                      <Button
                        color="inherit"
                        size="small"
                        disabled={operationLoading}
                        onClick={() =>
                          run(async () => {
                            await api("/balance-checkpoints", "POST", {
                              amount: closingBalance.amount,
                              date: closingBalance.date,
                              label: "Statement closing balance",
                              source: "statement",
                            });
                            setClosingBalanceSaved(true);
                            return "Saved as your actual balance — see the Dashboard reality check.";
                          })
                        }
                      >
                        Use as actual balance
                      </Button>
                    )
                  }
                >
                  This statement&apos;s closing balance is{" "}
                  <strong>
                    {new Intl.NumberFormat("en-IN", {
                      style: "currency",
                      currency: "INR",
                      minimumFractionDigits: 2,
                    }).format(closingBalance.amount)}
                  </strong>{" "}
                  on {closingBalance.date}.
                  {closingBalanceSaved
                    ? " Saved — the Dashboard now compares it with your recorded transactions."
                    : " Save it so the Dashboard can reconcile recorded transactions against your real bank balance."}
                </Alert>
              )}
              <Stack spacing={1}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={importAiConsent}
                      disabled={importAiLoading}
                      onChange={(e) => setImportAiConsent(e.target.checked)}
                    />
                  }
                  label="I agree to send masked descriptions, amounts and dates from these preview rows to Gemini AI for categorisation. Learned merchant rules are applied instantly without AI."
                />
                <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
                  <Button
                    variant="outlined"
                    sx={{ alignSelf: "flex-start" }}
                    disabled={!importAiConsent || importAiLoading || operationLoading || rows.length === 0}
                    startIcon={
                      importAiLoading ? (
                        <CircularProgress size={18} color="inherit" />
                      ) : (
                        <AutoAwesomeIcon />
                      )
                    }
                    onClick={categoriseImportRows}
                  >
                    {importAiLoading ? importAiProgress || "Categorising…" : "Categorise with Gemini AI"}
                  </Button>
                  {importAiLoading && (
                    <Typography variant="body2" color="text.secondary" aria-live="polite">
                      {importAiProgress}
                    </Typography>
                  )}
                </Stack>
                {importAiLoading && <LinearProgress aria-label="Categorising import rows" />}
                <Typography variant="caption" color="text.secondary">
                  Every preview row is categorised. &quot;Recipient / merchant review&quot;, &quot;Credits /
                  review&quot; and &quot;Transfers / review&quot; were placeholders the old rule-based system
                  used when it couldn&apos;t identify a transaction — AI assigns a proper category to each one.
                  Suggestions only update this preview: nothing is imported until you confirm below, and you can
                  edit any category yourself.
                </Typography>
              </Stack>
              <Stack spacing={1}>
                {visibleRows.map((row, index) => {
                  const rowIndex = (importPage - 1) * importPageSize + index;
                  return (
                    <Paper
                      key={rowIndex}
                      variant="outlined"
                      sx={{
                        p: 1.5,
                        ...(row._wasReview
                          ? { borderColor: "warning.main", bgcolor: "action.hover" }
                          : {}),
                      }}
                    >
                      <Stack
                        direction={{ xs: "column", md: "row" }}
                        spacing={1}
                        alignItems={{ md: "center" }}
                      >
                        <Checkbox
                          checked={row._selected !== false}
                          onChange={(e) => updateRow(rowIndex, { _selected: e.target.checked })}
                          inputProps={{ "aria-label": "Include this transaction" }}
                        />
                        {row.duplicate && (
                          <Chip
                            size="small"
                            color="warning"
                            label={row.duplicate === "existing" ? "Already in FinTrack?" : "Duplicate in file?"}
                          />
                        )}
                        <TextField
                          label="Date"
                          value={row.date}
                          sx={{ flex: 1, minWidth: 0 }}
                          onChange={(e) =>
                            updateRow(rowIndex, { date: e.target.value })
                          }
                        />
                        <TextField
                          label="Description"
                          value={row.label}
                          sx={{ flex: 2, minWidth: 0 }}
                          onChange={(e) =>
                            updateRow(rowIndex, { label: e.target.value })
                          }
                        />
                        <TextField
                          label="Category"
                          value={row.category || ""}
                          sx={{ flex: 1.5, minWidth: 0 }}
                          onChange={(e) =>
                            updateRow(rowIndex, {
                              category: e.target.value,
                              _manualCategory: true,
                              _aiCategorised: false,
                              _confidence: undefined,
                              _reason: undefined,
                              _source: undefined,
                              _wasReview: undefined,
                            })
                          }
                        />
                        <TextField
                          label="Amount"
                          type="number"
                          value={row.amount}
                          sx={{ flex: 1, minWidth: 0 }}
                          onChange={(e) =>
                            updateRow(rowIndex, {
                              amount: Number(e.target.value),
                            })
                          }
                        />
                        <TextField
                          select
                          label="Type"
                          value={row.kind}
                          sx={{ flex: 1, minWidth: 0 }}
                          onChange={(e) =>
                            updateRow(rowIndex, { kind: e.target.value })
                          }
                        >
                          {[
                            "income",
                            "expense",
                            "repayment",
                            "borrowing",
                            "transfer_in",
                            "transfer_out",
                            "credit_review",
                            "refund",
                          ].map((kind) => (
                            <MenuItem key={kind} value={kind}>
                              {kind}
                            </MenuItem>
                          ))}
                        </TextField>
                        <Button
                          color="error"
                          onClick={() => {
                            setRows(rows.filter((_, i) => i !== rowIndex));
                            setImportPage(
                              Math.min(
                                importPage,
                                Math.max(
                                  1,
                                  Math.ceil((rows.length - 1) / importPageSize),
                                ),
                              ),
                            );
                          }}
                        >
                          Remove
                        </Button>
                      </Stack>
                      {row._source && (
                        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }} flexWrap="wrap">
                          <Tooltip title={row._reason || ""}>
                            <Chip
                              size="small"
                              color={row._source === "learned" ? "success" : "primary"}
                              variant="outlined"
                              label={
                                row._source === "learned"
                                  ? "Learned"
                                  : `AI ${Math.round((Number(row._confidence) || 0) * 100)}%`
                              }
                            />
                          </Tooltip>
                          {row._wasReview && (
                            <Chip size="small" color="warning" label="Leaving review bucket" />
                          )}
                          {row._reason && (
                            <Typography variant="caption" color="text.secondary">
                              {row._reason}
                            </Typography>
                          )}
                        </Stack>
                      )}
                    </Paper>
                  );
                })}
              </Stack>
              <Pagination
                page={importPage}
                count={Math.ceil(rows.length / importPageSize)}
                onChange={(_, value) => setImportPage(value)}
                sx={{ alignSelf: "center" }}
              />
              <Button
                variant="contained"
                sx={{ alignSelf: "flex-start" }}
                disabled={operationLoading || importAiLoading || rows.filter((r) => r._selected !== false).length === 0}
                startIcon={operationLoading ? <CircularProgress size={18} color="inherit" /> : undefined}
                onClick={() =>
                  run(async () => {
                    const selectedRows = rows.filter((row) => row._selected !== false);
                    const learnRules = selectedRows
                      .filter((row) => row._aiCategorised || row._manualCategory)
                      .map((row) => ({ label: row.label, category: row.category, kind: row.kind }));
                    const cleanRows = selectedRows.map((row) =>
                      Object.fromEntries(
                        Object.entries(row).filter(
                          ([key]) => !key.startsWith("_") && !["balance", "duplicate", "direction"].includes(key),
                        ),
                      ),
                    );
                    const result = await api("/import/commit", "POST", { rows: cleanRows });
                    setRows([]);
                    setImportAiConsent(false);
                    learnImportRules(learnRules);
                    return `Import complete: ${result.inserted} new transaction${result.inserted === 1 ? "" : "s"} added; ${result.skipped} duplicate${result.skipped === 1 ? "" : "s"} skipped.`;
                  })
                }
              >
                {operationLoading ? "Importing…" : `Confirm ${rows.filter((r) => r._selected !== false).length} reviewed transactions`}
              </Button>
            </>
          )}
        </Section>
      )}
      {page === "AI assistant" && (
        <Section
          title="AI assistant"
          description="Keep separate conversations for budgeting, spending reviews, or any other topic. The assistant uses your latest six months of category totals by default."
        >
          <Alert severity="info">
            This is guidance only. It does not make financial decisions or
            execute transactions.
          </Alert>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ xs: "stretch", sm: "center" }}>
            <FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
              <InputLabel id="assistant-session-label">Conversation</InputLabel>
              <Select
                labelId="assistant-session-label"
                label="Conversation"
                value={selectedSessionId}
                disabled={assistantLoading || !assistantSessions.length}
                onChange={async (event) => {
                  const id = event.target.value;
                  setSelectedSessionId(id);
                  setQuestion("");
                  setConsent(false);
                  try {
                    await loadAssistantMessages(id);
                  } catch (e) {
                    setError(e instanceof Error ? e.message : String(e));
                  }
                }}
              >
                {assistantSessions.map((session) => (
                  <MenuItem key={session.id} value={session.id}>{session.title}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <Button variant="outlined" onClick={createAssistantSession} disabled={operationLoading}>
              New
            </Button>
            <Button variant="text" onClick={renameAssistantSession} disabled={!selectedSessionId || operationLoading}>
              Rename
            </Button>
            <Button color="error" variant="text" onClick={deleteAssistantSession} disabled={!selectedSessionId || operationLoading}>
              Delete
            </Button>
          </Stack>
          {assistantLoading && <LinearProgress />}
          {assistantMessages.length > 0 && (
            <Stack spacing={1.25} sx={{ maxHeight: 420, overflowY: "auto", pr: 0.5 }}>
              {assistantMessages.map((message) => message.role === "assistant" ? (
                <AssistantResponse key={message.id} text={message.content} />
              ) : (
                <Paper key={message.id} sx={{ p: 2, bgcolor: "action.hover", border: "1px solid", borderColor: "divider" }}>
                  <Typography variant="caption" color="text.secondary">You</Typography>
                  <Typography sx={{ mt: 0.5, whiteSpace: "pre-wrap" }}>{message.content}</Typography>
                </Paper>
              ))}
            </Stack>
          )}
          <TextField
            multiline
            minRows={4}
            label="Ask about your finances"
            placeholder="How can I reduce my discretionary spending? Mention a specific month or category when useful."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end" sx={{ alignSelf: "flex-start", mt: 1 }}>
                  <DictationButton
                    lang={voiceLang}
                    label="Dictate your question"
                    onText={(text) =>
                      setQuestion((current) => (current ? `${current} ${text}` : text))
                    }
                  />
                </InputAdornment>
              ),
            }}
          />
          <Typography component="label" variant="body2">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />{" "}
            I agree to send six-month category aggregates for assistant guidance.
          </Typography>
          <Button
            variant="contained"
            disabled={!consent || !question.trim()}
            sx={{ alignSelf: "flex-start" }}
            startIcon={operationLoading ? <CircularProgress size={18} color="inherit" /> : undefined}
            onClick={() =>
              (async () => {
                try {
                  setOperationLoading(true);
                  setError("");
                  const result = await api("/assistant", "POST", {
                    question,
                    consent,
                    sessionId: selectedSessionId,
                  });
                  setAnswer(result.answer);
                  setQuestion("");
                  setConsent(false);
                  await loadAssistantMessages(selectedSessionId);
                  const sessions: AssistantSession[] = await api("/assistant/sessions");
                  setAssistantSessions(sessions);
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                } finally {
                  setOperationLoading(false);
                }
              })()
            }
          >
            {operationLoading ? "Thinking…" : "Ask assistant"}
          </Button>
          {!consent && (
            <Alert severity="warning">
              Confirm consent before sending your six-month category totals for assistant guidance.
            </Alert>
          )}
        </Section>
      )}
    </Stack>
  );
}
