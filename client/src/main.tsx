import { Advanced } from "./Advanced";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  CssBaseline,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  FormControl,
  InputLabel,
  IconButton,
  LinearProgress,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Pagination,
  Paper,
  Select,
  SelectChangeEvent,
  Stack,
  Collapse,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ThemeProvider,
  Typography,
  createTheme,
} from "@mui/material";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import dayjs from "dayjs";

type Entry = {
  id?: string;
  kind: string;
  label: string;
  category: string;
  amount: string;
  date: string;
  method: string;
};
const kinds = [
  "income",
  "borrowing",
  "expense",
  "repayment",
  "budget",
  "card",
  "emi",
  "insurance",
  "transfer_in",
  "transfer_out",
  "credit_review",
  "refund",
  "goal",
  "account",
];
const categories = [
  "Food & dining",
  "Groceries",
  "Petrol & travel",
  "Term life insurance",
  "Health insurance",
  "Internet & mobile",
  "Personal expenses",
  "Shopping & movies",
  "House rent",
  "Emergency reserve",
  "Amazon Pay ICICI",
  "SBI BPCL",
  "RBL Play",
  "Phone EMI",
  "Other",
];
const methods = [
  "UPI",
  "Cash",
  "Debit card",
  "Credit card",
  "Bank transfer",
  "Auto debit",
  "Not applicable",
];
const today = () => new Date().toLocaleDateString("en-CA");
const empty = (kind = "expense"): Entry => ({
  kind,
  label: "",
  category: "Other",
  amount: "",
  date: today(),
  method: "UPI",
});
const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);

async function api(path: string, method = "GET", body?: unknown) {
  const isFormData = body instanceof FormData;
  const requestBody =
    body === undefined
      ? undefined
      : body instanceof FormData
        ? body
        : JSON.stringify(body);
  const response = await fetch("/api" + path, {
    method,
    headers: isFormData ? undefined : { "Content-Type": "application/json" },
    body: requestBody,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || "Request failed");
  return data;
}

const theme = createTheme({
  palette: {
    primary: { main: "#176b60", dark: "#0d4b43", contrastText: "#fff" },
    secondary: { main: "#e98a62" },
    success: { main: "#2f9d72" },
    info: { main: "#3e9dc4" },
    background: { default: "#f5f8f7", paper: "#fff" },
    text: { primary: "#17312e", secondary: "#60736f" },
  },
  shape: { borderRadius: 16 },
  typography: {
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    h4: { fontWeight: 800, letterSpacing: "-0.03em" },
    h5: { fontWeight: 750 },
    h6: { fontWeight: 700 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 12,
          textTransform: "none",
          fontWeight: 750,
          transition: "transform .2s ease, box-shadow .2s ease",
        },
        contained: {
          background: "linear-gradient(135deg,#176b60,#2b8b7c)",
          "&:hover": {
            background: "linear-gradient(135deg,#0d4b43,#176b60)",
            transform: "translateY(-1px)",
            boxShadow: "0 8px 18px rgba(23,107,96,.22)",
          },
        },
      },
    },
    MuiTextField: { defaultProps: { fullWidth: true, size: "small" } },
    MuiCard: {
      styleOverrides: {
        root: {
          border: "1px solid #e2ece9",
          borderRadius: 20,
          boxShadow: "0 12px 34px rgba(23,49,46,.07)",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          borderRadius: 16,
        },
      },
    },
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          background:
            "radial-gradient(circle at 90% 0%, rgba(62,157,196,.10), transparent 28rem), linear-gradient(135deg,#f5f8f7 0%,#eef7f3 100%)",
        },
        "::selection": { backgroundColor: "#bfe5dc", color: "#0d4b43" },
      },
    },
  },
});

