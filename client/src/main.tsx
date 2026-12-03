import { Advanced } from "./Advanced";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import InfoIcon from "@mui/icons-material/Info";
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
  Cell,
  CartesianGrid,
  Legend,
  Pie,
  PieChart,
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
        "*": {
          scrollbarWidth: "thin",
          scrollbarColor: "#a9c4bc transparent",
        },
        "*::-webkit-scrollbar": {
          width: "6px",
          height: "6px",
        },
        "*::-webkit-scrollbar-track": {
          background: "transparent",
        },
        "*::-webkit-scrollbar-thumb": {
          backgroundColor: "#a9c4bc",
          borderRadius: "999px",
          border: "1px solid transparent",
          backgroundClip: "padding-box",
        },
        "*::-webkit-scrollbar-thumb:hover": {
          backgroundColor: "#7fa99d",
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

const tourSteps = [
  {
    title: "Welcome to FinTrack",
    description: "This short tour explains what each area does so you always know where to record and review your finances.",
  },
  {
    title: "Overview",
    description: "Dashboard gives you a quick monthly summary. Reports shows spending patterns, category comparisons, and budget progress in more detail.",
  },
  {
    title: "Money",
    description: "Transactions is for everyday income, expenses, transfers, and repayments. Budgets is for monthly category limits. Income & debt is optional and can stay empty if you only track salary.",
  },
  {
    title: "Planning",
    description: "Use Billing cycles for credit-card periods, Reminders for upcoming payments, Savings goals for targets, and Insurance for policy details.",
  },
  {
    title: "Accounts",
    description: "Keep your Credit cards, EMIs, and Bank accounts organized here. These sections help you track account-specific details separately from daily transactions.",
  },
  {
    title: "Tools",
    description: "Statement import lets you review and add transactions from a file. The assistant can summarize your recent spending and provide general guidance.",
  },
  {
    title: "Avoid duplicate transactions",
    description: "You can import the same statement again later. FinTrack checks matching transactions and adds only new ones, while showing how many duplicates were skipped.",
  },
];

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
                border: isOpen ? "1px solid rgba(255,255,255,.16)" : "1px solid transparent",
                bgcolor: isOpen ? "rgba(255,255,255,.09)" : "transparent",
                boxShadow: isOpen ? "0 8px 20px rgba(0,0,0,.12)" : "none",
                transition: "background .2s ease, border .2s ease, box-shadow .2s ease",
                "&:hover": {
                  bgcolor: "rgba(255,255,255,.13)",
                  borderColor: "rgba(255,255,255,.18)",
                },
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
                      minHeight: 42,
                      borderRadius: 2.5,
                      color: "rgba(255,255,255,.82)",
                      mb: 0.5,
                      pl: 2.25,
                      pr: 1.5,
                      position: "relative",
                      border: "1px solid transparent",
                      transition: "background .2s ease, color .2s ease, border .2s ease",
                      "&:hover": {
                        bgcolor: "rgba(255,255,255,.07)",
                        color: "#fff",
                      },
                      "&.Mui-selected": {
                        bgcolor: "#2f8c80",
                        background: "#2f8c80",
                        color: "#fff",
                        borderColor: "#2f8c80",
                      },
                      "&.Mui-selected:hover": {
                        bgcolor: "#2f8c80",
                        background: "#2f8c80",
                      },
                    }}
                  >
                    <ListItemText
                      primary={item}
                      primaryTypographyProps={{ fontSize: 13, fontWeight: page === item ? 850 : 700, letterSpacing: page === item ? ".01em" : 0 }}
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

type ChartRow = { category: string; limit: number; spent: number };

