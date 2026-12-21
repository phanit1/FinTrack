import { Advanced } from "./Advanced";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import InfoIcon from "@mui/icons-material/Info";
import AddIcon from "@mui/icons-material/Add";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import SearchIcon from "@mui/icons-material/Search";
import DownloadIcon from "@mui/icons-material/Download";
import DashboardIcon from "@mui/icons-material/Dashboard";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import AssessmentIcon from "@mui/icons-material/Assessment";
import MenuIcon from "@mui/icons-material/Menu";
import RepeatIcon from "@mui/icons-material/Repeat";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import {
  Alert,
  Autocomplete,
  Avatar,
  BottomNavigation,
  BottomNavigationAction,
  Checkbox,
  Fab,
  FormControlLabel,
  InputAdornment,
  Skeleton,
  Snackbar,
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
  IconButton,
  LinearProgress,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Pagination,
  Paper,
  Select,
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
  Area,
  AreaChart,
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
  recurring?: boolean;
  saved_amount?: string;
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
  recurring: false,
  saved_amount: "0",
});
const kindLabel = (kind: string) =>
  kind.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const formatDate = (value: string) =>
  dayjs(value).isValid() ? dayjs(value).format("DD MMM YYYY") : value;
const csvCell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);

// Salary-cycle rule: salary credited in the last ~10 days of the previous
// month funds the selected month (e.g. credited 30 Nov, spent in December).
// Falls back to a salary credited in the first 5 days of the selected month.
type SalaryInfo = { amount: number; date: string; source: "previous-month" | "selected-month-early" };
const detectSalary = (records: Entry[], month: string): SalaryInfo | null => {
  const previousMonth = dayjs(`${month}-01`).subtract(1, "month");
  const windowStart = previousMonth.endOf("month").subtract(9, "day").format("YYYY-MM-DD");
  const candidates = records.filter(
    (r) =>
      r.kind === "income" &&
      Number(r.amount) > 0 &&
      (r.category.trim().toLowerCase() === "salary" || /salary/i.test(r.label)),
  );
  const pickLatest = (rows: Entry[]) => {
    if (!rows.length) return null;
    const latestDate = rows.map((r) => r.date).sort().at(-1) as string;
    return {
      amount: rows.filter((r) => r.date === latestDate).reduce((sum, r) => sum + Number(r.amount), 0),
      date: latestDate,
    };
  };
  const prev = pickLatest(
    candidates.filter((r) => r.date.slice(0, 7) === previousMonth.format("YYYY-MM") && r.date >= windowStart),
  );
  if (prev) return { ...prev, source: "previous-month" };
  const early = pickLatest(
    candidates.filter((r) => r.date.slice(0, 7) === month && Number(r.date.slice(8, 10)) <= 5),
  );
  if (early) return { ...early, source: "selected-month-early" };
  return null;
};
type AiBudgetRow = { category: string; amount: string; reason: string };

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