const pages: Record<string, string[]> = {
  Transactions: [
    "expense",
    "repayment",
    "refund",
    "transfer_in",
    "transfer_out",
    "credit_review",
  ],
  Budgets: ["budget"],
  "Income & debt": ["income", "borrowing"],
  "Credit cards": ["card"],
  EMIs: ["emi"],
  Insurance: ["insurance"],
  "Savings goals": ["goal"],
  "Bank accounts": ["account"],
};
const navGroups: Record<string, string[]> = {
  Overview: ["Dashboard", "Reports"],
  Money: ["Transactions", "Budgets", "Income & debt"],
  Planning: ["Billing cycles", "Reminders", "Savings goals", "Insurance"],
  Accounts: ["Credit cards", "EMIs", "Bank accounts"],
  Tools: ["Statement import", "AI assistant"],
};
const navGroupIcons: Record<string, string> = {
  Overview: "01",
  Money: "02",
  Planning: "03",
  Accounts: "04",
  Tools: "05",
};

function Navigation({
  page,
  setPage,
  onNavigate,
}: {
  page: string;
  setPage: (page: string) => void;
  onNavigate?: () => void;
}) {
  const activeGroup = Object.entries(navGroups).find(([, items]) =>
    items.includes(page),
  )?.[0];
  const [expanded, setExpanded] = useState(activeGroup || "Overview");

  return (
    <List disablePadding sx={{ display: "grid", gap: 0.75 }}>
      {Object.entries(navGroups).map(([group, items]) => {
        const isOpen = expanded === group;
        return (
          <Box key={group}>
            <Button
              fullWidth
              onClick={() => setExpanded(isOpen ? "" : group)}
              sx={{
                color: "rgba(255,255,255,.82)",
                justifyContent: "space-between",
                px: 1,
                py: 0.9,
                minHeight: 42,
                fontSize: 12,
                letterSpacing: ".02em",
                textTransform: "none",
                borderRadius: 2.5,
                border: isOpen ? "1px solid rgba(255,255,255,.12)" : "1px solid transparent",
                bgcolor: isOpen ? "rgba(255,255,255,.07)" : "transparent",
                "&:hover": { bgcolor: "rgba(255,255,255,.1)" },
              }}
            >
              <Stack direction="row" spacing={1} alignItems="center">
                <Box
                  component="span"
                  sx={{
                    display: "grid",
                    placeItems: "center",
                    width: 25,
                    height: 25,
                    borderRadius: 1.5,
                    bgcolor: isOpen ? "secondary.main" : "rgba(255,255,255,.1)",
                    color: isOpen ? "#fff" : "rgba(255,255,255,.7)",
                    fontSize: 10,
                    fontWeight: 900,
                  }}
                >
                  {navGroupIcons[group]}
                </Box>
                <Box component="span" sx={{ fontWeight: 800 }}>{group}</Box>
              </Stack>
              <Box
                component="span"
                aria-hidden="true"
                sx={{
                  width: 8,
                  height: 8,
                  borderRight: "2px solid currentColor",
                  borderBottom: "2px solid currentColor",
                  transform: isOpen ? "rotate(225deg)" : "rotate(45deg)",
                  transition: "transform .2s ease",
                  mr: 0.5,
                  mt: isOpen ? 0.5 : -0.5,
                }}
              />
            </Button>
            <Collapse in={isOpen} timeout="auto" unmountOnExit>
              <List disablePadding sx={{ pl: 0.75 }}>
                {items.map((item) => (
                  <ListItemButton
                    key={item}
                    selected={page === item}
                    onClick={() => {
                      setPage(item);
                      onNavigate?.();
                    }}
                    sx={{
                      minHeight: 36,
                      borderRadius: 2,
                      color: "white",
                      mb: 0.25,
                      pl: 2.5,
                      borderLeft: page === item ? "3px solid #e98a62" : "3px solid transparent",
                      "&.Mui-selected": { bgcolor: "rgba(61,143,130,.75)" },
                      "&.Mui-selected:hover, &:hover": { bgcolor: "rgba(61,143,130,.9)" },
                    }}
                  >
                    <ListItemText
                      primary={item}
                      primaryTypographyProps={{ fontSize: 13, fontWeight: 700 }}
                    />
                  </ListItemButton>
                ))}
              </List>
            </Collapse>
          </Box>
        );
      })}
    </List>
  );
}