function ReportsView({
  month,
  chart,
  allocatedIncome,
  spending,
  repayments,
  budget,
}: {
  month: string;
  chart: ChartRow[];
  allocatedIncome: number;
  spending: number;
  repayments: number;
  budget: number;
}) {
  const colors = ["#176b60", "#3e9dc4", "#e98a62", "#7c6bd6", "#d9a441", "#5c8d89"];
  const ranked = [...chart].sort((a, b) => b.spent - a.spent);
  const spentCategories = ranked.filter((row) => row.spent > 0);
  const totalSpent = spentCategories.reduce((sum, row) => sum + row.spent, 0);
  const remaining = budget - spending;

  return (
    <Stack spacing={3}>
      <Card
        sx={{
          overflow: "hidden",
          color: "white",
          background: "linear-gradient(120deg,#123e39 0%,#176b60 58%,#3e9dc4 100%)",
          position: "relative",
        }}
      >
        <CardContent sx={{ p: { xs: 3, md: 4 } }}>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
            <Box>
              <Chip label="MONTHLY INTELLIGENCE" size="small" sx={{ mb: 1.5, color: "white", bgcolor: "rgba(255,255,255,.16)" }} />
              <Typography variant="h4" sx={{ color: "white", mb: 0.75 }}>Your money, decoded.</Typography>
              <Typography sx={{ color: "rgba(255,255,255,.78)" }}>
                A focused report for {dayjs(`${month}-01`).format("MMMM YYYY")} with the patterns behind your cash flow.
              </Typography>
            </Box>
            <Box sx={{ minWidth: { sm: 190 }, alignSelf: { sm: "center" }, textAlign: { sm: "right" } }}>
              <Typography variant="body2" sx={{ color: "rgba(255,255,255,.7)" }}>Available income</Typography>
              <Typography variant="h4" sx={{ color: "white" }}>{money(allocatedIncome)}</Typography>
              <Typography variant="body2" sx={{ color: "rgba(255,255,255,.72)" }}>{spentCategories.length} active spending categories</Typography>
            </Box>
          </Stack>
        </CardContent>
      </Card>

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 2 }}>
        {[
          ["Total spending", spending, "#fff2ed"],
          ["Card repayments", repayments, "#eef5ff"],
          ["Budget remaining", remaining, remaining < 0 ? "#fff0f0" : "#edf8f2"],
        ].map(([label, value, background]) => (
          <Card key={String(label)} sx={{ background, border: "none", boxShadow: "0 14px 30px rgba(23,49,46,.08)" }}>
            <CardContent>
              <Typography variant="body2" color="text.secondary">{String(label)}</Typography>
              <Typography variant="h5" sx={{ mt: 1, fontWeight: 850 }}>{money(Number(value))}</Typography>
            </CardContent>
          </Card>
        ))}
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "0.9fr 1.4fr" }, gap: 2 }}>
        <Card>
          <CardContent>
            <Typography variant="h6">Where your money went</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Spending mix by category
            </Typography>
            {spentCategories.length ? (
              <ResponsiveContainer width="100%" height={330}>
                <PieChart>
                  <Pie data={spentCategories} dataKey="spent" nameKey="category" innerRadius={74} outerRadius={112} paddingAngle={3}>
                    {spentCategories.map((row, index) => <Cell key={row.category} fill={colors[index % colors.length]} />)}
                  </Pie>
                  <ChartTooltip formatter={(value) => money(Number(value))} />
                  <Legend verticalAlign="bottom" height={48} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <Alert severity="warning" sx={{ mt: 2 }}>Add expenses to generate a spending mix.</Alert>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Typography variant="h6">Category performance</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              The largest categories compared with their planned limits
            </Typography>
            {ranked.length ? (
              <ResponsiveContainer width="100%" height={330}>
                <BarChart data={ranked.slice(0, 8)} layout="vertical" margin={{ left: 12, right: 18 }}>
                  <XAxis type="number" tickFormatter={(value) => `₹${Number(value) / 1000}k`} />
                  <YAxis type="category" dataKey="category" width={112} tick={{ fontSize: 11 }} />
                  <ChartTooltip formatter={(value) => money(Number(value))} />
                  <Legend />
                  <Bar dataKey="limit" name="Budget" fill="#b9d8d1" radius={[0, 6, 6, 0]} />
                  <Bar dataKey="spent" name="Spent" fill="#176b60" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Alert severity="warning" sx={{ mt: 2 }}>Add budgets or expenses to generate category performance.</Alert>
            )}
          </CardContent>
        </Card>
      </Box>

      <Card>
        <CardContent>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1} sx={{ mb: 2 }}>
            <Box>
              <Typography variant="h6">Report highlights</Typography>
              <Typography variant="body2" color="text.secondary">Quick takeaways from this month’s recorded activity.</Typography>
            </Box>
            <Chip label={totalSpent ? `${money(totalSpent)} tracked` : "No spending yet"} color={totalSpent ? "primary" : "warning"} />
          </Stack>
          <Box sx={{ display: "grid", gap: 1.25 }}>
            {ranked.slice(0, 5).map((row, index) => {
              const hasBudget = row.limit > 0;
              const over = row.limit > 0 && row.spent > row.limit;
              return (
                <Stack key={row.category} direction="row" alignItems="center" spacing={1.5} sx={{ p: 1.25, borderRadius: 2.5, bgcolor: over ? "#fff5f3" : "#f6faf9" }}>
                  <Box sx={{ width: 30, height: 30, display: "grid", placeItems: "center", borderRadius: "50%", bgcolor: over ? "#f3b4a5" : "#cce8df", color: "primary.dark", fontWeight: 800 }}>{index + 1}</Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Typography fontWeight={750} noWrap>{row.category}</Typography>
                      {!hasBudget && <Chip label="Unbudgeted" size="small" color="info" variant="outlined" />}
                    </Stack>
                    <LinearProgress variant="determinate" value={hasBudget ? Math.min(100, row.spent / row.limit * 100) : 0} color={over ? "error" : hasBudget ? "primary" : "info"} sx={{ mt: 0.6, height: 6, borderRadius: 5 }} />
                  </Box>
                  <Box sx={{ textAlign: "right" }}>
                    <Typography fontWeight={800}>{money(row.spent)}</Typography>
                    <Typography variant="caption" color="text.secondary">{hasBudget ? `of ${money(row.limit)}` : "No budget set"}</Typography>
                  </Box>
                </Stack>
              );
            })}
            {!ranked.length && <Typography color="text.secondary">No report data is available for this month.</Typography>}
          </Box>
        </CardContent>
      </Card>
    </Stack>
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
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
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
  useEffect(() => {
    if (user && localStorage.getItem("fintrack-tour-complete") !== "true") {
      setTourStep(0);
      setTourOpen(true);
    }
  }, [user]);
  const closeTour = (completed = false) => {
    if (completed) localStorage.setItem("fintrack-tour-complete", "true");
    setTourOpen(false);
  };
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
        height: "100vh",
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        overflow: "hidden",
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
          display: { xs: "none", md: "flex" },
          flexDirection: "column",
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
        <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.25 }}>
          <Navigation page={page} setPage={setPage} />
        </Box>
        <Divider sx={{ my: 2, borderColor: "rgba(255,255,255,.16)" }} />
        <Stack direction="row" alignItems="center" spacing={1.25} sx={{ px: 0.75 }}>
          <Avatar
            sx={{ width: 36, height: 36, bgcolor: "#2f6b57", color: "#fff", fontSize: 13, fontWeight: 800 }}
          >
            {(user || "U").slice(0, 1).toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography noWrap sx={{ fontSize: 12, fontWeight: 800, color: "#fff" }}>
              {user || "Account"}
            </Typography>
            <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,.58)" }}>
              Personal account
            </Typography>
          </Box>
          <IconButton
            aria-label="Sign out"
            title="Sign out"
            size="small"
            sx={{ color: "rgba(255,255,255,.72)", borderRadius: 2, "&:hover": { color: "#fff", bgcolor: "rgba(255,255,255,.1)" } }}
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
            <Box component="span" sx={{ fontSize: 21, lineHeight: 1, transform: "rotate(180deg)" }}>↪</Box>
          </IconButton>
        </Stack>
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
          flexShrink: 0,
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
        PaperProps={{ sx: { width: "min(84vw, 300px)", bgcolor: "#143b37", color: "white", p: 2, display: "flex", flexDirection: "column" } }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Typography fontWeight={800}>Navigation</Typography>
          <IconButton aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} sx={{ color: "white" }}>
            <Typography component="span" sx={{ fontSize: 24, lineHeight: 1 }}>×</Typography>
          </IconButton>
        </Stack>
        <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
          <Navigation page={page} setPage={setPage} onNavigate={() => setMobileMenuOpen(false)} />
        </Box>
        <Divider sx={{ my: 2, borderColor: "rgba(255,255,255,.16)" }} />
        <Stack direction="row" alignItems="center" spacing={1.25} sx={{ px: 0.5 }}>
          <Avatar sx={{ width: 36, height: 36, bgcolor: "#2f6b57", color: "#fff", fontSize: 13, fontWeight: 800 }}>
            {(user || "U").slice(0, 1).toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography noWrap sx={{ fontSize: 12, fontWeight: 800, color: "#fff" }}>{user || "Account"}</Typography>
            <Typography sx={{ fontSize: 11, color: "rgba(255,255,255,.58)" }}>Personal account</Typography>
          </Box>
          <IconButton
            aria-label="Sign out"
            title="Sign out"
            size="small"
            sx={{ color: "rgba(255,255,255,.72)", "&:hover": { color: "#fff", bgcolor: "rgba(255,255,255,.1)" } }}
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
            <Box component="span" sx={{ fontSize: 21, lineHeight: 1, transform: "rotate(180deg)" }}>↪</Box>
          </IconButton>
        </Stack>
      </Drawer>
      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          height: "100%",
          p: { xs: 2, md: 4 },
          maxWidth: 1600,
          mx: "auto",
          width: "100%",
          overflowY: "auto",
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
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            justifyContent={{ xs: "space-between", sm: "flex-end" }}
            sx={{ width: { xs: "100%", sm: "auto" } }}
          >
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
                    width: { xs: "calc(100vw - 112px)", sm: 220 },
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
            <IconButton
              aria-label="Open app tour"
              title="App tour"
              onClick={() => {
                setTourStep(0);
                setTourOpen(true);
              }}
              sx={{
                flexShrink: 0,
                width: 40,
                height: 40,
                color: "primary.main",
                bgcolor: "background.paper",
                border: "1px solid #d8e8e3",
                boxShadow: "0 6px 18px rgba(23,49,46,.08)",
                "&:hover": { bgcolor: "#edf7f3", borderColor: "primary.main" },
              }}
            >
              <InfoIcon sx={{ fontSize: 21 }} />
            </IconButton>
          </Stack>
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
        ) : page === "Dashboard" ? (
          <Stack spacing={3}>
            <Card
              sx={{
                overflow: "hidden",
                color: "white",
                background: "linear-gradient(120deg,#fff7f2 0%,#f1fbf7 46%,#e8f4fb 100%)",
                border: "1px solid rgba(23,107,96,.12)",
                position: "relative",
              }}
            >
              <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={2}>
                  <Box>
                    <Chip label="LIVE MONEY PULSE" size="small" color="secondary" sx={{ mb: 1.25, fontWeight: 800 }} />
                    <Typography variant="h4" color="primary.dark">A calmer view of your money.</Typography>
                    <Typography color="text.secondary" sx={{ mt: 0.75 }}>
                      Your {dayjs(`${month}-01`).format("MMMM")} snapshot, built from {filtered.length} recorded transactions.
                    </Typography>
                  </Box>
                  <Box sx={{ textAlign: { sm: "right" } }}>
                    <Typography variant="body2" color="text.secondary">Net cash flow</Typography>
                    <Typography variant="h4" color="primary.dark">
                      {money(allocatedIncome + total("borrowing") + total("transfer_in") + total("credit_review") - spending - repayments - total("transfer_out"))}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">Change the month above to explore</Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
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
            <Card sx={{ overflow: "hidden" }}>
              <CardContent sx={{ p: { xs: 2, md: 3 } }}>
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
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={chart}>
                        <defs>
                          <linearGradient id="budgetGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#80c8ba" />
                            <stop offset="100%" stopColor="#b9e5dc" />
                          </linearGradient>
                          <linearGradient id="spentGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#176b60" />
                            <stop offset="100%" stopColor="#54b6a1" />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="category" hide />
                        <YAxis axisLine={false} tickLine={false} />
                        <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e4efec" />
                        <ChartTooltip
                          formatter={(value) => money(Number(value))}
                        />
                        <Bar
                          dataKey="limit"
                          fill="url(#budgetGradient)"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          dataKey="spent"
                          fill="url(#spentGradient)"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                    {chart.map((row) => (
                      <Box key={row.category} sx={{ mb: 2 }}>
                        {(() => {
                          const hasBudget = row.limit > 0;
                          const over = hasBudget && row.spent > row.limit;
                          return <>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Typography variant="body2">{row.category}</Typography>
                            {!hasBudget && <Chip label="Unbudgeted" size="small" color="info" variant="outlined" />}
                          </Stack>
                          <Typography variant="body2" color="text.secondary">
                            {money(row.spent)} {hasBudget ? `/ ${money(row.limit)}` : "· no budget"}
                          </Typography>
                        </Stack>
                        <LinearProgress
                          color={over ? "error" : hasBudget ? "primary" : "info"}
                          variant="determinate"
                          value={hasBudget ? Math.min(100, (row.spent / row.limit) * 100) : 0}
                          sx={{ mt: 0.75, height: 7, borderRadius: 5 }}
                        />
                          </>;
                        })()}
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
        ) : showDashboard ? (
          <ReportsView
            month={month}
            chart={chart}
            allocatedIncome={allocatedIncome}
            spending={spending}
            repayments={repayments}
            budget={budget}
          />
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
      <Dialog
        open={tourOpen}
        onClose={() => closeTour()}
        fullWidth
        maxWidth="sm"
        aria-labelledby="app-tour-title"
      >
        <DialogTitle id="app-tour-title" sx={{ pb: 1 }}>
          {tourSteps[tourStep].title}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Typography color="text.secondary">
              {tourSteps[tourStep].description}
            </Typography>
            <Stack direction="row" spacing={0.75} aria-label={`Tour step ${tourStep + 1} of ${tourSteps.length}`}>
              {tourSteps.map((step, index) => (
                <Box
                  key={step.title}
                  sx={{
                    height: 5,
                    flex: 1,
                    borderRadius: 99,
                    bgcolor: index === tourStep ? "primary.main" : "#dce9e5",
                  }}
                />
              ))}
            </Stack>
            <Typography variant="caption" color="text.secondary">
              Step {tourStep + 1} of {tourSteps.length}
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => closeTour()}>Skip tour</Button>
          {tourStep > 0 && (
            <Button onClick={() => setTourStep((step) => step - 1)}>Back</Button>
          )}
          <Button
            variant="contained"
            onClick={() => {
              if (tourStep === tourSteps.length - 1) closeTour(true);
              else setTourStep((step) => step + 1);
            }}
          >
            {tourStep === tourSteps.length - 1 ? "Finish" : "Next"}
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