const makeTheme = (mode: "light" | "dark") =>
  createTheme({
  palette: {
    mode,
    primary: { main: "#176b60", dark: "#0d4b43", contrastText: "#fff" },
    secondary: { main: "#e98a62" },
    success: { main: "#2f9d72" },
    info: { main: "#3e9dc4" },
    background:
      mode === "dark"
        ? { default: "#0e1a18", paper: "#162622" }
        : { default: "#f5f8f7", paper: "#fff" },
    text:
      mode === "dark"
        ? { primary: "#e8f2ef", secondary: "#a7bfb8" }
        : { primary: "#17312e", secondary: "#60736f" },
    divider: mode === "dark" ? "rgba(255,255,255,.12)" : "rgba(23,49,46,.12)",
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
          border: mode === "dark" ? "1px solid rgba(255,255,255,.1)" : "1px solid #e2ece9",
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
            mode === "dark"
              ? "radial-gradient(circle at 90% 0%, rgba(62,157,196,.14), transparent 28rem), linear-gradient(135deg,#0e1a18 0%,#122420 100%)"
              : "radial-gradient(circle at 90% 0%, rgba(62,157,196,.10), transparent 28rem), linear-gradient(135deg,#f5f8f7 0%,#eef7f3 100%)",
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
  hint,
}: {
  label: string;
  value: number;
  warm?: boolean;
  hint?: string;
}) {
  return (
    <Card
      sx={{
        height: "100%",
        background: warm
          ? (theme) =>
              theme.palette.mode === "dark"
                ? "linear-gradient(135deg,rgba(233,138,98,.18),rgba(255,255,255,.02))"
                : "linear-gradient(135deg,#fff7f2,#fff)"
          : undefined,
      }}
    >
      <CardContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {label}
        </Typography>
        <Typography
          variant="h5"
          color={value < 0 ? "error.main" : warm ? "secondary.main" : "text.primary"}
        >
          {money(value)}
        </Typography>
        {hint && (
          <Typography variant="caption" color="text.secondary">
            {hint}
          </Typography>
        )}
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
          ["Total spending", spending, "rgba(233,138,98,.14)"],
          ["Card repayments", repayments, "rgba(62,157,196,.14)"],
          ["Budget remaining", remaining, remaining < 0 ? "rgba(211,47,47,.14)" : "rgba(47,157,114,.14)"],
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
                <Stack key={row.category} direction="row" alignItems="center" spacing={1.5} sx={{ p: 1.25, borderRadius: 2.5, bgcolor: over ? "rgba(211,47,47,.1)" : "action.hover" }}>
                  <Box sx={{ width: 30, height: 30, display: "grid", placeItems: "center", borderRadius: "50%", bgcolor: over ? "rgba(211,47,47,.25)" : "rgba(47,157,114,.25)", color: "primary.dark", fontWeight: 800 }}>{index + 1}</Box>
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

function App({
  mode,
  toggleMode,
}: {
  mode: "light" | "dark";
  toggleMode: () => void;
}) {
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
  const [snackbar, setSnackbar] = useState("");
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterKind, setFilterKind] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [edit, setEdit] = useState<Entry | null>(null);
  const [aiBudgetOpen, setAiBudgetOpen] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiApplying, setAiApplying] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiRows, setAiRows] = useState<AiBudgetRow[] | null>(null);
  const [aiSavings, setAiSavings] = useState("0");
  const [aiNotes, setAiNotes] = useState<string[]>([]);
  const [aiScaled, setAiScaled] = useState(false);
  const [aiReplaceConfirm, setAiReplaceConfirm] = useState(false);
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
      setRecordsLoading(true);
      setRecords(await request("/records"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRecordsLoading(false);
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
  const pageRecords = (page === "Savings goals" ? records : filtered).filter((r) =>
    pages[page]?.includes(r.kind),
  );
  const recordItems = pageRecords.filter((r) => {
    const q = search.trim().toLowerCase();
    return (
      (!q ||
        r.label.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q)) &&
      (filterCategory === "All" || r.category === filterCategory) &&
      (filterKind === "All" || r.kind === filterKind) &&
      (!dateFrom || r.date >= dateFrom) &&
      (!dateTo || r.date <= dateTo)
    );
  });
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
  const salaryInfo = detectSalary(records, month);
  const existingBudgets = filtered.filter((r) => r.kind === "budget");
  const monthName = dayjs(`${month}-01`).format("MMMM YYYY");
  const previousMonthName = dayjs(`${previousMonth}-01`).format("MMMM YYYY");
  const nextMonth = dayjs(`${month}-01`).add(1, "month").format("YYYY-MM");
  const nextMonthName = dayjs(`${nextMonth}-01`).format("MMMM YYYY");
  const openAiBudget = (targetMonth?: string) => {
    if (targetMonth) setMonth(targetMonth);
    setAiConsent(false);
    setAiError("");
    setAiRows(null);
    setAiNotes([]);
    setAiScaled(false);
    setAiReplaceConfirm(false);
    setAiBudgetOpen(true);
  };
  const generateAiBudget = async () => {
    try {
      setAiLoading(true);
      setAiError("");
      const plan = await request("/budget/ai-plan", "POST", { month, consent: true });
      setAiRows(
        (plan.items || []).map((item: { category: string; amount: number; reason?: string }) => ({
          category: item.category,
          amount: String(item.amount),
          reason: item.reason || "",
        })),
      );
      setAiSavings(String(plan.savings || 0));
      setAiNotes(plan.notes || []);
      setAiScaled(!!plan.scaled);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setAiLoading(false);
    }
  };
  const aiTotal = (aiRows || []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const aiSavingsAmount = Number(aiSavings) || 0;
  const aiPlanValid =
    !!aiRows &&
    aiRows.length > 0 &&
    aiRows.every((row) => Number(row.amount) > 0) &&
    aiSavingsAmount >= 0 &&
    !!salaryInfo &&
    aiTotal + aiSavingsAmount <= salaryInfo.amount;
  const applyAiBudget = async () => {
    if (!aiRows || !aiPlanValid) return;
    try {
      setAiApplying(true);
      setAiError("");
      // Replace only this month's budgets; other months are never touched.
      for (const record of existingBudgets) {
        if (record.id) await request("/records/" + record.id, "DELETE");
      }
      const rowsToSave = [...aiRows];
      if (aiSavingsAmount > 0 && !rowsToSave.some((row) => row.category.toLowerCase() === "savings"))
        rowsToSave.push({ category: "Savings", amount: String(aiSavingsAmount), reason: "" });
      for (const row of rowsToSave) {
        await request("/records", "POST", {
          kind: "budget",
          label: `AI budget — ${row.category}`,
          category: row.category,
          amount: String(Math.round(Number(row.amount))),
          date: month + "-01",
          method: "Not applicable",
          recurring: false,
          saved_amount: "0",
        });
      }
      setAiBudgetOpen(false);
      setSnackbar(`AI budget applied for ${monthName}`);
      await load();
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
      await load();
    } finally {
      setAiApplying(false);
    }
  };
  useEffect(() => {
    setRecordPage(1);
    setSearch("");
    setFilterCategory("All");
    setFilterKind("All");
    setDateFrom("");
    setDateTo("");
  }, [page, month]);
  useEffect(() => {
    setRecordPage(1);
  }, [search, filterCategory, filterKind, dateFrom, dateTo]);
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
  const allCategories = [
    ...new Set([...categories, ...records.map((r) => r.category)]),
  ].sort();
  const trend = Array.from({ length: 6 }, (_, i) => {
    const m = dayjs(`${month}-01`).subtract(5 - i, "month");
    const key = m.format("YYYY-MM");
    const rows = records.filter((r) => r.date.slice(0, 7) === key);
    const sumKind = (kind: string) =>
      rows.filter((r) => r.kind === kind).reduce((sum, r) => sum + Number(r.amount), 0);
    return {
      month: m.format("MMM"),
      Income: sumKind("income"),
      Spending: Math.max(0, sumKind("expense") - sumKind("refund")),
    };
  });
  const goals = records.filter((r) => r.kind === "goal");
  const recurring = records
    .filter((r) => r.recurring)
    .map((r) => {
      let next = dayjs(r.date);
      while (next.isBefore(dayjs(), "day")) next = next.add(1, "month");
      return { ...r, nextDate: next.format("YYYY-MM-DD") };
    })
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate))
    .slice(0, 6);
  const budgetAlerts = chart
    .filter((row) => row.limit > 0 && row.spent / row.limit >= 0.8)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit);
  const exportCsv = () => {
    const rows = [
      ["Date", "Type", "Description", "Category", "Amount (INR)", "Method", "Recurring"],
      ...recordItems.map((r) => [
        r.date,
        kindLabel(r.kind),
        r.label,
        r.category,
        r.amount,
        r.method,
        r.recurring ? "Yes" : "No",
      ]),
    ];
    const blob = new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fintrack-${page.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setSnackbar(`Exported ${recordItems.length} records as CSV`);
  };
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
      setSnackbar(edit.id ? "Record updated" : "Record added");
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
          background: mode === "dark" ? "linear-gradient(135deg,#0e1a18,#162622)" : "linear-gradient(135deg,#e7f2ef,#fdfaf7)",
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
        <Stack direction="row" alignItems="center">
          <IconButton aria-label="Toggle dark mode" onClick={toggleMode} sx={{ color: "white" }}>
            {mode === "dark" ? <LightModeIcon /> : <DarkModeIcon />}
          </IconButton>
        <IconButton aria-label="Open navigation" onClick={() => setMobileMenuOpen(true)} sx={{ color: "white" }}>
          <Typography component="span" sx={{ fontSize: 26, lineHeight: 1 }}>☰</Typography>
        </IconButton>
        </Stack>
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
          p: { xs: 2, md: 4 }, pb: { xs: 11, md: 4 },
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
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setEdit({ ...empty("expense"), date: today() })}
              sx={{ display: { xs: "none", sm: "inline-flex" }, flexShrink: 0 }}
            >
              Quick add
            </Button>
            <IconButton
              aria-label="Toggle dark mode"
              title={mode === "dark" ? "Light mode" : "Dark mode"}
              onClick={toggleMode}
              sx={{
                display: { xs: "none", md: "inline-flex" },
                flexShrink: 0,
                width: 40,
                height: 40,
                color: "primary.main",
                bgcolor: "background.paper",
                border: "1px solid",
                borderColor: "divider",
              }}
            >
              {mode === "dark" ? <LightModeIcon sx={{ fontSize: 21 }} /> : <DarkModeIcon sx={{ fontSize: 21 }} />}
            </IconButton>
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
                background:
                  mode === "dark"
                    ? "linear-gradient(120deg,rgba(233,138,98,.16) 0%,rgba(23,107,96,.28) 46%,rgba(62,157,196,.2) 100%)"
                    : "linear-gradient(120deg,#fff7f2 0%,#f1fbf7 46%,#e8f4fb 100%)",
                border: "1px solid rgba(23,107,96,.12)",
                position: "relative",
              }}
            >
              <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={2}>
                  <Box>
                    <Chip label="LIVE MONEY PULSE" size="small" color="secondary" sx={{ mb: 1.25, fontWeight: 800 }} />
                    <Typography variant="h4" color={mode === "dark" ? "text.primary" : "primary.dark"}>A calmer view of your money.</Typography>
                    <Typography color="text.secondary" sx={{ mt: 0.75 }}>
                      Your {dayjs(`${month}-01`).format("MMMM")} snapshot, built from {filtered.length} recorded transactions.
                    </Typography>
                  </Box>
                  <Box sx={{ textAlign: { sm: "right" } }}>
                    <Typography variant="body2" color="text.secondary">Net cash flow</Typography>
                    <Typography variant="h4" color={mode === "dark" ? "text.primary" : "primary.dark"}>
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
                  hint={
                    label === "Direct spending" && budget > 0
                      ? `${Math.round((spending / budget) * 100)}% of ${money(budget)} budget used`
                      : label === "Budget remaining" && budget > 0
                        ? spending > budget
                          ? "Over budget this month"
                          : "Left to spend this month"
                        : undefined
                  }
                />
              ))}
            </Box>
            {budgetAlerts.length > 0 && (
              <Alert severity={budgetAlerts.some((row) => row.spent > row.limit) ? "error" : "warning"}>
                <strong>Budget watch:</strong>{" "}
                {budgetAlerts
                  .map(
                    (row) =>
                      `${row.category} is at ${Math.round((row.spent / row.limit) * 100)}% (${money(row.spent)} of ${money(row.limit)})`,
                  )
                  .join(" · ")}
              </Alert>
            )}
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1.5fr 1fr" }, gap: 2 }}>
              <Card>
                <CardContent>
                  <Typography variant="h6">Income vs spending</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    Last 6 months, up to {dayjs(`${month}-01`).format("MMMM YYYY")}
                  </Typography>
                  <ResponsiveContainer width="100%" height={240}>
                    <AreaChart data={trend}>
                      <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="rgba(128,128,128,.25)" />
                      <XAxis dataKey="month" axisLine={false} tickLine={false} />
                      <YAxis axisLine={false} tickLine={false} tickFormatter={(value) => `₹${Number(value) / 1000}k`} width={52} />
                      <ChartTooltip formatter={(value) => money(Number(value))} />
                      <Legend />
                      <Area type="monotone" dataKey="Income" stroke="#2f9d72" fill="rgba(47,157,114,.25)" strokeWidth={2} />
                      <Area type="monotone" dataKey="Spending" stroke="#e98a62" fill="rgba(233,138,98,.25)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
              <Stack spacing={2}>
                <Card>
                  <CardContent>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                      <Typography variant="h6">Savings goals</Typography>
                      <Button size="small" onClick={() => setPage("Savings goals")}>View all</Button>
                    </Stack>
                    {goals.length ? (
                      goals.slice(0, 3).map((goal) => {
                        const target = Number(goal.amount);
                        const saved = Number(goal.saved_amount || 0);
                        const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
                        return (
                          <Box key={goal.id} sx={{ mb: 1.75 }}>
                            <Stack direction="row" justifyContent="space-between" spacing={1}>
                              <Typography variant="body2" fontWeight={700} noWrap>{goal.label}</Typography>
                              <Typography variant="body2" color="text.secondary">
                                {money(saved)} / {money(target)}
                              </Typography>
                            </Stack>
                            <LinearProgress variant="determinate" value={pct} color={pct >= 100 ? "success" : "primary"} sx={{ mt: 0.6, height: 7, borderRadius: 5 }} />
                            <Typography variant="caption" color="text.secondary">
                              {pct >= 100 ? "Goal reached 🎉" : `${Math.round(pct)}% saved · ${money(Math.max(0, target - saved))} to go`}
                            </Typography>
                          </Box>
                        );
                      })
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        No goals yet. Add one to start tracking progress towards a target.
                      </Typography>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardContent>
                    <Typography variant="h6" sx={{ mb: 1 }}>Upcoming recurring</Typography>
                    {recurring.length ? (
                      recurring.map((item) => (
                        <Stack key={item.id} direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ py: 0.6 }}>
                          <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                            <RepeatIcon fontSize="small" color="primary" />
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" fontWeight={700} noWrap>{item.label}</Typography>
                              <Typography variant="caption" color="text.secondary">
                                Next: {formatDate(item.nextDate)}
                              </Typography>
                            </Box>
                          </Stack>
                          <Typography variant="body2" fontWeight={800}>{money(Number(item.amount))}</Typography>
                        </Stack>
                      ))
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        Tick “Recurring monthly” when adding rent, subscriptions or EMIs and they will show up here.
                      </Typography>
                    )}
                  </CardContent>
                </Card>
              </Stack>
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
          <Stack spacing={3}>
          {page === "Budgets" && (
            <Card
              sx={{
                overflow: "hidden",
                background:
                  mode === "dark"
                    ? "linear-gradient(120deg,rgba(233,138,98,.16) 0%,rgba(23,107,96,.30) 52%,rgba(62,157,196,.20) 100%)"
                    : "linear-gradient(120deg,#fff7f2 0%,#f1fbf7 52%,#e8f4fb 100%)",
                border: "1px solid rgba(23,107,96,.18)",
              }}
            >
              <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <Stack spacing={1.5}>
                  <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Avatar sx={{ bgcolor: "primary.main", width: 42, height: 42 }}>
                      <AutoAwesomeIcon />
                    </Avatar>
                    <Box sx={{ flex: 1, minWidth: 220 }}>
                      <Typography variant="h6">Create your {monthName} budget with AI</Typography>
                      <Typography variant="body2" color="text.secondary">
                        No manual maths — AI analyses your past spending and plans every category within your salary.
                      </Typography>
                    </Box>
                    <Chip label="AI analysis only" size="small" color="secondary" sx={{ fontWeight: 800 }} />
                  </Stack>
                  {salaryInfo ? (
                    <Alert severity="success" variant="outlined">
                      {salaryInfo.source === "previous-month" ? (
                        <>
                          Your salary of <strong>{money(salaryInfo.amount)}</strong> credited on{" "}
                          <strong>{formatDate(salaryInfo.date)}</strong> funds your {monthName} budget — salary
                          credited at the end of {previousMonthName} is what you spend in {monthName}. AI will
                          plan your categories and savings within {money(salaryInfo.amount)}.
                        </>
                      ) : (
                        <>
                          No salary credit was found at the end of {previousMonthName}, but{" "}
                          <strong>{money(salaryInfo.amount)}</strong> was credited on{" "}
                          <strong>{formatDate(salaryInfo.date)}</strong> at the start of {monthName}, so AI will
                          plan your {monthName} budget within that amount.
                        </>
                      )}
                    </Alert>
                  ) : (
                    <Alert severity="warning" variant="outlined">
                      We couldn&apos;t find a salary credit at the end of {previousMonthName} (or in the first
                      few days of {monthName}). Salary credited at the end of one month funds the next
                      month&apos;s budget, so add or import that salary transaction first — with category
                      &quot;Salary&quot; — and then create your {monthName} budget with AI.
                    </Alert>
                  )}
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                    <Button
                      variant="contained"
                      size="large"
                      startIcon={<AutoAwesomeIcon />}
                      disabled={!salaryInfo}
                      onClick={() => openAiBudget()}
                    >
                      Create budget with AI
                    </Button>
                    <Button variant="outlined" size="large" onClick={() => openAiBudget(nextMonth)}>
                      Plan {nextMonthName} instead
                    </Button>
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    You can also pick any month with the month selector above — the salary credited at the end of
                    the month before it will be used automatically.
                  </Typography>
                </Stack>
              </CardContent>
            </Card>
          )}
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
                    {recordItems.length} of {pageRecords.length} records
                    {page === "Savings goals" ? " (all time)" : ` in ${dayjs(`${month}-01`).format("MMMM YYYY")}`}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={1}>
                  <Button
                    variant="outlined"
                    startIcon={<DownloadIcon />}
                    onClick={exportCsv}
                    disabled={!recordItems.length}
                  >
                    Export CSV
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={() =>
                      setEdit({
                        ...empty(pages[page][0]),
                        date: page === "Savings goals" ? today() : month + "-01",
                      })
                    }
                  >
                    Add record
                  </Button>
                </Stack>
              </Stack>
              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={1.5}
                sx={{ mb: 2 }}
                aria-label="Search and filter records"
              >
                <TextField
                  label="Search description, category or method"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                  sx={{ flex: 2 }}
                />
                <TextField
                  select
                  label="Category"
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  sx={{ flex: 1 }}
                >
                  {["All", ...new Set(pageRecords.map((r) => r.category))].map((category) => (
                    <MenuItem key={category} value={category}>{category}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  label="Type"
                  value={filterKind}
                  onChange={(e) => setFilterKind(e.target.value)}
                  sx={{ flex: 1 }}
                >
                  {["All", ...(pages[page] || [])].map((kind) => (
                    <MenuItem key={kind} value={kind}>{kind === "All" ? "All" : kindLabel(kind)}</MenuItem>
                  ))}
                </TextField>
                <TextField label="From" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ flex: 1 }} />
                <TextField label="To" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ flex: 1 }} />
                {(search || filterCategory !== "All" || filterKind !== "All" || dateFrom || dateTo) && (
                  <Button
                    onClick={() => {
                      setSearch("");
                      setFilterCategory("All");
                      setFilterKind("All");
                      setDateFrom("");
                      setDateTo("");
                    }}
                  >
                    Clear
                  </Button>
                )}
              </Stack>
              {recordsLoading && (
                <Stack spacing={1} sx={{ mb: 2 }} aria-label="Loading records">
                  <Skeleton variant="rounded" height={36} />
                  <Skeleton variant="rounded" height={36} />
                  <Skeleton variant="rounded" height={36} />
                </Stack>
              )}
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
                          <Stack spacing={1} alignItems="center" sx={{ py: 4, textAlign: "center" }}>
                            <Typography variant="h6">Nothing here yet</Typography>
                            <Typography color="text.secondary">
                              {pageRecords.length
                                ? "No records match your search or filters. Try clearing them."
                                : "Add your first record for this section, or import a statement from Tools."}
                            </Typography>
                            <Button
                              variant="contained"
                              startIcon={<AddIcon />}
                              onClick={() => setEdit({ ...empty(pages[page][0]), date: today() })}
                            >
                              Add record
                            </Button>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ) : visibleRecords.map((record) => (
                      <TableRow key={record.id} hover>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDate(record.date)}</TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} alignItems="center">
                            <Chip label={kindLabel(record.kind)} size="small" variant="outlined" />
                            {record.recurring && (
                              <Chip icon={<RepeatIcon />} label="Monthly" size="small" color="primary" variant="outlined" />
                            )}
                          </Stack>
                        </TableCell>
                        <TableCell>
                          {record.label}
                          {record.kind === "goal" && (
                            <Box sx={{ mt: 0.75, minWidth: 140 }}>
                              <LinearProgress
                                variant="determinate"
                                value={Math.min(100, (Number(record.saved_amount || 0) / Math.max(1, Number(record.amount))) * 100)}
                                sx={{ height: 6, borderRadius: 5 }}
                              />
                              <Typography variant="caption" color="text.secondary">
                                {money(Number(record.saved_amount || 0))} saved of {money(Number(record.amount))}
                              </Typography>
                            </Box>
                          )}
                        </TableCell>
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
                                    setSnackbar("Record deleted");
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
          </Stack>
        )}
      </Box>
      <Fab
        color="primary"
        aria-label="Quick add expense"
        title="Quick add expense"
        onClick={() => setEdit({ ...empty("expense"), date: today() })}
        sx={{
          position: "fixed",
          right: { xs: 16, md: 28 },
          bottom: { xs: 84, md: 28 },
          zIndex: 1200,
        }}
      >
        <AddIcon />
      </Fab>
      <Paper
        elevation={8}
        sx={{
          display: { xs: "block", md: "none" },
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 1100,
          borderRadius: "18px 18px 0 0",
        }}
      >
        <BottomNavigation
          showLabels
          value={["Dashboard", "Transactions", "Budgets", "Reports"].includes(page) ? page : "More"}
          onChange={(_, value) => {
            if (value === "More") setMobileMenuOpen(true);
            else setPage(value);
          }}
        >
          <BottomNavigationAction label="Home" value="Dashboard" icon={<DashboardIcon />} />
          <BottomNavigationAction label="Activity" value="Transactions" icon={<ReceiptLongIcon />} />
          <BottomNavigationAction label="Budgets" value="Budgets" icon={<AccountBalanceWalletIcon />} />
          <BottomNavigationAction label="Reports" value="Reports" icon={<AssessmentIcon />} />
          <BottomNavigationAction label="More" value="More" icon={<MenuIcon />} />
        </BottomNavigation>
      </Paper>
      <Snackbar
        open={!!snackbar}
        autoHideDuration={3500}
        onClose={() => setSnackbar("")}
        message={snackbar}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        sx={{ bottom: { xs: 76, md: 24 } }}
      />

      <Dialog open={aiBudgetOpen} onClose={() => !aiLoading && !aiApplying && setAiBudgetOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <AutoAwesomeIcon color="primary" />
            <span>AI budget for {monthName}</span>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {salaryInfo ? (
              <Alert severity="info" variant="outlined">
                {salaryInfo.source === "previous-month" ? (
                  <>
                    Your salary of <strong>{money(salaryInfo.amount)}</strong> credited on{" "}
                    <strong>{formatDate(salaryInfo.date)}</strong> (end of {previousMonthName}) funds your{" "}
                    {monthName} budget.
                  </>
                ) : (
                  <>
                    Using the salary of <strong>{money(salaryInfo.amount)}</strong> credited on{" "}
                    <strong>{formatDate(salaryInfo.date)}</strong> at the start of {monthName}, since no salary
                    credit was found at the end of {previousMonthName}.
                  </>
                )}
              </Alert>
            ) : (
              <Alert severity="warning" variant="outlined">
                No salary credit found at the end of {previousMonthName} or in the first few days of {monthName}.
                Add or import your salary transaction (category &quot;Salary&quot;) first, then come back — AI
                will not invent a budget without your salary.
              </Alert>
            )}
            {aiError && <Alert severity="error">{aiError}</Alert>}
            {!aiRows && salaryInfo && (
              <>
                <Typography color="text.secondary">
                  AI will analyse your last 6 months of category spending, recurring expenses, EMI / insurance /
                  card obligations and savings goals, then propose a category-wise budget plus savings that fits
                  within your salary. You can edit every amount before applying — nothing is saved until you tap
                  &quot;Apply budget&quot;.
                </Typography>
                <FormControlLabel
                  control={
                    <Checkbox checked={aiConsent} onChange={(e) => setAiConsent(e.target.checked)} />
                  }
                  label="I agree to send monthly category totals and obligation/goal aggregates (not individual transactions) to the configured AI provider for this budget analysis."
                />
              </>
            )}
            {aiLoading && (
              <Stack spacing={1.5} alignItems="center" sx={{ py: 3 }}>
                <CircularProgress />
                <Typography color="text.secondary">AI is analysing your spending and planning {monthName}…</Typography>
              </Stack>
            )}
            {aiRows && salaryInfo && (
              <>
                {aiScaled && (
                  <Alert severity="warning" variant="outlined">
                    The AI plan initially exceeded your salary, so amounts were scaled down proportionally to fit
                    within {money(salaryInfo.amount)}.
                  </Alert>
                )}
                <Box sx={{ overflowX: "auto" }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700 }}>Category</TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 150 }}>Budget</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Why</TableCell>
                        <TableCell />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {aiRows.map((row, index) => (
                        <TableRow key={row.category} hover>
                          <TableCell sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>{row.category}</TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              type="number"
                              value={row.amount}
                              inputProps={{ min: 0, inputMode: "numeric", "aria-label": `${row.category} budget amount` }}
                              InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                              onChange={(e) =>
                                setAiRows(aiRows.map((r, i) => (i === index ? { ...r, amount: e.target.value } : r)))
                              }
                              sx={{ width: 150 }}
                            />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" color="text.secondary">{row.reason}</Typography>
                          </TableCell>
                          <TableCell>
                            <IconButton
                              aria-label={`Remove ${row.category}`}
                              size="small"
                              color="error"
                              onClick={() => setAiRows(aiRows.filter((_, i) => i !== index))}
                            >
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700 }}>Savings</TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            type="number"
                            value={aiSavings}
                            inputProps={{ min: 0, inputMode: "numeric", "aria-label": "Savings amount" }}
                            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                            onChange={(e) => setAiSavings(e.target.value)}
                            sx={{ width: 150 }}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" color="text.secondary">
                            Saved as a &quot;Savings&quot; budget so it stays protected.
                          </Typography>
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    </TableBody>
                  </Table>
                </Box>
                <Divider />
                <Stack spacing={0.5}>
                  <Typography>
                    Category budgets: <strong>{money(aiTotal)}</strong> · Savings:{" "}
                    <strong>{money(aiSavingsAmount)}</strong> · Total:{" "}
                    <strong>{money(aiTotal + aiSavingsAmount)}</strong> of salary{" "}
                    <strong>{money(salaryInfo.amount)}</strong>
                  </Typography>
                  <Typography color={aiTotal + aiSavingsAmount > salaryInfo.amount ? "error" : "text.secondary"} variant="body2">
                    {aiTotal + aiSavingsAmount > salaryInfo.amount
                      ? `Over salary by ${money(aiTotal + aiSavingsAmount - salaryInfo.amount)} — reduce some amounts to apply.`
                      : `${money(salaryInfo.amount - aiTotal - aiSavingsAmount)} left unallocated as a buffer.`}
                  </Typography>
                </Stack>
                {aiNotes.length > 0 && (
                  <Stack spacing={0.5}>
                    {aiNotes.map((note) => (
                      <Typography key={note} variant="body2" color="text.secondary">• {note}</Typography>
                    ))}
                  </Stack>
                )}
                {existingBudgets.length > 0 && (
                  <>
                    <Alert severity="warning" variant="outlined">
                      You already have {existingBudgets.length} budget record{existingBudgets.length === 1 ? "" : "s"}{" "}
                      for {monthName}. Applying will replace only {monthName}&apos;s budgets — other months are
                      not touched.
                    </Alert>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={aiReplaceConfirm}
                          onChange={(e) => setAiReplaceConfirm(e.target.checked)}
                        />
                      }
                      label={`Replace my existing ${monthName} budgets with this AI plan`}
                    />
                  </>
                )}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, flexWrap: "wrap", gap: 1 }}>
          <Button onClick={() => setAiBudgetOpen(false)} disabled={aiLoading || aiApplying}>
            Cancel
          </Button>
          {!aiRows ? (
            <Button
              variant="contained"
              startIcon={aiLoading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeIcon />}
              disabled={!salaryInfo || !aiConsent || aiLoading}
              onClick={generateAiBudget}
            >
              {aiLoading ? "Analysing…" : "Generate with AI"}
            </Button>
          ) : (
            <>
              <Button onClick={generateAiBudget} disabled={aiLoading || aiApplying}>
                Regenerate
              </Button>
              <Button
                variant="contained"
                disabled={
                  !aiPlanValid ||
                  aiApplying ||
                  (existingBudgets.length > 0 && !aiReplaceConfirm)
                }
                startIcon={aiApplying ? <CircularProgress size={16} color="inherit" /> : undefined}
                onClick={applyAiBudget}
              >
                {aiApplying ? "Applying…" : "Apply budget"}
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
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
                    {kindLabel(kind)}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Description"
                value={edit.label}
                onChange={(e) => setEdit({ ...edit, label: e.target.value })}
              />
              <Autocomplete
                freeSolo
                options={allCategories}
                value={edit.category}
                onChange={(_, value) => setEdit({ ...edit, category: value || "" })}
                onInputChange={(_, value) => setEdit({ ...edit, category: value })}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Category (pick or type your own)"
                    helperText="Custom categories are saved with the record and appear here next time."
                  />
                )}
              />
              <TextField
                label={edit.kind === "goal" ? "Target amount" : "Amount"}
                type="number"
                value={edit.amount}
                onChange={(e) => setEdit({ ...edit, amount: e.target.value })}
                InputProps={{
                  startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                }}
                inputProps={{ min: 0, step: "0.01", inputMode: "decimal" }}
              />
              {edit.kind === "goal" && (
                <TextField
                  label="Saved so far"
                  type="number"
                  value={edit.saved_amount || "0"}
                  onChange={(e) => setEdit({ ...edit, saved_amount: e.target.value })}
                  InputProps={{
                    startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                  }}
                  inputProps={{ min: 0, step: "0.01", inputMode: "decimal" }}
                  helperText="Update this as you save; progress shows on the dashboard."
                />
              )}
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
              <FormControlLabel
                control={
                  <Checkbox
                    checked={!!edit.recurring}
                    onChange={(e) => setEdit({ ...edit, recurring: e.target.checked })}
                  />
                }
                label="Recurring monthly (rent, subscription, EMI…)"
              />
            </Stack>
          </DialogContent>
        )}
        <DialogActions>
          <Button onClick={() => setEdit(null)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={save}
            disabled={
              saveLoading ||
              !edit?.label.trim() ||
              !edit?.category.trim() ||
              !(Number(edit?.amount) > 0)
            }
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

function Root() {
  const [mode, setMode] = useState<"light" | "dark">(() =>
    localStorage.getItem("fintrack-theme") === "dark" ? "dark" : "light",
  );
  const toggleMode = () =>
    setMode((current) => {
      const next = current === "dark" ? "light" : "dark";
      localStorage.setItem("fintrack-theme", next);
      return next;
    });
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <ThemeProvider theme={makeTheme(mode)}>
        <CssBaseline />
        <App mode={mode} toggleMode={toggleMode} />
      </ThemeProvider>
    </LocalizationProvider>
  );
}

createRoot(document.getElementById("root")!).render(<Root />);