function StatCard({
  label,
  value,
  warm = false,
}: {
  label: string;
  value: number;
  warm?: boolean;
}) {
  return (
    <Card
      sx={{
        height: "100%",
        background: warm ? "linear-gradient(135deg,#fff7f2,#fff)" : undefined,
      }}
    >
      <CardContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {label}
        </Typography>
        <Typography
          variant="h5"
          color={warm ? "secondary.main" : "text.primary"}
        >
          {money(value)}
        </Typography>
      </CardContent>
    </Card>
  );
}

function App() {
  const [user, setUser] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busyRequests, setBusyRequests] = useState(0);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState("");
  const [records, setRecords] = useState<Entry[]>([]);
  const [page, setPage] = useState("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [recordPage, setRecordPage] = useState(1);
  const [edit, setEdit] = useState<Entry | null>(null);
  const resetToken = new URLSearchParams(location.search).get("reset");
  const request = async (path: string, method = "GET", body?: unknown) => {
    setBusyRequests((value) => value + 1);
    try {
      return await api(path, method, body);
    } finally {
      setBusyRequests((value) => Math.max(0, value - 1));
    }
  };
  const load = async () => {
    try {
      setRecords(await request("/records"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  useEffect(() => {
    request("/me")
      .then((u) => {
        setUser(u.email);
        load();
      })
      .catch(() => undefined)
      .finally(() => setSessionLoading(false));
  }, []);
  const login = async () => {
    try {
      setError("");
      setAuthMessage("");
      setAuthLoading(true);
      const u = await request(
        "/auth/" + (register ? "register" : "login"),
        "POST",
        { email, password },
      );
      setUser(u.email);
      setPassword("");
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAuthLoading(false);
    }
  };
  const filtered = records.filter((r) => r.date.slice(0, 7) === month);
  const recordItems = filtered.filter((r) => pages[page]?.includes(r.kind));
  const recordPageSize = 10;
  const visibleRecords = recordItems.slice(
    (recordPage - 1) * recordPageSize,
    recordPage * recordPageSize,
  );
  const total = (kind: string) =>
    filtered
      .filter((r) => r.kind === kind)
      .reduce((sum, r) => sum + Number(r.amount), 0);
  const spending = total("expense") - total("refund");
  const repayments = total("repayment");
  const budget = total("budget");
  const salaryForMonth = (targetMonth: string) =>
    records
      .filter(
        (r) =>
          r.kind === "income" &&
          r.date.slice(0, 7) === targetMonth &&
          (r.category === "Salary" || /salary/i.test(r.label)),
      )
      .reduce((sum, r) => sum + Number(r.amount), 0);
  // Salary credited at month-end becomes the available income for the following month.
  const previousMonth = dayjs(`${month}-01`)
    .subtract(1, "month")
    .format("YYYY-MM");
  const allocatedIncome =
    total("income") - salaryForMonth(month) + salaryForMonth(previousMonth);
  useEffect(() => {
    setRecordPage(1);
  }, [page, month]);
  const chart = [...new Set(filtered.map((r) => r.category))]
    .map((category) => ({
      category,
      limit: filtered
        .filter((r) => r.category === category && r.kind === "budget")
        .reduce((s, r) => s + Number(r.amount), 0),
      spent: filtered
        .filter((r) => r.category === category && r.kind === "expense")
        .reduce((s, r) => s + Number(r.amount), 0),
    }))
    .filter((r) => r.limit || r.spent);
  const save = async () => {
    if (!edit) return;
    try {
      setSaveLoading(true);
      setError("");
      await request(
        "/records" + (edit.id ? "/" + edit.id : ""),
        edit.id ? "PUT" : "POST",
        edit,
      );
      setEdit(null);
      setError("");
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaveLoading(false);
    }
  };

  if (sessionLoading)
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 3 }}>
        <Stack spacing={2} alignItems="center" sx={{ width: "min(100%, 320px)" }}>
          <Typography fontWeight={800}>Loading your FinTrack workspace…</Typography>
          <LinearProgress sx={{ width: "100%" }} />
        </Stack>
      </Box>
    );

  if (!user)
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          px: 2,
          background: "linear-gradient(135deg,#e7f2ef,#fdfaf7)",
        }}
      >
        <Card sx={{ width: "100%", maxWidth: 430 }}>
          <CardContent sx={{ p: { xs: 3, sm: 5 } }}>
            <Stack spacing={2.5}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar sx={{ bgcolor: "primary.main", fontWeight: 800 }}>
                  F
                </Avatar>
                <Box>
                  <Typography variant="h5">FinTrack AI</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Your money, organized.
                  </Typography>
                </Box>
              </Stack>
              {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
              {authMessage && <Alert severity="success" onClose={() => setAuthMessage("")}>{authMessage}</Alert>}
              <TextField
                label="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <TextField
                label="Password (12+ characters)"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {resetToken ? (
                <Button
                  onClick={async () => {
                    try {
                      setResetLoading(true);
                      setError("");
                      await request("/password/reset", "POST", {
                        token: resetToken,
                        password,
                      });
                      location.href = "/";
                    } catch (e) {
                      setError(e instanceof Error ? e.message : String(e));
                    } finally {
                      setResetLoading(false);
                    }
                  }}
                  disabled={resetLoading || password.length < 12}
                  startIcon={resetLoading ? <CircularProgress size={18} color="inherit" /> : undefined}
                >
                  {resetLoading ? "Resetting…" : "Reset password"}
                </Button>
              ) : (
                <Button
                  variant="text"
                  onClick={async () => {
                    try {
                      setForgotLoading(true);
                      setError("");
                      await request("/password/forgot", "POST", { email });
                      setAuthMessage(
                        "If the account exists, a reset email will be sent when email is configured.",
                      );
                    } catch (e) {
                      setError(e instanceof Error ? e.message : String(e));
                    } finally {
                      setForgotLoading(false);
                    }
                  }}
                  disabled={forgotLoading || !email.trim()}
                  startIcon={forgotLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
                >
                  {forgotLoading ? "Sending…" : "Forgot password?"}
                </Button>
              )}
              <Button
                variant="contained"
                size="large"
                onClick={login}
                disabled={authLoading || !email.trim() || password.length < 12}
                startIcon={authLoading ? <CircularProgress size={19} color="inherit" /> : undefined}
              >
                {authLoading ? "Please wait…" : register ? "Create account" : "Sign in"}
              </Button>
              <Button onClick={() => setRegister(!register)}>
                {register ? "Already registered? Sign in" : "Create an account"}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    );

  const showDashboard = page === "Dashboard" || page === "Reports";
  return (
    <Box
      sx={{
        minHeight: "100vh",
        height: { md: "100vh" },
        display: { md: "flex" },
        overflow: { md: "hidden" },
        overscrollBehavior: "none",
      }}
    >
      {busyRequests > 0 && (
        <LinearProgress
          sx={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 2000, height: 3 }}
        />
      )}
      <Box
        component="aside"
        sx={{
          width: 248,
          height: "100vh",
          flexShrink: 0,
          p: { xs: 2, md: 2.25 },
          background: "linear-gradient(180deg,#123e39 0%,#0d302d 100%)",
          color: "white",
          borderRight: "1px solid rgba(255,255,255,.08)",
          display: { xs: "none", md: "block" },
          overflowY: "auto",
          overscrollBehaviorY: "contain",
          scrollbarGutter: "stable",
        }}
      >
        <Stack
          direction="row"
          spacing={1.25}
          alignItems="center"
          sx={{ mb: 2.5, px: 1, py: 1.25, borderRadius: 3, bgcolor: "rgba(255,255,255,.07)" }}
        >
          <Avatar
            sx={{ bgcolor: "secondary.main", color: "white", fontWeight: 800 }}
          >
            F
          </Avatar>
          <Box>
            <Typography variant="h6">FinTrack AI</Typography>
            <Typography variant="caption" sx={{ opacity: 0.7 }}>
              Personal finance
            </Typography>
          </Box>
        </Stack>
        <Navigation page={page} setPage={setPage} />
        <Divider sx={{ my: 2, borderColor: "rgba(255,255,255,.16)" }} />
        <Button
          fullWidth
          sx={{
            color: "rgba(255,255,255,.82)",
            justifyContent: "flex-start",
            borderRadius: 2.5,
            px: 1.25,
            "&:hover": { bgcolor: "rgba(233,138,98,.16)", color: "white" },
          }}
          onClick={async () => {
            try {
              await request("/logout", "POST");
              setUser("");
              setRecords([]);
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          Sign out
        </Button>
      </Box>
      <Box
        sx={{
          display: { xs: "flex", md: "none" },
          alignItems: "center",
          justifyContent: "space-between",
          px: 1.5,
          py: 1,
          bgcolor: "#143b37",
          color: "white",
          position: "sticky",
          top: 0,
          zIndex: 1100,
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <Avatar sx={{ width: 34, height: 34, bgcolor: "secondary.main", fontWeight: 800 }}>
            F
          </Avatar>
          <Typography fontWeight={800}>FinTrack AI</Typography>
        </Stack>
        <IconButton aria-label="Open navigation" onClick={() => setMobileMenuOpen(true)} sx={{ color: "white" }}>
          <Typography component="span" sx={{ fontSize: 26, lineHeight: 1 }}>☰</Typography>
        </IconButton>
      </Box>
      <Drawer
        anchor="left"
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        PaperProps={{ sx: { width: "min(84vw, 300px)", bgcolor: "#143b37", color: "white", p: 2 } }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Typography fontWeight={800}>Navigation</Typography>
          <IconButton aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} sx={{ color: "white" }}>
            <Typography component="span" sx={{ fontSize: 24, lineHeight: 1 }}>×</Typography>
          </IconButton>
        </Stack>
        <Navigation page={page} setPage={setPage} onNavigate={() => setMobileMenuOpen(false)} />
        <Divider sx={{ my: 2, borderColor: "rgba(255,255,255,.16)" }} />
        <Button
          fullWidth
          sx={{ color: "white", justifyContent: "flex-start" }}
          onClick={async () => {
            try {
              await request("/logout", "POST");
              setUser("");
              setRecords([]);
              setMobileMenuOpen(false);
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          Sign out
        </Button>
      </Drawer>
      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          height: { md: "100vh" },
          p: { xs: 2, md: 4 },
          maxWidth: 1600,
          mx: "auto",
          width: "100%",
          overflowY: { md: "auto" },
          overflowX: "hidden",
          overscrollBehaviorY: "contain",
          WebkitOverflowScrolling: "touch",
          scrollbarGutter: "stable",
        }}
      >
        <Stack
          direction={{ xs: "column", sm: "row" }}
          justifyContent="space-between"
          alignItems={{ xs: "stretch", sm: "center" }}
          spacing={2}
          sx={{ mb: 3 }}
        >
          <Box>
            <Typography variant="h4">{page}</Typography>
            <Typography color="text.secondary">
              A clear view of your financial picture.
            </Typography>
          </Box>
          <DatePicker
            views={["year", "month"]}
            openTo="month"
            label="Viewing month"
            value={dayjs(`${month}-01`)}
            onChange={(value) => {
              if (value?.isValid()) setMonth(value.format("YYYY-MM"));
            }}
            format="MMMM YYYY"
            slotProps={{
              textField: {
                size: "small",
                sx: {
                  width: { xs: "100%", sm: 220 },
                  "& .MuiOutlinedInput-root": {
                    borderRadius: 3,
                    bgcolor: "background.paper",
                    boxShadow: "0 6px 18px rgba(23,49,46,.08)",
                    "&:hover": { boxShadow: "0 8px 22px rgba(23,49,46,.14)" },
                    "&.Mui-focused": {
                      boxShadow: "0 0 0 3px rgba(23,107,96,.16)",
                    },
                  },
                  "& input": { fontWeight: 700, color: "primary.dark" },
                },
              },
            }}
          />
        </Stack>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError("")}>
            {error}
          </Alert>
        )}
        {[
          "Billing cycles",
          "Reminders",
          "Statement import",
          "AI assistant",
        ].includes(page) ? (
          <Advanced
            key={page}
            page={page}
            month={month}
            api={request}
            refresh={load}
          />
        ) : showDashboard ? (
          <Stack spacing={3}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
                gap: 2,
              }}
            >
              {[
                ["Available income", allocatedIncome],
                ["Borrowed funds", total("borrowing")],
                ["Direct spending", spending],
                ["Card repayments", repayments],
                [
                  "Net cash flow",
                  allocatedIncome +
                    total("borrowing") +
                    total("transfer_in") +
                    total("credit_review") -
                    spending -
                    repayments -
                    total("transfer_out"),
                ],
                ["Budget remaining", budget - spending],
              ].map(([label, value], index) => (
                <StatCard
                  key={String(label)}
                  label={String(label)}
                  value={Number(value)}
                  warm={index === 2 || index === 3}
                />
              ))}
            </Box>
            <Card>
              <CardContent>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  justifyContent="space-between"
                  spacing={1}
                  sx={{ mb: 2 }}
                >
                  <Box>
                    <Typography variant="h6">Budget vs spending</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Track where this month’s money is going.
                    </Typography>
                  </Box>
                  <Chip label={`${chart.length} categories`} size="small" />
                </Stack>
                {chart.length ? (
                  <>
                    <ResponsiveContainer width="100%" height={280}>
                      <BarChart data={chart}>
                        <XAxis dataKey="category" hide />
                        <YAxis />
                        <ChartTooltip
                          formatter={(value) => money(Number(value))}
                        />
                        <Bar
                          dataKey="limit"
                          fill="#a6c8c1"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          dataKey="spent"
                          fill="#176b60"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                    {chart.map((row) => (
                      <Box key={row.category} sx={{ mb: 2 }}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography variant="body2">
                            {row.category}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {money(row.spent)} / {money(row.limit)}
                          </Typography>
                        </Stack>
                        <LinearProgress
                          color={row.spent > row.limit ? "error" : "primary"}
                          variant="determinate"
                          value={
                            row.limit
                              ? Math.min(100, (row.spent / row.limit) * 100)
                              : 100
                          }
                          sx={{ mt: 0.75, height: 7, borderRadius: 5 }}
                        />
                      </Box>
                    ))}
                  </>
                ) : (
                  <Typography
                    color="text.secondary"
                    sx={{ py: 6, textAlign: "center" }}
                  >
                    Add a budget or expense to see your monthly overview.
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Stack>
        ) : (
          <Card>
            <CardContent>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                justifyContent="space-between"
                alignItems={{ xs: "stretch", sm: "center" }}
                spacing={2}
                sx={{ mb: 2 }}
              >
                <Box>
                  <Typography variant="h6">{page} records</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {recordItems.length} records in {month}
                  </Typography>
                </Box>
                <Button
                  variant="contained"
                  onClick={() =>
                    setEdit({ ...empty(pages[page][0]), date: month + "-01" })
                  }
                >
                  Add record
                </Button>
              </Stack>
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {[
                        "Date",
                        "Type",
                        "Description",
                        "Category",
                        "Amount",
                        "Method",
                        "Actions",
                      ].map((head) => (
                        <TableCell key={head} sx={{ fontWeight: 700 }}>
                          {head}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {visibleRecords.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7}>
                          <Alert severity="warning">
                            No records found for this section and month. Add a record or choose another month.
                          </Alert>
                        </TableCell>
                      </TableRow>
                    ) : visibleRecords.map((record) => (
                      <TableRow key={record.id} hover>
                        <TableCell>{record.date}</TableCell>
                        <TableCell>
                          <Chip
                            label={record.kind}
                            size="small"
                            variant="outlined"
                          />
                        </TableCell>
                        <TableCell>{record.label}</TableCell>
                        <TableCell>{record.category}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>
                          {money(Number(record.amount))}
                        </TableCell>
                        <TableCell>{record.method}</TableCell>
                        <TableCell>
                          <Stack direction="row">
                            <Button
                              size="small"
                              onClick={() => setEdit(record)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="small"
                              color="error"
                              disabled={deleteLoading === record.id}
                              startIcon={deleteLoading === record.id ? <CircularProgress size={15} color="inherit" /> : undefined}
                              onClick={async () => {
                                if (confirm("Delete this record?"))
                                  try {
                                    setDeleteLoading(record.id || null);
                                    await request(
                                      "/records/" + record.id,
                                      "DELETE",
                                    );
                                    await load();
                                  } catch (e) {
                                    setError(e instanceof Error ? e.message : String(e));
                                  } finally {
                                    setDeleteLoading(null);
                                  }
                              }}
                            >
                              Delete
                            </Button>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
              {recordItems.length > recordPageSize && (
                <Pagination
                  page={recordPage}
                  count={Math.ceil(recordItems.length / recordPageSize)}
                  onChange={(_, value) => setRecordPage(value)}
                  sx={{ mt: 2, display: "flex", justifyContent: "center" }}
                />
              )}
            </CardContent>
          </Card>
        )}
      </Box>
      <Dialog
        open={!!edit}
        onClose={() => setEdit(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>{edit?.id ? "Edit record" : "Add record"}</DialogTitle>
        {edit && (
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField
                select
                label="Type"
                value={edit.kind}
                onChange={(e) => setEdit({ ...edit, kind: e.target.value })}
              >
                {kinds.map((kind) => (
                  <MenuItem key={kind} value={kind}>
                    {kind}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Description"
                value={edit.label}
                onChange={(e) => setEdit({ ...edit, label: e.target.value })}
              />
              <FormControl fullWidth size="small">
                <InputLabel>Category</InputLabel>
                <Select
                  label="Category"
                  value={edit.category}
                  onChange={(e: SelectChangeEvent) =>
                    setEdit({ ...edit, category: e.target.value })
                  }
                >
                  {categories.map((category) => (
                    <MenuItem key={category} value={category}>
                      {category}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                label="Amount (INR)"
                type="number"
                value={edit.amount}
                onChange={(e) => setEdit({ ...edit, amount: e.target.value })}
              />
              <TextField
                label="Date"
                type="date"
                value={edit.date}
                onChange={(e) => setEdit({ ...edit, date: e.target.value })}
              />
              <TextField
                select
                label="Payment method"
                value={edit.method}
                onChange={(e) => setEdit({ ...edit, method: e.target.value })}
              >
                {methods.map((method) => (
                  <MenuItem key={method} value={method}>
                    {method}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </DialogContent>
        )}
        <DialogActions>
          <Button onClick={() => setEdit(null)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={save}
            disabled={saveLoading}
            startIcon={saveLoading ? <CircularProgress size={18} color="inherit" /> : undefined}
          >
            {saveLoading ? "Saving…" : "Save record"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

createRoot(document.getElementById("root")!).render(
  <LocalizationProvider dateAdapter={AdapterDayjs}>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </LocalizationProvider>,
);
