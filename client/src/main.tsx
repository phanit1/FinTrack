import { Advanced } from "./Advanced";
import { DictationButton, VoiceCommandDialog, useVoiceLanguage } from "./Voice";
import type { VoiceCommand } from "./voice";
import MicIcon from "@mui/icons-material/Mic";
import {
  detectSalary,
  monthPeriod,
  periodRecords,
  reconcileBalance,
  reconcileMonth,
  summarizeAllTime,
  summarizeMonth,
  type BalanceCheckpoint,
  type MoneySummary,
  type MonthPeriod,
  type MonthPeriodMode,
} from "./money";
import React, { useEffect, useRef, useState } from "react";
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
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import SavingsOutlinedIcon from "@mui/icons-material/SavingsOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import InsightsOutlinedIcon from "@mui/icons-material/InsightsOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import {
  useTheme,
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
  Radio,
  RadioGroup,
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
  ToggleButton,
  ToggleButtonGroup,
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
// Balances are shown to the paisa — rounding ₹41.90 to ₹42 is exactly the
// kind of mismatch this feature exists to explain.
const moneyExact = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

type AiBudgetRow = { category: string; amount: string; reason: string };
type CategorizeResult = {
  index: number;
  id?: string;
  category: string;
  kind: string;
  currentKind?: string;
  kindChanged?: boolean;
  confidence: number;
  reason?: string;
  source: "ai" | "learned";
};
type CategorizePreviewRow = {
  record: Entry;
  category: string;
  kind: string;
  kindChanged: boolean;
  confidence: number;
  reason: string;
  source: "ai" | "learned";
  selected: boolean;
};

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

// Premium fintech palette: deep ink navy, emerald/teal and gold.
const GRADIENT = "linear-gradient(120deg,#0b8f6e 0%,#0ea5a4 52%,#d4a72c 130%)";
const GRADIENT_DARK = "linear-gradient(120deg,#0a7a5e 0%,#0b8f8e 52%,#b98a1f 130%)";
const INK_GRADIENT =
  "radial-gradient(600px 300px at 85% -10%,rgba(212,167,44,.35),transparent 60%),radial-gradient(700px 380px at -10% 110%,rgba(14,165,164,.45),transparent 60%),linear-gradient(125deg,#06121f 0%,#0a2436 48%,#0b4f43 100%)";
const CHART_COLORS = ["#0ea47a", "#d4a72c", "#0ea5a4", "#7c6bd6", "#e2725b", "#3e7cb1", "#94a33c"];
const chartTooltipStyle = (mode: "light" | "dark") => ({
  borderRadius: 14,
  border: mode === "dark" ? "1px solid rgba(255,255,255,.16)" : "1px solid rgba(10,36,54,.12)",
  background: mode === "dark" ? "rgba(9,25,40,.92)" : "rgba(255,255,255,.94)",
  color: mode === "dark" ? "#eef6f3" : "#0a2436",
  boxShadow: "0 18px 40px rgba(4,18,30,.28)",
  backdropFilter: "blur(10px)",
  fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
  fontSize: 13,
});

function LogoMark({ size = 42 }: { size?: number }) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        display: "grid",
        placeItems: "center",
        borderRadius: `${Math.round(size * 0.32)}px`,
        color: "#fff",
        background: GRADIENT,
        boxShadow: "0 10px 24px rgba(11,143,110,.45),inset 0 1px 0 rgba(255,255,255,.45)",
        position: "relative",
        overflow: "hidden",
        "&::after": {
          content: '""',
          position: "absolute",
          inset: 0,
          background: "linear-gradient(160deg,rgba(255,255,255,.35),transparent 55%)",
        },
      }}
    >
      <TrendingUpIcon sx={{ fontSize: size * 0.58, position: "relative", zIndex: 1 }} />
    </Box>
  );
}

const makeTheme = (mode: "light" | "dark") => {
  const dark = mode === "dark";
  return createTheme({
    palette: {
      mode,
      primary: {
        main: dark ? "#2fd3a3" : "#0b8f6e",
        light: dark ? "#6ee7c8" : "#0ea47a",
        dark: dark ? "#6ee7c8" : "#076b52",
        contrastText: "#ffffff",
      },
      secondary: {
        main: dark ? "#e9c46a" : "#b98a1f",
        light: "#f2d488",
        dark: "#96700f",
        contrastText: "#1a1405",
      },
      success: { main: dark ? "#34d399" : "#0e9f6e" },
      info: { main: dark ? "#38c8c8" : "#0e8fa3" },
      warning: { main: dark ? "#f0b84b" : "#c47f12" },
      error: { main: dark ? "#fb7185" : "#d92d4e" },
      background: dark
        ? { default: "#06121f", paper: "#0c2133" }
        : { default: "#f4f1e9", paper: "#fffdf8" },
      text: dark
        ? { primary: "#eef6f3", secondary: "#a9c2bb" }
        : { primary: "#0a2436", secondary: "#54686e" },
      divider: dark ? "rgba(190,230,215,.14)" : "rgba(10,36,54,.12)",
      action: {
        hover: dark ? "rgba(47,211,163,.10)" : "rgba(11,143,110,.07)",
        selected: dark ? "rgba(47,211,163,.18)" : "rgba(11,143,110,.13)",
      },
    },
    shape: { borderRadius: 18 },
    typography: {
      fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
      h3: { fontFamily: "Sora, Inter, sans-serif", fontWeight: 800, letterSpacing: "-0.03em" },
      h4: { fontFamily: "Sora, Inter, sans-serif", fontWeight: 800, letterSpacing: "-0.03em" },
      h5: { fontFamily: "Sora, Inter, sans-serif", fontWeight: 750, letterSpacing: "-0.02em" },
      h6: { fontFamily: "Sora, Inter, sans-serif", fontWeight: 700, letterSpacing: "-0.01em" },
      subtitle1: { fontWeight: 700 },
      button: { fontWeight: 750, letterSpacing: ".01em" },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            background: dark
              ? "radial-gradient(900px 520px at 92% -8%,rgba(212,167,44,.16),transparent 60%),radial-gradient(1000px 640px at -12% 108%,rgba(14,165,164,.22),transparent 60%),radial-gradient(700px 500px at 55% 45%,rgba(11,143,110,.10),transparent 65%),linear-gradient(150deg,#06121f 0%,#081a2a 55%,#07231f 100%)"
              : "radial-gradient(900px 520px at 92% -8%,rgba(212,167,44,.20),transparent 60%),radial-gradient(1000px 640px at -12% 108%,rgba(14,165,164,.16),transparent 60%),radial-gradient(700px 500px at 55% 45%,rgba(11,143,110,.08),transparent 65%),linear-gradient(150deg,#f7f3ea 0%,#eef4ef 55%,#e9f2ee 100%)",
            backgroundAttachment: "fixed",
          },
          "@keyframes ftFadeUp": {
            from: { opacity: 0, transform: "translateY(14px)" },
            to: { opacity: 1, transform: "translateY(0)" },
          },
          "@keyframes ftFloat": {
            "0%,100%": { transform: "translateY(0)" },
            "50%": { transform: "translateY(-8px)" },
          },
          "@keyframes ftAurora": {
            "0%,100%": { transform: "translate3d(0,0,0) scale(1)", opacity: .75 },
            "50%": { transform: "translate3d(3%,-2%,0) scale(1.08)", opacity: 1 },
          },
          "@keyframes ftChartDraw": {
            from: { strokeDashoffset: 620 },
            to: { strokeDashoffset: 0 },
          },
          ".MuiCard-root": { animation: "ftFadeUp .55s cubic-bezier(.22,.8,.32,1) both" },
          ":focus-visible": {
            outline: `3px solid ${dark ? "rgba(233,196,106,.85)" : "rgba(185,138,31,.75)"}`,
            outlineOffset: 2,
          },
          "*": { scrollbarWidth: "thin", scrollbarColor: dark ? "#1d4a44 transparent" : "#b9c9bf transparent" },
          "*::-webkit-scrollbar": { width: "6px", height: "6px" },
          "*::-webkit-scrollbar-track": { background: "transparent" },
          "*::-webkit-scrollbar-thumb": {
            backgroundColor: dark ? "#1d4a44" : "#b9c9bf",
            borderRadius: "999px",
          },
          "::selection": { backgroundColor: dark ? "#14532d" : "#f2d488", color: dark ? "#eef6f3" : "#0a2436" },
          "@media (prefers-reduced-motion: reduce)": {
            "*,*::before,*::after": {
              animationDuration: ".01ms !important",
              animationIterationCount: "1 !important",
              transitionDuration: ".01ms !important",
              scrollBehavior: "auto !important",
            },
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 14,
            textTransform: "none",
            fontWeight: 750,
            transition: "transform .2s ease,box-shadow .25s ease,background .25s ease",
            "&:active": { transform: "translateY(0) scale(.98)" },
          },
          containedPrimary: {
            background: GRADIENT,
            color: "#fff",
            boxShadow: "0 12px 26px rgba(11,143,110,.35),inset 0 1px 0 rgba(255,255,255,.35)",
            "&:hover": {
              background: GRADIENT_DARK,
              transform: "translateY(-1px)",
              boxShadow: "0 16px 32px rgba(11,143,110,.42),inset 0 1px 0 rgba(255,255,255,.35)",
            },
          },
          outlined: {
            borderColor: dark ? "rgba(47,211,163,.5)" : "rgba(11,143,110,.45)",
            "&:hover": {
              borderColor: dark ? "#2fd3a3" : "#0b8f6e",
              background: dark ? "rgba(47,211,163,.10)" : "rgba(11,143,110,.06)",
            },
          },
        },
      },
      MuiTextField: { defaultProps: { fullWidth: true, size: "small" } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 14,
            background: dark ? "rgba(255,255,255,.03)" : "rgba(255,255,255,.65)",
            transition: "box-shadow .2s ease,border-color .2s ease",
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: dark ? "rgba(47,211,163,.6)" : "rgba(11,143,110,.55)",
            },
            "&.Mui-focused": {
              boxShadow: dark
                ? "0 0 0 4px rgba(47,211,163,.18),0 10px 24px rgba(0,0,0,.25)"
                : "0 0 0 4px rgba(11,143,110,.14),0 10px 24px rgba(10,36,54,.10)",
            },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderColor: dark ? "#2fd3a3" : "#0b8f6e",
              borderWidth: 1.5,
            },
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 24,
            border: dark ? "1px solid rgba(190,230,215,.14)" : "1px solid rgba(10,36,54,.09)",
            background: dark
              ? "linear-gradient(160deg,rgba(21,48,70,.88),rgba(10,30,46,.92))"
              : "linear-gradient(160deg,rgba(255,253,248,.96),rgba(250,247,238,.92))",
            backdropFilter: "blur(14px)",
            boxShadow: dark
              ? "0 24px 50px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.07)"
              : "0 20px 44px rgba(10,36,54,.10),0 4px 14px rgba(10,36,54,.05),inset 0 1px 0 rgba(255,255,255,.9)",
            transition: "transform .3s ease,box-shadow .3s ease,border-color .3s ease",
            "&:hover": {
              transform: "translateY(-2px)",
              boxShadow: dark
                ? "0 30px 60px rgba(0,0,0,.5),0 0 0 1px rgba(47,211,163,.22),inset 0 1px 0 rgba(255,255,255,.08)"
                : "0 26px 54px rgba(10,36,54,.14),0 0 0 1px rgba(212,167,44,.35),inset 0 1px 0 rgba(255,255,255,.9)",
            },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: "none", borderRadius: 20 },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 28,
            border: dark ? "1px solid rgba(190,230,215,.18)" : "1px solid rgba(10,36,54,.10)",
            background: dark
              ? "linear-gradient(165deg,rgba(22,52,76,.97),rgba(9,28,44,.98))"
              : "linear-gradient(165deg,#fffdf8,#faf5ea)",
            boxShadow: "0 40px 90px rgba(3,14,24,.45)",
            backdropFilter: "blur(16px)",
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { fontWeight: 750, borderRadius: 999 },
          colorSecondary: {
            background: "linear-gradient(120deg,#d4a72c,#e9c46a)",
            color: "#241a04",
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            backgroundColor: dark ? "rgba(255,255,255,.10)" : "rgba(10,36,54,.10)",
            overflow: "hidden",
            "&.MuiLinearProgress-colorError .MuiLinearProgress-bar": { background: "linear-gradient(90deg,#d92d4e,#fb7185)" },
            "&.MuiLinearProgress-colorSuccess .MuiLinearProgress-bar": { background: "linear-gradient(90deg,#0e9f6e,#34d399)" },
            "&.MuiLinearProgress-colorInfo .MuiLinearProgress-bar": { background: "linear-gradient(90deg,#0e8fa3,#38c8c8)" },
          },
          bar: { borderRadius: 999, background: GRADIENT },
        },
      },
      MuiTableHead: {
        styleOverrides: {
          root: {
            "& .MuiTableCell-root": {
              fontFamily: "Sora, Inter, sans-serif",
              fontWeight: 750,
              fontSize: 12,
              letterSpacing: ".06em",
              textTransform: "uppercase",
              color: dark ? "#9fd8c6" : "#076b52",
              background: dark ? "rgba(47,211,163,.08)" : "rgba(11,143,110,.06)",
              borderBottom: dark ? "1px solid rgba(190,230,215,.18)" : "1px solid rgba(10,36,54,.12)",
            },
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            transition: "background .18s ease",
            "&:hover": { background: dark ? "rgba(47,211,163,.06)" : "rgba(11,143,110,.045)" },
          },
        },
      },
      MuiFab: {
        styleOverrides: {
          root: {
            background: GRADIENT,
            color: "#fff",
            boxShadow: "0 18px 38px rgba(11,143,110,.5),inset 0 1px 0 rgba(255,255,255,.4)",
            transition: "transform .25s ease,box-shadow .25s ease",
            "&:hover": { background: GRADIENT_DARK, transform: "translateY(-2px) scale(1.04)" },
          },
        },
      },
      MuiBottomNavigation: {
        styleOverrides: {
          root: {
            background: "transparent",
            height: 68,
            "& .MuiBottomNavigationAction-root": {
              color: dark ? "#8fb3a9" : "#6b7f7a",
              borderRadius: 16,
              margin: "6px 2px",
              transition: "color .2s ease,background .2s ease,transform .2s ease",
              "&.Mui-selected": {
                color: dark ? "#6ee7c8" : "#076b52",
                background: dark
                  ? "linear-gradient(160deg,rgba(47,211,163,.22),rgba(212,167,44,.14))"
                  : "linear-gradient(160deg,rgba(11,143,110,.14),rgba(212,167,44,.18))",
                "& .MuiBottomNavigationAction-label": { fontWeight: 800 },
              },
            },
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: { borderRadius: 16, backdropFilter: "blur(8px)" },
          outlinedSuccess: { borderColor: dark ? "rgba(52,211,153,.55)" : "rgba(14,159,110,.5)" },
        },
      },
      MuiAvatar: {
        styleOverrides: {
          root: { fontFamily: "Sora, Inter, sans-serif", fontWeight: 800 },
        },
      },
      MuiPaginationItem: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            fontWeight: 700,
            "&.Mui-selected": { background: GRADIENT, color: "#fff" },
          },
        },
      },
      MuiSnackbarContent: {
        styleOverrides: {
          root: {
            borderRadius: 16,
            background: dark ? "rgba(10,36,54,.95)" : "#0a2436",
            color: "#eef6f3",
            boxShadow: "0 22px 48px rgba(3,14,24,.4)",
            border: "1px solid rgba(212,167,44,.4)",
            fontWeight: 650,
          },
        },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { borderRadius: 14, backgroundColor: dark ? "rgba(255,255,255,.08)" : "rgba(10,36,54,.08)" },
        },
      },
    },
  });
};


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
// Categories that mean "not really categorised yet" — candidates for AI categorisation.
const reviewCategories = new Set([
  "Recipient / merchant review",
  "Credits / review",
  "Transfers / review",
  "",
]);
// Every real transaction kind (income and borrowing included); budgets, cards,
// EMIs, insurance, goals and accounts are records, not transactions.
const categorisableKinds = [
  "income",
  "borrowing",
  "expense",
  "repayment",
  "refund",
  "transfer_in",
  "transfer_out",
  "credit_review",
];

// --- AI categorisation at scale ---
// Mirror of the server merchantKey (server/src/logic.js): repeated
// merchants/people are grouped and categorised once, then mapped back to
// every matching row. Without this, an 847-row review backlog meant ~15
// sequential 60-row Gemini calls and timed out part-way.
const merchantNoiseTokens = new Set([
  "upi", "imps", "neft", "rtgs", "pos", "mmt", "ach", "nach", "ecs", "si", "p2a", "p2p",
  "txn", "txns", "ref", "refno", "utr", "rrn", "id", "no", "number",
  "payment", "payments", "pay", "paid", "debit", "credit", "debited",
  "credited", "dr", "cr", "transfer", "transfers", "trf", "cheque", "chq",
  "atm", "ac", "acct", "account", "amt", "amount", "rs", "inr",
  "bank", "ltd", "limited", "pvt", "private", "india", "com", "www",
  "http", "https", "the", "and", "for", "to", "from", "by", "via", "on",
  "of", "a", "an", "your", "you",
]);
const genericMerchantKeys = new Set([
  "other", "misc", "miscellaneous", "unknown", "review", "transaction",
  "purchase", "spent", "received", "money",
]);
const merchantKey = (label: string) => {
  if (typeof label !== "string") return "";
  const tokens = label
    .toLowerCase()
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+/g, " ")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .filter((t) => !(t.length >= 8 && /\d/.test(t)) && !merchantNoiseTokens.has(t))
    .map((t) => t.replace(/\d+/g, ""))
    .filter((t) => t.length >= 2 && !merchantNoiseTokens.has(t));
  const key = tokens.slice(0, 4).join(" ");
  if (key.length < 3 || genericMerchantKeys.has(key)) return "";
  return key;
};
type CategorizeGroup = { key: string; representative: Entry; rows: Entry[] };
const groupCategorizeCandidates = (candidates: Entry[]): CategorizeGroup[] => {
  const groups: CategorizeGroup[] = [];
  const byKey = new Map<string, CategorizeGroup>();
  candidates.forEach((record, position) => {
    const merchant = merchantKey(record.label);
    // Kind in the key also fixes money direction, so a merchant refund
    // never inherits the expense categorisation (or vice versa).
    const key = merchant ? `${merchant}|${record.kind}` : "";
    if (key && byKey.has(key)) {
      byKey.get(key)!.rows.push(record);
      return;
    }
    const group: CategorizeGroup = {
      key: key || `__row_${record.id || position}`,
      representative: record,
      rows: [record],
    };
    groups.push(group);
    if (key) byKey.set(key, group);
  });
  return groups;
};
const CAT_BATCH_SIZE = 25;
const CAT_CONCURRENCY = 2;
const chunkGroups = (groups: CategorizeGroup[], size = CAT_BATCH_SIZE) => {
  const batches: CategorizeGroup[][] = [];
  for (let start = 0; start < groups.length; start += size)
    batches.push(groups.slice(start, start + size));
  return batches;
};
const splitBatch = (batch: CategorizeGroup[]): CategorizeGroup[][] => {
  if (batch.length <= 1) return batch.length ? [batch] : [];
  const middle = Math.ceil(batch.length / 2);
  return [batch.slice(0, middle), batch.slice(middle)];
};
// Errors where retrying/splitting cannot help: bad key, AI not configured,
// or the free-tier quota is exhausted (server already tried other models).
const isFatalCategorizeError = (message: string) =>
  /rejected the api key|not configured|quota|rate limit/i.test(message);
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
                    background: isOpen ? "linear-gradient(135deg,#d4a72c,#e9c46a)" : "rgba(255,255,255,.1)",
                    color: isOpen ? "#241a04" : "rgba(255,255,255,.7)",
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
                      "&::before": {
                        content: '""',
                        position: "absolute",
                        left: 0,
                        top: "22%",
                        bottom: "22%",
                        width: 3,
                        borderRadius: 999,
                        background: "linear-gradient(180deg,#e9c46a,#0ea47a)",
                        opacity: 0,
                        transition: "opacity .2s ease",
                      },
                      "&.Mui-selected": {
                        background: "linear-gradient(115deg,rgba(14,164,122,.85),rgba(14,165,164,.55) 60%,rgba(212,167,44,.5))",
                        color: "#fff",
                        borderColor: "rgba(233,196,106,.45)",
                        boxShadow: "0 12px 26px rgba(11,143,110,.4)",
                        "&::before": { opacity: 1 },
                      },
                      "&.Mui-selected:hover": {
                        background: "linear-gradient(115deg,rgba(14,164,122,.95),rgba(14,165,164,.65) 60%,rgba(212,167,44,.6))",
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
  actionLabel,
  onAction,
}: {
  label: string;
  value: number | string;
  warm?: boolean;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card
      sx={{
        height: "100%",
        position: "relative",
        overflow: "hidden",
        "&::before": {
          content: '""',
          position: "absolute",
          inset: "0 0 auto 0",
          height: 4,
          background: warm
            ? "linear-gradient(90deg,#d4a72c,#e2725b)"
            : "linear-gradient(90deg,#0b8f6e,#0ea5a4,#d4a72c)",
        },
        background: warm
          ? (theme) =>
              theme.palette.mode === "dark"
                ? "linear-gradient(150deg,rgba(212,167,44,.20),rgba(10,30,46,.92) 65%)"
                : "linear-gradient(150deg,#fdf3d8,#fffdf8 65%)"
          : undefined,
      }}
    >
      <CardContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {label}
        </Typography>
        <Typography
          variant="h5"
          color={typeof value === "number" && value < 0 ? "error.main" : warm ? "secondary.main" : "text.primary"}
        >
          {typeof value === "number" ? money(value) : value}
        </Typography>
        {hint && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5, lineHeight: 1.45 }}>
            {hint}
          </Typography>
        )}
        {actionLabel && onAction && (
          <Button size="small" variant="outlined" onClick={onAction} sx={{ mt: 1 }}>
            {actionLabel}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

type ChartRow = { category: string; limit: number; spent: number };

function ReportsView({
  month,
  periodLabel,
  chart,
  summary,
  onCreateBudget,
}: {
  month: string;
  periodLabel: string;
  chart: ChartRow[];
  summary: MoneySummary;
  onCreateBudget: () => void;
}) {
  const { availableIncome: allocatedIncome, spending, repayments, budget } = summary;
  const theme = useTheme();
  const colors = CHART_COLORS;
  const ranked = [...chart].sort((a, b) => b.spent - a.spent);
  const spentCategories = ranked.filter((row) => row.spent > 0);
  const totalSpent = spentCategories.reduce((sum, row) => sum + row.spent, 0);
  const remaining = summary.budgetRemaining;

  return (
    <Stack spacing={3}>
      <Card
        sx={{
          overflow: "hidden",
          color: "white",
          background: INK_GRADIENT, boxShadow: "0 30px 60px rgba(4,18,30,.35)",
          position: "relative",
        }}
      >
        <CardContent sx={{ p: { xs: 3, md: 4 } }}>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
            <Box>
              <Chip label="MONTHLY INTELLIGENCE" size="small" sx={{ mb: 1.5, color: "white", bgcolor: "rgba(255,255,255,.16)" }} />
              <Typography variant="h4" sx={{ color: "white", mb: 0.75 }}>Your money, decoded.</Typography>
              <Typography sx={{ color: "rgba(255,255,255,.78)" }}>
                A focused report for {periodLabel} with the patterns behind your cash flow.
              </Typography>
            </Box>
            <Box sx={{ minWidth: { sm: 190 }, alignSelf: { sm: "center" }, textAlign: { sm: "right" } }}>
              <Typography variant="body2" sx={{ color: "rgba(255,255,255,.7)" }}>Available income</Typography>
              <Typography variant="h4" sx={{ color: "white" }}>{money(allocatedIncome)}</Typography>
              <Typography variant="body2" sx={{ color: "rgba(255,255,255,.72)" }}>
                Salary {money(summary.salaryAmount)} · Other credits {money(summary.otherIncome + summary.otherCredits)}
              </Typography>
              <Typography variant="body2" sx={{ color: "rgba(255,255,255,.72)" }}>{spentCategories.length} active spending categories</Typography>
            </Box>
          </Stack>
        </CardContent>
      </Card>

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 2 }}>
        {[
          {
            label: "Total spending",
            value: money(spending),
            hint: summary.refunds > 0 ? `Expenses minus ${money(summary.refunds)} refunds` : "All expenses in this period",
            background: "linear-gradient(150deg,rgba(212,167,44,.22),rgba(212,167,44,.06))",
          },
          {
            label: "Card repayments",
            value: money(repayments),
            hint: "Card/loan payments, separate from spending",
            background: "linear-gradient(150deg,rgba(14,165,164,.20),rgba(14,165,164,.05))",
          },
          {
            label: "Budget remaining",
            value: remaining === null ? "No budget yet" : money(remaining),
            hint:
              remaining === null
                ? "Create a budget to track what's left"
                : `${Math.round(summary.budgetUsedPct ?? 0)}% of ${money(budget)} budget used${remaining < 0 ? " · over budget" : ""}`,
            background:
              remaining !== null && remaining < 0
                ? "linear-gradient(150deg,rgba(217,45,78,.18),rgba(217,45,78,.05))"
                : "linear-gradient(150deg,rgba(14,164,122,.22),rgba(14,164,122,.05))",
          },
        ].map((card) => (
          <Card key={card.label} sx={{ background: card.background, border: "none", boxShadow: "0 18px 38px rgba(4,18,30,.14)" }}>
            <CardContent>
              <Typography variant="body2" color="text.secondary">{card.label}</Typography>
              <Typography variant="h5" sx={{ mt: 1, fontWeight: 850 }}>{card.value}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>{card.hint}</Typography>
              {card.label === "Budget remaining" && remaining === null && (
                <Button size="small" variant="outlined" onClick={onCreateBudget} sx={{ mt: 1 }}>
                  Create budget with AI
                </Button>
              )}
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
                  <ChartTooltip formatter={(value) => money(Number(value))} contentStyle={chartTooltipStyle(theme.palette.mode)} cursor={{ fill: "rgba(14,164,122,.08)" }} />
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
                  <ChartTooltip formatter={(value) => money(Number(value))} contentStyle={chartTooltipStyle(theme.palette.mode)} cursor={{ fill: "rgba(14,164,122,.08)" }} />
                  <Legend />
                  <Bar dataKey="limit" name="Budget" fill="#cdb271" radius={[0, 6, 6, 0]} />
                  <Bar dataKey="spent" name="Spent" fill="#0b8f6e" radius={[0, 6, 6, 0]} />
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

const authFeatures = [
  {
    icon: AutoAwesomeIcon,
    title: "AI categorises every transaction",
    text: "Imports and everyday spending are sorted carefully, with your approval.",
  },
  {
    icon: CalendarMonthOutlinedIcon,
    title: "Budgets follow your salary cycle",
    text: "Month-end salary becomes next month’s plan, just like real life.",
  },
  {
    icon: InsightsOutlinedIcon,
    title: "Insights you can actually use",
    text: "See cash flow, budgets, goals and spending patterns at a glance.",
  },
];

function AuthBrandPanel() {
  return (
    <Box
      component="section"
      aria-label="About FinTrack AI"
      sx={{
        position: "relative",
        overflow: "hidden",
        isolation: "isolate",
        flex: { xs: "0 0 auto", md: "0 0 55%" },
        minHeight: { xs: "auto", md: "100dvh" },
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: { xs: 2.5, md: 3.5, lg: 5 },
        px: { xs: 3, sm: 5, lg: 8 },
        py: { xs: 3, sm: 4, md: 4, lg: 6 },
        color: "#eef6f3",
        background:
          "radial-gradient(760px 460px at 88% -8%,rgba(212,167,44,.42),transparent 62%),radial-gradient(820px 560px at -12% 108%,rgba(14,165,164,.52),transparent 62%),radial-gradient(560px 420px at 52% 48%,rgba(11,143,110,.28),transparent 66%),linear-gradient(145deg,#04101d 0%,#0a2436 48%,#063f35 100%)",
        "&::before": {
          content: '""',
          position: "absolute",
          inset: "-18% -12% auto auto",
          width: 520,
          height: 520,
          borderRadius: "50%",
          background: "radial-gradient(circle,rgba(233,196,106,.34),transparent 68%)",
          filter: "blur(18px)",
          animation: "ftAurora 12s ease-in-out infinite",
          zIndex: -1,
        },
        "&::after": {
          content: '""',
          position: "absolute",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px)",
          backgroundSize: "54px 54px",
          maskImage: "linear-gradient(160deg,black,transparent 78%)",
          zIndex: -1,
        },
      }}
    >
      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ position: "relative", zIndex: 2 }}>
        <LogoMark size={52} />
        <Box sx={{ minWidth: 0 }}>
          <Typography
            component="p"
            sx={{ fontFamily: "Sora, Inter, sans-serif", fontSize: { xs: 25, md: 29 }, lineHeight: 1.05, fontWeight: 850, letterSpacing: "-.035em" }}
          >
            FinTrack{" "}
            <Box component="span" sx={{ background: "linear-gradient(100deg,#6ee7c8,#e9c46a)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
              AI
            </Box>
          </Typography>
          <Typography sx={{ color: "rgba(238,246,243,.72)", fontSize: 13, fontWeight: 650, letterSpacing: ".08em", textTransform: "uppercase" }}>
            Personal finance, beautifully clear
          </Typography>
        </Box>
        <Chip
          label="AI powered"
          size="small"
          sx={{ ml: "auto", display: { xs: "none", sm: "inline-flex" }, color: "#102018", bgcolor: "#e9c46a", fontWeight: 850 }}
        />
      </Stack>

      <Box sx={{ position: "relative", zIndex: 2, maxWidth: 680, animation: "ftFadeUp .7s cubic-bezier(.22,.8,.32,1) both" }}>
        <Typography sx={{ color: "#6ee7c8", fontWeight: 850, letterSpacing: ".16em", textTransform: "uppercase", fontSize: 12, mb: 1.5 }}>
          Your money, decoded
        </Typography>
        <Typography
          component="h1"
          sx={{
            fontFamily: "Sora, Inter, sans-serif",
            fontSize: { xs: 34, sm: 44, md: 48, lg: 60 },
            lineHeight: { xs: 1.08, lg: 1.02 },
            fontWeight: 850,
            letterSpacing: "-.045em",
            maxWidth: 650,
          }}
        >
          Know where every rupee goes.
        </Typography>
        <Typography sx={{ mt: 2, color: "rgba(238,246,243,.78)", fontSize: { xs: 15, md: 17 }, lineHeight: 1.7, maxWidth: 590 }}>
          Track spending, let AI categorise transactions, build budgets around your salary cycle, and turn statements into calm, useful insights.
        </Typography>

        <Stack spacing={1.4} sx={{ mt: { xs: 2.5, md: 4 }, display: { xs: "none", sm: "flex" } }}>
          {authFeatures.map((feature) => {
            const Icon = feature.icon;
            return (
              <Stack key={feature.title} direction="row" spacing={1.6} alignItems="flex-start">
                <Box
                  aria-hidden="true"
                  sx={{
                    width: 42,
                    height: 42,
                    flexShrink: 0,
                    display: "grid",
                    placeItems: "center",
                    borderRadius: 3,
                    color: "#0a2436",
                    background: "linear-gradient(145deg,#6ee7c8,#e9c46a)",
                    boxShadow: "0 12px 28px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.65)",
                  }}
                >
                  <Icon sx={{ fontSize: 22 }} />
                </Box>
                <Box>
                  <Typography sx={{ fontWeight: 800, lineHeight: 1.35 }}>{feature.title}</Typography>
                  <Typography sx={{ color: "rgba(238,246,243,.68)", fontSize: 14, lineHeight: 1.55 }}>{feature.text}</Typography>
                </Box>
              </Stack>
            );
          })}
        </Stack>
      </Box>

      <Box
        aria-hidden="true"
        sx={{
          position: "relative",
          zIndex: 2,
          display: { xs: "none", md: "block" },
          maxWidth: 680,
          minHeight: 178,
        }}
      >
        <Box
          sx={{
            position: "absolute",
            right: { md: 8, lg: 52 },
            top: -8,
            width: 76,
            height: 76,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            fontFamily: "Sora, Inter, sans-serif",
            fontSize: 34,
            fontWeight: 850,
            color: "#4a3405",
            background: "radial-gradient(circle at 32% 28%,#fff3bd,#e9c46a 48%,#b98a1f 100%)",
            border: "3px solid rgba(255,243,189,.75)",
            boxShadow: "0 24px 44px rgba(0,0,0,.36),inset 0 -8px 16px rgba(122,82,0,.28)",
            animation: "ftFloat 6s ease-in-out infinite",
          }}
        >
          ₹
        </Box>
        <Box
          sx={{
            position: "absolute",
            right: { md: 104, lg: 150 },
            bottom: 8,
            width: 46,
            height: 46,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            fontWeight: 850,
            color: "#063f35",
            background: "radial-gradient(circle at 32% 28%,#d9fff2,#6ee7c8 55%,#0b8f6e)",
            boxShadow: "0 18px 34px rgba(0,0,0,.32)",
            animation: "ftFloat 7s ease-in-out -2s infinite",
          }}
        >
          ₹
        </Box>

        <Box
          sx={{
            width: "min(100%, 520px)",
            p: 2.5,
            borderRadius: 5,
            color: "#eef6f3",
            background: "linear-gradient(155deg,rgba(255,255,255,.15),rgba(255,255,255,.055))",
            border: "1px solid rgba(255,255,255,.18)",
            boxShadow: "0 30px 70px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.22)",
            backdropFilter: "blur(18px)",
            animation: "ftFloat 8s ease-in-out infinite",
          }}
        >
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
            <Box>
              <Typography sx={{ color: "rgba(238,246,243,.66)", fontSize: 11, fontWeight: 800, letterSpacing: ".13em", textTransform: "uppercase" }}>
                Sample preview · Monthly flow
              </Typography>
              <Typography sx={{ fontFamily: "Sora, Inter, sans-serif", fontSize: 30, fontWeight: 850, letterSpacing: "-.03em", mt: .4 }}>
                ₹1,25,000
              </Typography>
            </Box>
            <Chip label="+18.4%" size="small" sx={{ bgcolor: "rgba(110,231,200,.18)", color: "#6ee7c8", border: "1px solid rgba(110,231,200,.35)", fontWeight: 850 }} />
          </Stack>
          <Box component="svg" viewBox="0 0 480 112" sx={{ display: "block", width: "100%", height: 82, mt: .5 }} focusable="false">
            <defs>
              <linearGradient id="auth-chart-line" x1="0" x2="1">
                <stop offset="0%" stopColor="#6ee7c8" />
                <stop offset="58%" stopColor="#2fd3a3" />
                <stop offset="100%" stopColor="#e9c46a" />
              </linearGradient>
              <linearGradient id="auth-chart-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2fd3a3" stopOpacity=".34" />
                <stop offset="100%" stopColor="#2fd3a3" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[24, 52, 80].map((y) => (
              <line key={y} x1="0" x2="480" y1={y} y2={y} stroke="rgba(255,255,255,.09)" strokeDasharray="4 7" />
            ))}
            <path d="M0 92 C58 84 82 58 128 66 C174 74 196 42 246 48 C296 54 318 26 368 32 C414 37 440 14 480 8 L480 112 L0 112 Z" fill="url(#auth-chart-area)" />
            <path
              d="M0 92 C58 84 82 58 128 66 C174 74 196 42 246 48 C296 54 318 26 368 32 C414 37 440 14 480 8"
              fill="none"
              stroke="url(#auth-chart-line)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="620"
              style={{ animation: "ftChartDraw 2.2s ease-out both" }}
            />
            <circle cx="368" cy="32" r="7" fill="#e9c46a" stroke="#0a2436" strokeWidth="3" />
            <circle cx="480" cy="8" r="7" fill="#6ee7c8" stroke="#0a2436" strokeWidth="3" />
          </Box>
          <Stack direction="row" spacing={2} alignItems="center">
            <SavingsOutlinedIcon sx={{ color: "#e9c46a" }} />
            <Box sx={{ flex: 1 }}>
              <Stack direction="row" justifyContent="space-between">
                <Typography sx={{ fontSize: 13, fontWeight: 750 }}>Budget on track</Typography>
                <Typography sx={{ fontSize: 13, color: "#6ee7c8", fontWeight: 850 }}>72%</Typography>
              </Stack>
              <LinearProgress variant="determinate" value={72} sx={{ mt: .8, height: 8, bgcolor: "rgba(255,255,255,.13)" }} />
            </Box>
          </Stack>
        </Box>
      </Box>
    </Box>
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
  const [showPassword, setShowPassword] = useState(false);
  const [records, setRecords] = useState<Entry[]>([]);
  const [balanceCheckpoints, setBalanceCheckpoints] = useState<BalanceCheckpoint[]>([]);
  const [balanceAmount, setBalanceAmount] = useState("");
  const [balanceDate, setBalanceDate] = useState(today());
  const [balanceLabel, setBalanceLabel] = useState("");
  const [balanceSaving, setBalanceSaving] = useState(false);
  const [balanceError, setBalanceError] = useState("");
  const [balanceExplainerOpen, setBalanceExplainerOpen] = useState(false);
  const [openingAmount, setOpeningAmount] = useState("");
  // Filter to apply after navigating to Transactions (the page/month
  // effect below would otherwise clear it immediately).
  const pendingRecordFilter = useRef<{
    search: string;
    kind: string;
  } | null>(null);
  const [page, setPage] = useState("Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [month, setMonth] = useState(today().slice(0, 7));
  // Salary-cycle (default): transactions from the salary credit that
  // funds the selected month belong to that month. Calendar = 1st–end.
  const [periodMode, setPeriodMode] = useState<MonthPeriodMode>(() =>
    localStorage.getItem("fintrack-period-mode") === "calendar"
      ? "calendar"
      : "salary-cycle",
  );
  const changePeriodMode = (next: MonthPeriodMode | null) => {
    if (!next) return;
    setPeriodMode(next);
    localStorage.setItem("fintrack-period-mode", next);
  };
  const [recordPage, setRecordPage] = useState(1);
  const [snackbar, setSnackbar] = useState("");
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterKind, setFilterKind] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [edit, setEdit] = useState<Entry | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  // Voice draft provenance shown in the record dialog preview; cleared
  // whenever the dialog closes. Voice never saves directly.
  const [voicePreview, setVoicePreview] = useState<{
    transcript: string;
    uncertain: string[];
    notes: string[];
  } | null>(null);
  const { lang: voiceLang } = useVoiceLanguage();
  useEffect(() => {
    if (!edit) setVoicePreview(null);
  }, [edit]);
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
  const [catOpen, setCatOpen] = useState(false);
  const [catConsent, setCatConsent] = useState(false);
  const [catScope, setCatScope] = useState<"all" | "review">("all");
  const [catLoading, setCatLoading] = useState(false);
  const [catApplying, setCatApplying] = useState(false);
  const [catProgress, setCatProgress] = useState("");
  const [catError, setCatError] = useState("");
  const [catPreview, setCatPreview] = useState<CategorizePreviewRow[] | null>(null);
  const [catAlreadyCorrect, setCatAlreadyCorrect] = useState(0);
  const [catMissing, setCatMissing] = useState(0);
  // Scale/progress state: checked counts expanded transactions, unique
  // counts deduped merchants actually sent to AI; remaining holds rows a
  // failed batch never reached so they can be continued in this dialog.
  const [catChecked, setCatChecked] = useState(0);
  const [catTotalCount, setCatTotalCount] = useState(0);
  const [catUniqueChecked, setCatUniqueChecked] = useState(0);
  const [catUniqueTotal, setCatUniqueTotal] = useState(0);
  const [catRemaining, setCatRemaining] = useState<Entry[]>([]);
  const [catShowAllPreview, setCatShowAllPreview] = useState(false);
  const [suggestConsent, setSuggestConsent] = useState(
    () => localStorage.getItem("fintrack-ai-categorise-consent") === "true",
  );
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestError, setSuggestError] = useState("");
  const [suggestInfo, setSuggestInfo] = useState<{
    confidence: number;
    reason: string;
    source: "ai" | "learned";
    category: string;
  } | null>(null);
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
      const [loadedRecords, loadedCheckpoints] = await Promise.all([
        request("/records"),
        request("/balance-checkpoints").catch(() => []),
      ]);
      setRecords(loadedRecords);
      setBalanceCheckpoints(loadedCheckpoints);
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
  const handleResetPassword = async () => {
    if (!resetToken) return;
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
  };
  const handleForgotPassword = async () => {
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
  };
  const period: MonthPeriod = monthPeriod(records, month, periodMode);
  const filtered = periodRecords(records, period);
  const periodLabel =
    period.mode === "salary-cycle"
      ? `${dayjs(`${month}-01`).format("MMMM")} cycle · ${dayjs(period.start).format("DD MMM")} – ${formatDate(period.end)} · from salary credit`
      : `${dayjs(`${month}-01`).format("MMMM YYYY")} · calendar month`;
  const periodFallbackNote =
    periodMode === "salary-cycle" && period.mode === "calendar"
      ? "No salary credit found for this month, so the calendar month is shown."
      : "";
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
  // Money definitions live in money.ts (tested): available income is the
  // previous month-end salary plus other genuine credits; refunds net
  // against spending; budget remaining is null when no budget exists.
  const summary = summarizeMonth(records, month, periodMode);
  const { spending, repayments, budget } = summary;
  // Balance reality check: monthly cards are flow, not balance. All-time
  // totals + checkpoints show how recorded flow compares with the real
  // bank balance the user entered.
  const allTime = summarizeAllTime(records);
  const reconciliation = reconcileBalance(records, balanceCheckpoints);
  const monthReconciliation = reconcileMonth(records, balanceCheckpoints, month);
  const saveOpeningBalance = async () => {
    const value = Number(openingAmount);
    if (!Number.isFinite(value) || openingAmount.trim() === "") {
      setBalanceError("Enter the balance at the start of the month, from your statement");
      return;
    }
    try {
      setBalanceSaving(true);
      setBalanceError("");
      await request("/balance-checkpoints", "POST", {
        amount: Math.round(value * 100) / 100,
        // End of the day before the month starts = opening balance.
        date: dayjs(`${month}-01`).subtract(1, "day").format("YYYY-MM-DD"),
        label: `Opening balance — ${dayjs(`${month}-01`).format("MMMM YYYY")}`,
        source: "manual",
      });
      setOpeningAmount("");
      setSnackbar("Opening balance saved");
      await load();
    } catch (e) {
      setBalanceError(e instanceof Error ? e.message : String(e));
    } finally {
      setBalanceSaving(false);
    }
  };
  const saveBalanceCheckpoint = async () => {
    const value = Number(balanceAmount);
    if (!Number.isFinite(value) || balanceAmount.trim() === "") {
      setBalanceError("Enter your actual bank balance, for example 41.90");
      return;
    }
    try {
      setBalanceSaving(true);
      setBalanceError("");
      await request("/balance-checkpoints", "POST", {
        amount: Math.round(value * 100) / 100,
        date: balanceDate,
        label: balanceLabel.trim(),
        source: "manual",
      });
      setBalanceAmount("");
      setBalanceLabel("");
      setSnackbar("Actual balance saved");
      await load();
    } catch (e) {
      setBalanceError(e instanceof Error ? e.message : String(e));
    } finally {
      setBalanceSaving(false);
    }
  };
  const deleteBalanceCheckpoint = async (id?: string) => {
    if (!id) return;
    try {
      await request("/balance-checkpoints/" + id, "DELETE");
      setSnackbar("Balance entry removed");
      await load();
    } catch (e) {
      setBalanceError(e instanceof Error ? e.message : String(e));
    }
  };
  // Jump to Transactions pre-filtered (used by the balance explainer).
  const openTransactionsFiltered = (searchText: string, kind: string, match: (r: Entry) => boolean) => {
    const matches = records.filter(match).sort((a, b) => b.date.localeCompare(a.date));
    pendingRecordFilter.current = { search: searchText, kind };
    if (matches.length) setMonth(matches[0].date.slice(0, 7));
    setPage("Transactions");
    setBalanceExplainerOpen(false);
    // Same page + month: the reset effect won't run, apply directly.
    setSearch(searchText);
    setFilterKind(kind);
    setFilterCategory("All");
    setDateFrom("");
    setDateTo("");
  };
  const previousMonth = dayjs(`${month}-01`)
    .subtract(1, "month")
    .format("YYYY-MM");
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
    const pending = pendingRecordFilter.current;
    pendingRecordFilter.current = null;
    setSearch(pending?.search ?? "");
    setFilterCategory("All");
    setFilterKind(pending?.kind ?? "All");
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
    const monthSummary = summarizeMonth(records, key, periodMode);
    return {
      month: m.format("MMM"),
      Income: monthSummary.availableIncome,
      Spending: Math.max(0, monthSummary.spending),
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
  const learnCategories = async (
    rules: { label: string; category: string; kind: string }[],
  ) => {
    const valid = rules.filter((rule) => rule.label?.trim() && rule.category?.trim() && rule.kind);
    for (let start = 0; start < valid.length; start += 200) {
      // Learning must never block or fail the action that triggered it.
      await api("/categorize/learn", "POST", { rules: valid.slice(start, start + 200) }).catch(
        () => undefined,
      );
    }
  };
  const catAllCandidates = records.filter((r) => categorisableKinds.includes(r.kind));
  const catReviewCandidates = catAllCandidates.filter((r) =>
    reviewCategories.has((r.category || "").trim()),
  );
  // Default scope is every transaction; "review" narrows to uncategorised ones.
  const catCandidates = catScope === "all" ? catAllCandidates : catReviewCandidates;
  const catUniqueEstimate = groupCategorizeCandidates(catCandidates).length;
  const catBatchEstimate = Math.max(1, Math.ceil(catUniqueEstimate / CAT_BATCH_SIZE));
  const openCategorise = () => {
    setCatConsent(false);
    setCatScope("all");
    setCatError("");
    setCatProgress("");
    setCatPreview(null);
    setCatAlreadyCorrect(0);
    setCatMissing(0);
    setCatChecked(0);
    setCatTotalCount(0);
    setCatUniqueChecked(0);
    setCatUniqueTotal(0);
    setCatRemaining([]);
    setCatShowAllPreview(false);
    setCatOpen(true);
  };
  // Bulk categorisation at backlog scale: dedupe repeated merchants first
  // (847 review rows collapse to far fewer unique items), then send small
  // batches of 25 unique items, 2 at a time. A timed-out/failed batch is
  // retried once, then split in half and retried; only rows that still
  // fail are left as "remaining" — partial suggestions stay applicable and
  // can be continued in this same dialog.
  const generateCategorisation = async (overrideCandidates?: Entry[], append = false) => {
    const candidates = overrideCandidates ?? catCandidates;
    if (!candidates.length || !catConsent || catLoading) return;
    const groups = groupCategorizeCandidates(candidates);
    const batches = chunkGroups(groups);
    const baseChecked = append ? catChecked : 0;
    const baseUniqueChecked = append ? catUniqueChecked : 0;
    const total = baseChecked + candidates.length;
    const uniqueTotal = baseUniqueChecked + groups.length;
    const previewRows: CategorizePreviewRow[] =
      append && catPreview ? [...catPreview] : [];
    let alreadyCorrect = append ? catAlreadyCorrect : 0;
    let missing = append ? catMissing : 0;
    const remainingRows: Entry[] = [];
    const failures: string[] = [];
    let fatal = false;
    const counters = { checked: 0, uniqueChecked: 0, batchesDone: 0 };
    const publishProgress = () => {
      setCatChecked(baseChecked + counters.checked);
      setCatUniqueChecked(baseUniqueChecked + counters.uniqueChecked);
      setCatPreview([...previewRows]);
      setCatAlreadyCorrect(alreadyCorrect);
      setCatMissing(missing);
      setCatProgress(
        `Checked ${baseChecked + counters.checked}/${total} transactions · ` +
          `${baseUniqueChecked + counters.uniqueChecked}/${uniqueTotal} unique merchants · ` +
          `batch ${Math.min(counters.batchesDone + 1, batches.length)}/${batches.length}…`,
      );
    };
    const processBatch = async (batch: CategorizeGroup[], attempt: number): Promise<void> => {
      if (fatal) {
        remainingRows.push(...batch.flatMap((group) => group.rows));
        return;
      }
      try {
        const data = await request("/categorize/ai", "POST", {
          consent: true,
          transactions: batch.map((group) => ({
            id: group.representative.id,
            label: group.representative.label,
            amount: Number(group.representative.amount) || 0,
            date: group.representative.date,
            kind: group.representative.kind,
            currentCategory: group.representative.category || "",
          })),
        });
        const resultByIndex = new Map<number, CategorizeResult>();
        for (const result of (data.results || []) as CategorizeResult[])
          resultByIndex.set(Number(result.index), result);
        batch.forEach((group, batchIndex) => {
          const result = resultByIndex.get(batchIndex);
          if (!result) {
            missing += group.rows.length;
            remainingRows.push(...group.rows);
            return;
          }
          counters.checked += group.rows.length;
          counters.uniqueChecked += 1;
          const confidence = Number(result.confidence) || 0;
          for (const record of group.rows) {
            const kindChanged =
              !!result.kindChanged && !!result.kind && result.kind !== record.kind;
            if (result.category === record.category && !kindChanged) {
              alreadyCorrect += 1;
              continue;
            }
            previewRows.push({
              record,
              category: result.category,
              kind: kindChanged ? result.kind : record.kind,
              kindChanged,
              confidence,
              reason:
                (result.reason || "") +
                (group.rows.length > 1 ? ` (same merchant ×${group.rows.length})` : ""),
              source: result.source === "learned" ? "learned" : "ai",
              selected: result.source === "learned" || confidence >= 0.6,
            });
          }
        });
      } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        if (isFatalCategorizeError(detail)) {
          // Bad key / quota exhausted: splitting cannot help, stop here
          // and keep everything checked so far.
          fatal = true;
          failures.push(detail);
          remainingRows.push(...batch.flatMap((group) => group.rows));
          return;
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 700));
          return processBatch(batch, 1);
        }
        if (batch.length > 1) {
          for (const half of splitBatch(batch)) await processBatch(half, 0);
          return;
        }
        failures.push(detail);
        remainingRows.push(...batch.flatMap((group) => group.rows));
      }
    };
    try {
      setCatLoading(true);
      setCatError("");
      if (!append) {
        setCatPreview(null);
        setCatAlreadyCorrect(0);
        setCatMissing(0);
        setCatShowAllPreview(false);
      }
      setCatRemaining([]);
      setCatTotalCount(total);
      setCatUniqueTotal(uniqueTotal);
      setCatChecked(baseChecked);
      setCatUniqueChecked(baseUniqueChecked);
      publishProgress();
      let nextBatch = 0;
      const worker = async () => {
        while (nextBatch < batches.length) {
          const batch = batches[nextBatch];
          nextBatch += 1;
          await processBatch(batch, 0);
          counters.batchesDone += 1;
          publishProgress();
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(CAT_CONCURRENCY, batches.length) }, () => worker()),
      );
      setCatRemaining(remainingRows);
      setCatPreview([...previewRows]);
      setCatAlreadyCorrect(alreadyCorrect);
      setCatMissing(missing);
      if (failures.length) {
        setCatError(
          `${failures[0]} ${baseChecked + counters.checked} of ${total} transactions were checked` +
            (remainingRows.length
              ? `; ${remainingRows.length} still remain. Apply the suggestions below, then use “Continue with remaining” to finish the rest.`
              : "; the suggestions below can still be applied."),
        );
      }
    } finally {
      setCatLoading(false);
      setCatProgress("");
    }
  };
  const applyCategorisation = async () => {
    const selected = (catPreview || []).filter((row) => row.selected);
    if (!selected.length || catApplying) return;
    let applied = 0;
    let failed = 0;
    const appliedIds = new Set<string>();
    const appliedRules: { label: string; category: string; kind: string }[] = [];
    try {
      setCatApplying(true);
      setCatError("");
      for (let index = 0; index < selected.length; index += 1) {
        const row = selected[index];
        setCatProgress(`Applying ${index + 1}/${selected.length}…`);
        try {
          await request("/records/" + row.record.id, "PUT", {
            ...row.record,
            category: row.category,
            kind: row.kind,
          });
          applied += 1;
          if (row.record.id) appliedIds.add(row.record.id);
          appliedRules.push({ label: row.record.label, category: row.category, kind: row.kind });
        } catch {
          failed += 1;
        }
      }
      await learnCategories(appliedRules);
      await load();
      if (applied > 0)
        setSnackbar(`Categorised ${applied} transaction${applied === 1 ? "" : "s"}`);
      if (failed > 0) {
        // Keep the dialog open with only the failed rows so they can be retried.
        setCatPreview((rows) => (rows || []).filter((row) => !row.record.id || !appliedIds.has(row.record.id)));
        setCatError(
          `${failed} transaction${failed === 1 ? "" : "s"} could not be updated and ${failed === 1 ? "is" : "are"} still shown below. The rest were applied.`,
        );
      } else if (catRemaining.length > 0) {
        // Partial run: stay in the dialog so the rest can be continued
        // without reopening; applied rows leave the preview.
        setCatPreview((rows) => (rows || []).filter((row) => !row.record.id || !appliedIds.has(row.record.id)));
        setCatError("");
      } else {
        setCatOpen(false);
      }
    } finally {
      setCatApplying(false);
      setCatProgress("");
    }
  };
  const suggestCategoryForEdit = async () => {
    if (!edit || !edit.label.trim() || !suggestConsent || suggestLoading) return;
    try {
      setSuggestLoading(true);
      setSuggestError("");
      setSuggestInfo(null);
      const data = await request("/categorize/ai", "POST", {
        consent: true,
        transactions: [
          {
            id: edit.id,
            label: edit.label.trim(),
            amount: Number(edit.amount) || 0,
            date: edit.date,
            kind: edit.kind,
            currentCategory: edit.category || "",
          },
        ],
      });
      const result = (data.results || [])[0] as CategorizeResult | undefined;
      if (!result) throw Error("AI did not return a category suggestion.");
      setEdit((current) =>
        current
          ? {
              ...current,
              category: result.category,
              kind: result.kindChanged && result.kind ? result.kind : current.kind,
            }
          : current,
      );
      setSuggestInfo({
        confidence: Number(result.confidence) || 0,
        reason: result.reason || "",
        source: result.source === "learned" ? "learned" : "ai",
        category: result.category,
      });
    } catch (e) {
      setSuggestError(e instanceof Error ? e.message : String(e));
    } finally {
      setSuggestLoading(false);
    }
  };
  // A suggestion belongs to one description; clear it when the dialog moves on.
  useEffect(() => {
    setSuggestError("");
    setSuggestInfo(null);
  }, [edit?.id, edit?.label]);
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
    const savedEdit = edit;
    const original = savedEdit.id ? records.find((r) => r.id === savedEdit.id) : undefined;
    try {
      setSaveLoading(true);
      setError("");
      await request(
        "/records" + (savedEdit.id ? "/" + savedEdit.id : ""),
        savedEdit.id ? "PUT" : "POST",
        savedEdit,
      );
      if (
        categorisableKinds.includes(savedEdit.kind) &&
        savedEdit.label.trim() &&
        savedEdit.category.trim() &&
        (!savedEdit.id || !original || original.category !== savedEdit.category)
      ) {
        // Fire-and-forget: never block or fail the save.
        void learnCategories([
          { label: savedEdit.label, category: savedEdit.category, kind: savedEdit.kind },
        ]);
      }
      setEdit(null);
      setError("");
      setSnackbar(savedEdit.id ? "Record updated" : "Record added");
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaveLoading(false);
    }
  };

  const handleVoiceCommand = (command: VoiceCommand) => {
    setVoiceOpen(false);
    if (command.action === "record") {
      setVoicePreview({
        transcript: command.transcript,
        uncertain: command.uncertain,
        notes: command.notes,
      });
      setEdit({ ...empty(command.draft.kind), ...command.draft });
      setSnackbar("Voice draft ready — check the highlighted fields, then save");
    } else if (command.action === "navigate") {
      setPage(command.page);
      setSnackbar(`Opened ${command.page}`);
    } else if (command.action === "search") {
      pendingRecordFilter.current = { search: command.query, kind: "All" };
      setSearch(command.query);
      setFilterKind("All");
      setPage("Transactions");
      setSnackbar(`Searching transactions for “${command.query}”`);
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
        component="main"
        sx={{
          minHeight: "100dvh",
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          overflowX: "hidden",
          bgcolor: "background.default",
        }}
      >
        <AuthBrandPanel />
        <Box
          component="section"
          aria-label={resetToken ? "Reset your password" : register ? "Create your FinTrack AI account" : "Sign in to FinTrack AI"}
          sx={{
            position: { xs: "relative", md: "sticky" },
            top: { md: 0 },
            alignSelf: { md: "flex-start" },
            flex: { xs: 1, md: "0 0 45%" },
            height: { md: "100dvh" },
            minHeight: { xs: "auto", md: "100dvh" },
            overflowY: { md: "auto" },
            display: "grid",
            placeItems: "center",
            px: { xs: 2.5, sm: 5, lg: 7 },
            py: { xs: 4, sm: 5, md: 6 },
            overflow: "hidden",
            background: (theme) =>
              theme.palette.mode === "dark"
                ? "radial-gradient(560px 380px at 100% 0%,rgba(212,167,44,.16),transparent 62%),radial-gradient(620px 460px at 0% 110%,rgba(14,165,164,.18),transparent 62%),linear-gradient(155deg,#071827,#06121f 58%,#07231f)"
                : "radial-gradient(560px 380px at 100% 0%,rgba(212,167,44,.22),transparent 62%),radial-gradient(620px 460px at 0% 110%,rgba(14,165,164,.16),transparent 62%),linear-gradient(155deg,#fffaf0,#f4f1e9 55%,#e9f2ee)",
          }}
        >
          <IconButton
            aria-label={mode === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            onClick={toggleMode}
            sx={{
              position: "absolute",
              top: { xs: 14, md: 22 },
              right: { xs: 14, md: 22 },
              width: 46,
              height: 46,
              color: "text.primary",
              bgcolor: (theme) => theme.palette.mode === "dark" ? "rgba(255,255,255,.07)" : "rgba(255,255,255,.72)",
              border: "1px solid",
              borderColor: "divider",
              backdropFilter: "blur(12px)",
              "&:hover": { bgcolor: "action.hover", transform: "translateY(-1px)" },
            }}
          >
            {mode === "dark" ? <LightModeIcon /> : <DarkModeIcon />}
          </IconButton>

          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              if (resetToken) void handleResetPassword();
              else void login();
            }}
            sx={{
              width: "100%",
              maxWidth: 470,
              p: { xs: 3, sm: 4.5 },
              borderRadius: { xs: 4, sm: 6 },
              bgcolor: (theme) => theme.palette.mode === "dark" ? "rgba(12,33,51,.82)" : "rgba(255,253,248,.88)",
              border: "1px solid",
              borderColor: "divider",
              boxShadow: (theme) => theme.palette.mode === "dark" ? "0 34px 80px rgba(0,0,0,.44),inset 0 1px 0 rgba(255,255,255,.08)" : "0 34px 80px rgba(10,36,54,.16),inset 0 1px 0 rgba(255,255,255,.95)",
              backdropFilter: "blur(18px)",
              animation: "ftFadeUp .65s cubic-bezier(.22,.8,.32,1) both",
            }}
          >
            <Stack spacing={2.4}>
              <Box>
                <Typography
                  component="h2"
                  sx={{ fontFamily: "Sora, Inter, sans-serif", fontSize: { xs: 29, sm: 34 }, lineHeight: 1.12, fontWeight: 850, letterSpacing: "-.035em" }}
                >
                  {resetToken ? "Set a new password" : register ? "Start your money story" : "Welcome back"}
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 1, lineHeight: 1.65 }}>
                  {resetToken
                    ? "Choose a strong new password for your FinTrack AI account."
                    : register
                      ? "Create your account and let AI bring calm clarity to every transaction."
                      : "Sign in to see your budgets, spending and AI insights in one place."}
                </Typography>
              </Box>

              {!resetToken && (
                <Box
                  role="tablist"
                  aria-label="Choose sign in or create account"
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: .6,
                    p: .6,
                    borderRadius: 999,
                    bgcolor: (theme) => theme.palette.mode === "dark" ? "rgba(255,255,255,.065)" : "rgba(10,36,54,.065)",
                    border: "1px solid",
                    borderColor: "divider",
                  }}
                >
                  {[
                    { label: "Sign in", active: !register, value: false },
                    { label: "Create account", active: register, value: true },
                  ].map((tab) => (
                    <Button
                      key={tab.label}
                      type="button"
                      role="tab"
                      aria-selected={tab.active}
                      onClick={() => setRegister(tab.value)}
                      sx={{
                        minHeight: 46,
                        borderRadius: 999,
                        color: tab.active ? "#fff" : "text.secondary",
                        background: tab.active ? GRADIENT : "transparent",
                        boxShadow: tab.active ? "0 10px 24px rgba(11,143,110,.32)" : "none",
                        "&:hover": { background: tab.active ? GRADIENT_DARK : "action.hover" },
                      }}
                    >
                      {tab.label}
                    </Button>
                  ))}
                </Box>
              )}

              {error && <Alert severity="error" role="alert" onClose={() => setError("")}>{error}</Alert>}
              {authMessage && <Alert severity="success" role="status" onClose={() => setAuthMessage("")}>{authMessage}</Alert>}

              {!resetToken && (
                <TextField
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  size="medium"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <EmailOutlinedIcon color="action" />
                      </InputAdornment>
                    ),
                  }}
                  sx={{ "& .MuiOutlinedInput-root": { minHeight: 58, borderRadius: 4 } }}
                />
              )}
              <TextField
                label={resetToken ? "New password (12+ characters)" : "Password (12+ characters)"}
                type={showPassword ? "text" : "password"}
                autoComplete={register || resetToken ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                size="medium"
                helperText="Use at least 12 characters."
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockOutlinedIcon color="action" />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((value) => !value)}
                        edge="end"
                        sx={{ width: 44, height: 44 }}
                      >
                        {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={{ "& .MuiOutlinedInput-root": { minHeight: 58, borderRadius: 4 } }}
              />

              {!resetToken && (
                <Box sx={{ display: "flex", justifyContent: "flex-end", mt: -1 }}>
                  <Button
                    type="button"
                    variant="text"
                    onClick={() => void handleForgotPassword()}
                    disabled={forgotLoading || !email.trim()}
                    startIcon={forgotLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={{ minHeight: 44, px: 1.5 }}
                  >
                    {forgotLoading ? "Sending…" : "Forgot password?"}
                  </Button>
                </Box>
              )}

              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={
                  resetToken
                    ? resetLoading || password.length < 12
                    : authLoading || !email.trim() || password.length < 12
                }
                startIcon={
                  (resetToken ? resetLoading : authLoading)
                    ? <CircularProgress size={19} color="inherit" />
                    : undefined
                }
                endIcon={
                  !(resetToken ? resetLoading : authLoading)
                    ? <ArrowForwardIcon />
                    : undefined
                }
                sx={{ minHeight: 56, borderRadius: 4, fontSize: 16 }}
              >
                {resetToken
                  ? resetLoading ? "Resetting…" : "Reset password"
                  : authLoading ? "Please wait…" : register ? "Create account" : "Sign in"}
              </Button>

              {!resetToken && (
                <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center" }}>
                  {register ? "Already registered? " : "New to FinTrack AI? "}
                  <Button
                    type="button"
                    variant="text"
                    onClick={() => setRegister(!register)}
                    sx={{ minHeight: 44, px: .75, verticalAlign: "baseline", fontWeight: 850 }}
                  >
                    {register ? "Sign in" : "Create an account"}
                  </Button>
                </Typography>
              )}

              <Divider />
              <Stack direction="row" spacing={1.2} alignItems="center" justifyContent="center">
                <ShieldOutlinedIcon color="primary" sx={{ fontSize: 20 }} />
                <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.5 }}>
                  Private to your account. AI features ask for consent before analysing your data.
                </Typography>
              </Stack>
            </Stack>
          </Box>
        </Box>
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
          background: "radial-gradient(420px 260px at 110% -5%,rgba(212,167,44,.28),transparent 60%),radial-gradient(460px 340px at -20% 108%,rgba(14,165,164,.35),transparent 60%),linear-gradient(185deg,#081c2e 0%,#0a2436 45%,#07332b 100%)",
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
<LogoMark size={44} />
          <Box>
            <Typography variant="h6" sx={{ color: "#fff" }}>FinTrack <Box component="span" sx={{ background: "linear-gradient(100deg,#6ee7c8,#e9c46a)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>AI</Box></Typography>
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
            sx={{ width: 36, height: 36, background: GRADIENT, color: "#fff", fontSize: 13, fontWeight: 800, boxShadow: "0 8px 18px rgba(11,143,110,.45)" }}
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
          background: "linear-gradient(115deg,#081c2e,#0b4f43)",
          color: "white",
          boxShadow: "0 14px 34px rgba(4,18,30,.35)",
          position: "sticky",
          top: 0,
          zIndex: 1100,
          flexShrink: 0,
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <LogoMark size={36} />
          <Typography fontWeight={800} sx={{ fontFamily: "Sora, Inter, sans-serif" }}>FinTrack <Box component="span" sx={{ background: "linear-gradient(100deg,#6ee7c8,#e9c46a)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>AI</Box></Typography>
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
        PaperProps={{ sx: { width: "min(84vw, 300px)", background: "radial-gradient(420px 260px at 110% -5%,rgba(212,167,44,.28),transparent 60%),linear-gradient(185deg,#081c2e,#07332b)", color: "white", p: 2, display: "flex", flexDirection: "column", borderRadius: "0 26px 26px 0" } }}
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
          <Avatar sx={{ width: 36, height: 36, background: GRADIENT, color: "#fff", fontSize: 13, fontWeight: 800, boxShadow: "0 8px 18px rgba(11,143,110,.45)" }}>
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
            <Typography variant="h4" sx={{ background: mode === "dark" ? "linear-gradient(100deg,#eef6f3,#6ee7c8 60%,#e9c46a)" : "linear-gradient(100deg,#0a2436,#076b52 60%,#b98a1f)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", width: "fit-content" }}>{page}</Typography>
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
                      boxShadow: "0 10px 26px rgba(4,18,30,.12)",
                      "&:hover": { boxShadow: "0 14px 30px rgba(4,18,30,.16)" },
                      "&.Mui-focused": {
                        boxShadow: "0 0 0 4px rgba(11,143,110,.18)",
                      },
                    },
                    "& input": { fontWeight: 700, color: "primary.dark" },
                  },
                },
              }}
            />
            <ToggleButtonGroup
              size="small"
              exclusive
              value={periodMode}
              onChange={(_, next) => changePeriodMode(next)}
              aria-label="Month period: salary cycle or calendar month"
              sx={{
                flexShrink: 0,
                bgcolor: "background.paper",
                borderRadius: 3,
                boxShadow: "0 10px 26px rgba(4,18,30,.12)",
                "& .MuiToggleButton-root": { px: 1.25, py: 0.85, fontWeight: 700, textTransform: "none" },
              }}
            >
              <ToggleButton value="salary-cycle">Salary cycle</ToggleButton>
              <ToggleButton value="calendar">Calendar</ToggleButton>
            </ToggleButtonGroup>
            <Button
              variant="outlined"
              startIcon={<MicIcon />}
              onClick={() => setVoiceOpen(true)}
              sx={{ display: { xs: "none", sm: "inline-flex" }, flexShrink: 0 }}
            >
              Voice
            </Button>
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
                border: "1px solid", borderColor: "divider",
                boxShadow: "0 10px 26px rgba(4,18,30,.12)",
                "&:hover": { bgcolor: "action.hover", borderColor: "primary.main" },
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
                background: INK_GRADIENT,
                border: "1px solid rgba(212,167,44,.35)",
                boxShadow: "0 34px 70px rgba(4,18,30,.38)",
                "&::after": {
                  content: '""',
                  position: "absolute",
                  width: 340,
                  height: 340,
                  borderRadius: "50%",
                  right: -120,
                  top: -170,
                  border: "1px solid rgba(233,196,106,.4)",
                  boxShadow: "0 0 0 42px rgba(233,196,106,.06),0 0 0 96px rgba(14,165,164,.06)",
                  pointerEvents: "none",
                },
                position: "relative",
              }}
            >
              <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ sm: "center" }} spacing={2}>
                  <Box>
                    <Chip label="LIVE MONEY PULSE" size="small" color="secondary" sx={{ mb: 1.25, fontWeight: 800 }} />
                    <Typography variant="h4" sx={{ color: "#fff", position: "relative", zIndex: 1 }}>A calmer view of your money.</Typography>
                    <Typography sx={{ mt: 0.75, color: "rgba(238,246,243,.78)", position: "relative", zIndex: 1 }}>
                      {periodLabel} — monthly flow, not your bank balance. Built from {filtered.length} recorded transactions.
                      {periodFallbackNote ? ` ${periodFallbackNote}` : ""}
                    </Typography>
                  </Box>
                  <Box sx={{ textAlign: { sm: "right" } }}>
                    <Typography variant="body2" sx={{ color: "rgba(238,246,243,.7)", letterSpacing: ".08em", textTransform: "uppercase", fontSize: 11, fontWeight: 800 }}>Net cash flow</Typography>
                    <Typography variant="h4" sx={{ color: "#f2d488", position: "relative", zIndex: 1 }}>
                      {money(summary.netCashFlow)}
                    </Typography>
                    <Typography variant="body2" sx={{ color: "rgba(238,246,243,.7)" }}>Available + borrowed + transfers in − spending − repayments − transfers out</Typography>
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
              <StatCard
                label="Available income"
                value={summary.availableIncome}
                hint={
                  summary.salary
                    ? `Salary ${money(summary.salaryAmount)} credited ${formatDate(summary.salary.date)} · Other credits ${money(summary.otherIncome + summary.otherCredits)}`
                    : `No salary credit found · Other credits ${money(summary.otherIncome + summary.otherCredits)}`
                }
              />
              <StatCard
                label="Borrowed funds"
                value={summary.borrowed}
                hint="Loans taken in this period — not counted as income"
              />
              <StatCard
                label="Direct spending"
                value={spending}
                warm
                hint={
                  (summary.refunds > 0 ? `Expenses minus ${money(summary.refunds)} refunds` : "All expenses in this period") +
                  (budget > 0 ? ` · ${Math.round(summary.budgetUsedPct ?? 0)}% of ${money(budget)} budget used` : "")
                }
              />
              <StatCard
                label="Card repayments"
                value={repayments}
                warm
                hint="Card/loan payments, separate from spending"
              />
              <StatCard
                label="Net cash flow"
                value={summary.netCashFlow}
                hint={`Available + borrowed ${money(summary.borrowed)} + transfers in ${money(summary.transfersIn)} − spending − repayments − transfers out ${money(summary.transfersOut)}`}
              />
              <StatCard
                label="Budget remaining"
                value={summary.budgetRemaining === null ? "No budget yet" : summary.budgetRemaining}
                hint={
                  summary.budgetRemaining === null
                    ? "No budget created for this month yet"
                    : `${Math.round(summary.budgetUsedPct ?? 0)}% of ${money(budget)} budget used${summary.budgetRemaining < 0 ? " · over budget" : " · left to spend"}`
                }
                actionLabel={summary.budgetRemaining === null ? "Create budget with AI" : undefined}
                onAction={summary.budgetRemaining === null ? () => { setPage("Budgets"); openAiBudget(); } : undefined}
              />
            </Box>
            <Card
              sx={{
                overflow: "hidden",
                border: "1px solid rgba(212,167,44,.45)",
                boxShadow: "0 24px 52px rgba(4,18,30,.20)",
              }}
            >
              <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <Stack
                  direction={{ xs: "column", md: "row" }}
                  justifyContent="space-between"
                  alignItems={{ md: "flex-start" }}
                  spacing={2}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      <AccountBalanceWalletIcon color="primary" />
                      <Typography variant="h6">Actual balance vs recorded transactions</Typography>
                      <Chip label="Reality check" size="small" color="secondary" sx={{ fontWeight: 800 }} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, maxWidth: 720 }}>
                      The cards above cover the {periodLabel} — money in and out
                      during that period, <strong>not your bank balance</strong>. The reconciliation
                      below deliberately uses calendar-month transaction dates instead, so it can be
                      compared with your bank statement. Your balance is your
                      opening balance plus every credit minus every debit across all months. Enter the
                      balance your bank shows and FinTrack will compare it with what your recorded
                      transactions estimate.
                    </Typography>
                  </Box>
                  <Button variant="outlined" onClick={() => setBalanceExplainerOpen(true)}>
                    Why doesn&apos;t this match my bank?
                  </Button>
                </Stack>

                <Box
                  sx={{
                    mt: 2.5,
                    p: { xs: 2, md: 2.5 },
                    borderRadius: 3,
                    border: "1px solid",
                    borderColor: "divider",
                    bgcolor: "action.hover",
                  }}
                >
                  <Typography variant="subtitle1" sx={{ fontWeight: 850 }}>
                    {dayjs(`${month}-01`).format("MMMM YYYY")} reconciliation — should add up to your
                    bank balance
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    Opening balance + every credit dated in {dayjs(`${month}-01`).format("MMMM")} −
                    every debit dated in {dayjs(`${month}-01`).format("MMMM")} (expenses, card
                    repayments, transfers out, cash) = expected closing balance. Compare it with the
                    balance your bank actually shows: the difference is what is missing, duplicated or
                    misclassified.
                  </Typography>
                  <Stack
                    direction={{ xs: "column", md: "row" }}
                    spacing={1}
                    alignItems={{ md: "center" }}
                    flexWrap="wrap"
                    useFlexGap
                    sx={{ mt: 2 }}
                  >
                    {[
                      {
                        label: `Opening balance (1 ${dayjs(`${month}-01`).format("MMM")})`,
                        value: monthReconciliation.opening
                          ? moneyExact(monthReconciliation.opening.amount)
                          : monthReconciliation.impliedOpening !== null
                            ? `${moneyExact(monthReconciliation.impliedOpening)} implied`
                            : "Not entered",
                        hint: monthReconciliation.opening
                          ? `Derived from saved balance ${moneyExact(monthReconciliation.opening.checkpointAmount)} on ${formatDate(monthReconciliation.opening.checkpointDate)} plus recorded flow to month start`
                          : monthReconciliation.impliedOpening !== null
                            ? "Worked backwards from your actual balance — enter the real opening balance to verify"
                            : "Enter it below from your statement",
                      },
                      {
                        label: "+ Credits in month",
                        value: moneyExact(monthReconciliation.credits),
                        hint: Object.entries(monthReconciliation.creditsByKind)
                          .map(([kind, total]) => `${kindLabel(kind)} ${money(total)}`)
                          .join(" · ") || "No credits recorded",
                      },
                      {
                        label: "− Debits in month",
                        value: moneyExact(monthReconciliation.debits),
                        hint: Object.entries(monthReconciliation.debitsByKind)
                          .map(([kind, total]) => `${kindLabel(kind)} ${money(total)}`)
                          .join(" · ") || "No debits recorded",
                      },
                      {
                        label: "= Expected closing balance",
                        value:
                          monthReconciliation.expectedAtActual !== null
                            ? moneyExact(monthReconciliation.expectedAtActual)
                            : monthReconciliation.expectedClosing !== null
                              ? moneyExact(monthReconciliation.expectedClosing)
                              : "Needs opening balance",
                        hint: monthReconciliation.actual
                          ? `Expected on ${formatDate(monthReconciliation.actual.date)}, the date of your actual balance`
                          : "At month end, from recorded transactions",
                      },
                      {
                        label: "Actual balance (bank)",
                        value: monthReconciliation.actual
                          ? moneyExact(monthReconciliation.actual.amount)
                          : "Not entered",
                        hint: monthReconciliation.actual
                          ? `As of ${formatDate(monthReconciliation.actual.date)}`
                          : "Enter it in the form below",
                      },
                      {
                        label: "Difference",
                        value:
                          monthReconciliation.difference !== null
                            ? moneyExact(monthReconciliation.difference)
                            : "—",
                        hint:
                          monthReconciliation.interpretation === "matched"
                            ? "Reconciled — records match the bank 🎉"
                            : monthReconciliation.interpretation === "actual-higher"
                              ? "Bank is higher: credits/opening money not recorded, or debits recorded that didn't leave this account"
                              : monthReconciliation.interpretation === "actual-lower"
                                ? "Bank is lower: spending/transfers/card payments not recorded, or credits recorded that aren't really this account's money"
                                : "Enter opening + actual balances to see the gap",
                      },
                    ].map((item) => (
                      <Box
                        key={item.label}
                        sx={{
                          flex: "1 1 150px",
                          minWidth: 150,
                          p: 1.5,
                          borderRadius: 2.5,
                          bgcolor: "background.paper",
                        }}
                      >
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                          {item.label}
                        </Typography>
                        <Typography variant="subtitle1" sx={{ fontWeight: 850, mt: 0.25 }}>
                          {item.value}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                          {item.hint}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                  {monthReconciliation.salaryFundingMonth?.source === "previous-month" && (
                    <Alert severity="info" sx={{ mt: 2 }}>
                      Salary note: your salary of {money(monthReconciliation.salaryFundingMonth.amount)}{" "}
                      credited on {formatDate(monthReconciliation.salaryFundingMonth.date)} counts as{" "}
                      {dayjs(`${month}-01`).format("MMMM")} available income for budgeting, but it was
                      already inside your opening balance on 1 {dayjs(`${month}-01`).format("MMM")} — so
                      this reconciliation does <strong>not</strong> count it again as a{" "}
                      {dayjs(`${month}-01`).format("MMMM")} credit. That avoids double-counting.
                      {monthReconciliation.salaryCreditedInMonth > 0 &&
                        ` Salary credited during ${dayjs(`${month}-01`).format("MMMM")} (${money(monthReconciliation.salaryCreditedInMonth)}) is a credit here and raises the closing balance, even though it funds next month's budget.`}
                    </Alert>
                  )}
                  {!monthReconciliation.opening && (
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      spacing={1.5}
                      alignItems={{ sm: "flex-start" }}
                      sx={{ mt: 2 }}
                    >
                      <TextField
                        label={`Opening balance on 1 ${dayjs(`${month}-01`).format("MMM YYYY")} (₹)`}
                        type="number"
                        value={openingAmount}
                        onChange={(e) => setOpeningAmount(e.target.value)}
                        inputProps={{ step: "0.01" }}
                        helperText="From your statement — balance at the start of the month"
                        sx={{ flex: 1 }}
                      />
                      <Button
                        variant="outlined"
                        size="large"
                        disabled={balanceSaving}
                        onClick={saveOpeningBalance}
                        sx={{ mt: { sm: 0.5 } }}
                      >
                        Save opening balance
                      </Button>
                    </Stack>
                  )}
                </Box>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
                    gap: 2,
                    mt: 2.5,
                  }}
                >
                  <Box sx={{ p: 2, borderRadius: 3, bgcolor: "action.hover" }}>
                    <Typography variant="body2" color="text.secondary">
                      Actual bank balance
                    </Typography>
                    <Typography variant="h5" sx={{ mt: 0.5, fontWeight: 850 }}>
                      {reconciliation.actual ? moneyExact(reconciliation.actual.amount) : "Not entered yet"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                      {reconciliation.actual
                        ? `As of ${formatDate(reconciliation.actual.date)}${reconciliation.actual.label ? ` · ${reconciliation.actual.label}` : ""}`
                        : "Add it below — or import a statement and use its closing balance."}
                    </Typography>
                  </Box>
                  <Box sx={{ p: 2, borderRadius: 3, bgcolor: "action.hover" }}>
                    <Typography variant="body2" color="text.secondary">
                      Estimated from transactions
                    </Typography>
                    <Typography variant="h5" sx={{ mt: 0.5, fontWeight: 850 }}>
                      {reconciliation.estimatedAtActual !== null
                        ? moneyExact(reconciliation.estimatedAtActual)
                        : moneyExact(allTime.netFlow)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                      {reconciliation.actual
                        ? reconciliation.anchor
                          ? `${moneyExact(reconciliation.anchor.amount)} on ${formatDate(reconciliation.anchor.date)} + ${moneyExact(reconciliation.flowNet)} recorded flow since`
                          : `Assumes ₹0 before your first recorded transaction (${allTime.firstDate ? formatDate(allTime.firstDate) : "—"}), plus all recorded flow up to ${formatDate(reconciliation.actual.date)}`
                        : `All recorded credits minus debits, assuming ₹0 before ${allTime.firstDate ? formatDate(allTime.firstDate) : "your first transaction"}`}
                    </Typography>
                  </Box>
                  <Box sx={{ p: 2, borderRadius: 3, bgcolor: "action.hover" }}>
                    <Typography variant="body2" color="text.secondary">
                      Difference (actual − estimated)
                    </Typography>
                    <Typography
                      variant="h5"
                      sx={{ mt: 0.5, fontWeight: 850 }}
                      color={
                        reconciliation.interpretation === "matched"
                          ? "success.main"
                          : reconciliation.difference !== null && reconciliation.difference < 0
                            ? "error.main"
                            : "text.primary"
                      }
                    >
                      {reconciliation.difference !== null ? moneyExact(reconciliation.difference) : "—"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                      {reconciliation.interpretation === "matched" &&
                        "Your records explain your balance. 🎉"}
                      {reconciliation.interpretation === "actual-higher" &&
                        "Your bank has more than your records explain — usually an opening balance from before your first import, or credits/accounts not recorded here."}
                      {reconciliation.interpretation === "actual-lower" &&
                        "Your bank has less than your records explain — usually spending, transfers out or card payments that aren't recorded, or credits recorded here that really belong elsewhere."}
                      {reconciliation.interpretation === "none" &&
                        "Enter your actual balance to see how close your records are."}
                    </Typography>
                  </Box>
                  <Box sx={{ p: 2, borderRadius: 3, bgcolor: "action.hover" }}>
                    <Typography variant="body2" color="text.secondary">
                      All-time recorded flow
                    </Typography>
                    <Typography variant="h5" sx={{ mt: 0.5, fontWeight: 850 }}>
                      {moneyExact(allTime.netFlow)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                      {moneyExact(allTime.totalCredits)} credits − {moneyExact(allTime.totalDebits)} debits
                      {" · "}
                      {allTime.transactionCount} transactions
                      {allTime.firstDate && allTime.lastDate
                        ? ` · ${formatDate(allTime.firstDate)} to ${formatDate(allTime.lastDate)}`
                        : ""}
                    </Typography>
                  </Box>
                </Box>

                {reconciliation.actual && reconciliation.flowAfterActual !== 0 && (
                  <Alert severity="info" sx={{ mt: 2 }}>
                    Since {formatDate(reconciliation.actual.date)} your recorded transactions add up to{" "}
                    {moneyExact(reconciliation.flowAfterActual)}, so your estimated balance now is{" "}
                    <strong>
                      {reconciliation.estimatedNow !== null ? moneyExact(reconciliation.estimatedNow) : "—"}
                    </strong>
                    . Update the actual balance whenever you check your bank to keep this honest.
                  </Alert>
                )}

                <Stack
                  direction={{ xs: "column", md: "row" }}
                  spacing={1.5}
                  alignItems={{ md: "flex-start" }}
                  sx={{ mt: 2.5 }}
                >
                  <TextField
                    label="Actual bank balance (₹)"
                    type="number"
                    value={balanceAmount}
                    onChange={(e) => setBalanceAmount(e.target.value)}
                    inputProps={{ step: "0.01" }}
                    helperText="Exactly what your bank app shows"
                    sx={{ flex: 1 }}
                  />
                  <TextField
                    label="As of date"
                    type="date"
                    value={balanceDate}
                    onChange={(e) => setBalanceDate(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ max: today() }}
                    sx={{ flex: 1 }}
                  />
                  <TextField
                    label="Note (optional)"
                    value={balanceLabel}
                    onChange={(e) => setBalanceLabel(e.target.value)}
                    placeholder="e.g. ICICI savings"
                    sx={{ flex: 1 }}
                  />
                  <Button
                    variant="contained"
                    size="large"
                    disabled={balanceSaving}
                    onClick={saveBalanceCheckpoint}
                    sx={{ mt: { md: 0.5 } }}
                  >
                    {balanceSaving ? "Saving…" : "Save actual balance"}
                  </Button>
                </Stack>
                {balanceError && (
                  <Alert severity="error" sx={{ mt: 1.5 }} onClose={() => setBalanceError("")}>
                    {balanceError}
                  </Alert>
                )}
                {balanceCheckpoints.length > 0 && (
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ alignSelf: "center" }}>
                      Saved balances:
                    </Typography>
                    {[...balanceCheckpoints].reverse().slice(0, 6).map((checkpoint) => (
                      <Chip
                        key={checkpoint.id}
                        label={`${moneyExact(Number(checkpoint.amount))} · ${formatDate(checkpoint.date)}${checkpoint.source === "statement" ? " · statement" : ""}`}
                        onDelete={() => deleteBalanceCheckpoint(checkpoint.id)}
                        variant="outlined"
                      />
                    ))}
                  </Stack>
                )}
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>
                  Tip: save your balance again after a few weeks. FinTrack then estimates from your
                  previous saved balance, so the difference shows only what changed since — the cleanest
                  way to spot missing transactions.
                </Typography>
              </CardContent>
            </Card>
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
                      <ChartTooltip formatter={(value) => money(Number(value))} contentStyle={chartTooltipStyle(mode)} cursor={{ fill: "rgba(14,164,122,.08)" }} />
                      <Legend />
                      <Area type="monotone" dataKey="Income" stroke="#0ea47a" fill="rgba(14,164,122,.28)" strokeWidth={2.5} />
                      <Area type="monotone" dataKey="Spending" stroke="#d4a72c" fill="rgba(212,167,44,.26)" strokeWidth={2.5} />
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
                      Track where this period’s money is going · {periodLabel}.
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
                            <stop offset="0%" stopColor="#e9c46a" />
                            <stop offset="100%" stopColor="#cdb271" />
                          </linearGradient>
                          <linearGradient id="spentGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#0b8f6e" />
                            <stop offset="100%" stopColor="#0ea5a4" />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="category" hide />
                        <YAxis axisLine={false} tickLine={false} />
                        <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="rgba(128,150,145,.28)" />
                        <ChartTooltip
                          formatter={(value) => money(Number(value))}
                          contentStyle={chartTooltipStyle(mode)}
                          cursor={{ fill: "rgba(14,164,122,.08)" }}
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
            periodLabel={periodLabel}
            chart={chart}
            summary={summary}
            onCreateBudget={() => { setPage("Budgets"); openAiBudget(); }}
          />
        ) : (
          <Stack spacing={3}>
          {page === "Budgets" && (
            <Card
              sx={{
                overflow: "hidden",
                background:
                  mode === "dark"
                    ? "radial-gradient(560px 260px at 92% -20%,rgba(212,167,44,.30),transparent 60%),linear-gradient(125deg,rgba(14,164,122,.32),rgba(10,36,54,.9) 62%)"
                    : "radial-gradient(560px 260px at 92% -20%,rgba(212,167,44,.38),transparent 60%),linear-gradient(125deg,#e7f6ef,#fff8e6 62%)",
                border: "1px solid rgba(212,167,44,.45)",
                boxShadow: "0 28px 58px rgba(4,18,30,.22)",
              }}
            >
              <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
                <Stack spacing={1.5}>
                  <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Avatar sx={{ background: GRADIENT, width: 46, height: 46, boxShadow: "0 12px 26px rgba(11,143,110,.45)" }}>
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
                          credited at the end of {previousMonthName} is what you spend in {monthName}. Every
                          transaction from {formatDate(salaryInfo.date)} onwards counts as {monthName} in
                          Salary cycle view. AI will plan your categories and savings within {money(salaryInfo.amount)}.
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
                    {page === "Savings goals" ? " (all time)" : ` · ${periodLabel}`}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {page === "Transactions" && (
                    <Button
                      variant="outlined"
                      startIcon={<AutoAwesomeIcon />}
                      onClick={openCategorise}
                    >
                      AI categorise
                    </Button>
                  )}
                  <Button
                    variant="outlined"
                    startIcon={<DownloadIcon />}
                    onClick={exportCsv}
                    disabled={!recordItems.length}
                  >
                    Export CSV
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<MicIcon />}
                    onClick={() => setVoiceOpen(true)}
                  >
                    {page === "Credit cards" ? "Add card by voice" : "Add by voice"}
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
                    endAdornment: (
                      <InputAdornment position="end">
                        <DictationButton
                          lang={voiceLang}
                          label="Dictate search"
                          onText={(text) => setSearch(text.replace(/\.$/, ""))}
                        />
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
        aria-label="Voice command"
        title="Voice command — add a transaction or card by speaking"
        onClick={() => setVoiceOpen(true)}
        sx={{
          position: "fixed",
          right: { xs: 16, md: 28 },
          bottom: { xs: 152, md: 96 },
          zIndex: 1200,
          color: "#fff",
          background: "linear-gradient(120deg,#0b8f6e 0%,#0ea5a4 52%,#d4a72c 130%)",
          boxShadow: "0 16px 36px rgba(11,143,110,.45)",
          "&:hover": { filter: "brightness(1.07)" },
        }}
      >
        <MicIcon />
      </Fab>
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
          borderRadius: "24px 24px 0 0",
          background: mode === "dark" ? "rgba(8,26,42,.88)" : "rgba(255,253,248,.9)",
          backdropFilter: "blur(18px)",
          borderTop: mode === "dark" ? "1px solid rgba(190,230,215,.16)" : "1px solid rgba(10,36,54,.10)",
          boxShadow: "0 -18px 44px rgba(4,18,30,.28)",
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

      <Dialog
        open={balanceExplainerOpen}
        onClose={() => setBalanceExplainerOpen(false)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Why doesn&apos;t this match my bank?</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography>
              The monthly cards show <strong>flow</strong> — money in and out during one month. Your
              bank balance is <strong>cumulative</strong>: opening balance + every credit − every
              debit across all months, for that one account. They only match when every transaction
              for the account is recorded exactly once, starting from a known opening balance.
            </Typography>
            <Typography variant="subtitle1" sx={{ fontWeight: 850 }}>
              The usual reasons for a gap — with your numbers
            </Typography>
            {[
              {
                title: "Opening balance before your first import",
                body: `Records start ${allTime.firstDate ? formatDate(allTime.firstDate) : "—"}. Money already in the account before that is invisible to FinTrack unless you save it as an opening/actual balance. This alone often explains a large positive difference.`,
              },
              {
                title: "Other accounts, cash and cards",
                body: "This reconciliation is for one bank account. Money in another account, cash in hand, wallets, or credit-card dues still to pay are not in that balance — but transactions recorded here may include them.",
              },
              {
                title: "Credit-card purchases vs repayments",
                body: "A card purchase doesn't leave your bank account until you repay the bill. If both the purchase (expense) and the repayment are recorded as bank debits, the estimate drops twice for one real debit. Record cash settlement once, or keep card purchases out of bank transactions.",
              },
              {
                title: "Transfers between your own accounts",
                body: `Recorded transfers in total ${moneyExact(allTime.transfersIn)} and transfers out ${moneyExact(allTime.transfersOut)} (all time). Moving money between your own accounts changes this account's balance but isn't income or spending — if only one side is recorded, the estimate drifts.`,
                action: allTime.transfersOut > 0 && (
                  <Button
                    size="small"
                    onClick={() =>
                      openTransactionsFiltered("", "transfer_out", (r) => r.kind === "transfer_out")
                    }
                  >
                    View transfers out
                  </Button>
                ),
              },
              {
                title: "Other credits that may not be income",
                body: `${moneyExact(allTime.otherCredits)} of credits are still classified as "other credits". Some may really be transfers from yourself, borrowed money or refunds — each changes what the balance should be. AI categorise can sort them.`,
                action: allTime.otherCredits > 0 && (
                  <Button
                    size="small"
                    onClick={() =>
                      openTransactionsFiltered("", "credit_review", (r) => r.kind === "credit_review")
                    }
                  >
                    View other credits
                  </Button>
                ),
              },
              {
                title: "Uncategorised / review transactions",
                body:
                  allTime.reviewCount > 0
                    ? `${allTime.reviewCount} transactions (${moneyExact(allTime.reviewAmount)}) are still in review placeholder categories. Their direction counts, but their real nature (transfer? refund? income?) may be wrong.`
                    : "None — every transaction has a real category. 🎉",
                action: allTime.reviewCount > 0 && (
                  <Button
                    size="small"
                    onClick={() =>
                      openTransactionsFiltered("review", "All", (r) =>
                        reviewCategories.has((r.category || "").trim()),
                      )
                    }
                  >
                    View review transactions
                  </Button>
                ),
              },
              {
                title: "Missing or duplicated imports",
                body: "A statement month never imported, rows skipped as duplicates that were actually separate payments, or the same statement imported under different descriptions all move the estimate away from reality. Re-importing is safe: exact duplicates are skipped.",
              },
              {
                title: "Salary timing",
                body: "Salary credited at the end of one month funds the next month's budget, but for balance it simply sits in the opening balance. The month reconciliation uses transaction dates, so it is never counted twice.",
              },
            ].map((item) => (
              <Box key={item.title}>
                <Typography sx={{ fontWeight: 800 }}>{item.title}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {item.body}
                </Typography>
                {item.action}
              </Box>
            ))}
            <Alert severity="info">
              All-time recorded flow is {moneyExact(allTime.totalCredits)} credits −{" "}
              {moneyExact(allTime.totalDebits)} debits = {moneyExact(allTime.netFlow)} across{" "}
              {allTime.transactionCount} transactions. Save your actual balance regularly: each new
              saved balance becomes the anchor, so the next difference only reflects what changed
              since — much easier to hunt down.
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button variant="contained" onClick={() => setBalanceExplainerOpen(false)}>
            Got it
          </Button>
        </DialogActions>
      </Dialog>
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
        open={catOpen}
        onClose={() => !catLoading && !catApplying && setCatOpen(false)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <AutoAwesomeIcon color="primary" />
            <span>AI categorise transactions</span>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography color="text.secondary">
              &quot;Recipient / merchant review&quot;, &quot;Credits / review&quot; and &quot;Transfers /
              review&quot; were placeholders the old rule-based system used when it couldn&apos;t identify a
              transaction. AI now assigns a proper category to each one — and, by default, re-checks every
              other transaction too, across all months (not just {monthName}) and all transaction types
              including income. You approve every change before anything is saved: transactions that already
              look correct are left untouched, and only changed rows can be applied.
            </Typography>
            <Alert severity="info" variant="outlined">
              {catAllCandidates.length} transaction{catAllCandidates.length === 1 ? "" : "s"} in total ·{" "}
              {catReviewCandidates.length} still in a review placeholder category.{" "}
              {catCandidates.length} will be checked with the scope below — repeated merchants are
              grouped, so that is about {catUniqueEstimate} unique item
              {catUniqueEstimate === 1 ? "" : "s"} in roughly {catBatchEstimate} small AI batch
              {catBatchEstimate === 1 ? "" : "es"}.
            </Alert>
            <RadioGroup
              aria-label="Categorisation scope"
              value={catScope}
              onChange={(e) => {
                setCatScope(e.target.value as "all" | "review");
                setCatPreview(null);
                setCatAlreadyCorrect(0);
                setCatMissing(0);
                setCatChecked(0);
                setCatTotalCount(0);
                setCatUniqueChecked(0);
                setCatUniqueTotal(0);
                setCatRemaining([]);
                setCatError("");
              }}
            >
              <FormControlLabel
                value="all"
                control={<Radio disabled={catLoading || catApplying} />}
                label={`All transactions (${catAllCandidates.length}) — recommended`}
              />
              <FormControlLabel
                value="review"
                control={<Radio disabled={catLoading || catApplying} />}
                label={`Only uncategorised / review ones (${catReviewCandidates.length})`}
              />
            </RadioGroup>
            <FormControlLabel
              control={
                <Checkbox
                  checked={catConsent}
                  disabled={catLoading || catApplying}
                  onChange={(e) => setCatConsent(e.target.checked)}
                />
              }
              label="I agree to send masked labels, amounts and dates for these transactions to Gemini AI for categorisation. Learned merchant rules are applied instantly without AI."
            />
            {catCandidates.length === 0 && (
              <Alert severity="warning" variant="outlined">
                No transactions to categorise in this scope{catScope === "review" ? " — switch to “All transactions” to re-check everything" : ""}.
              </Alert>
            )}
            {catError && <Alert severity="error">{catError}</Alert>}
            {catMissing > 0 && !catLoading && (
              <Alert severity="warning" variant="outlined">
                {catMissing} transaction{catMissing === 1 ? " was" : "s were"} not returned by the
                categorisation service and {catMissing === 1 ? "is" : "are"} unchanged — regenerate to try
                those again. No transaction is left in a review placeholder by a returned result.
              </Alert>
            )}
            {(catLoading || catApplying) && (
              <Stack spacing={1}>
                <LinearProgress
                  aria-label="Categorising transactions"
                  variant={catLoading && catTotalCount > 0 ? "determinate" : "indeterminate"}
                  value={catTotalCount > 0 ? Math.min(100, (catChecked / catTotalCount) * 100) : 0}
                />
                <Typography variant="body2" color="text.secondary" aria-live="polite">
                  {catProgress}
                </Typography>
              </Stack>
            )}
            {catTotalCount > 0 && !catLoading && (
              <Typography variant="body2" color="text.secondary" aria-live="polite">
                Checked {catChecked}/{catTotalCount} transactions · {catUniqueChecked}/
                {catUniqueTotal} unique merchants
                {catRemaining.length > 0
                  ? ` · ${catRemaining.length} remaining`
                  : " · all checked"}
              </Typography>
            )}
            {catRemaining.length > 0 && !catLoading && (
              <Alert severity="warning" variant="outlined">
                {catRemaining.length} transaction{catRemaining.length === 1 ? "" : "s"} could not
                be checked yet. Apply the suggestions below first if you like, then continue with the
                remaining ones — nothing already checked is sent again.
              </Alert>
            )}
            {catPreview !== null && !catLoading && (
              <>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, flex: 1, minWidth: 200 }}>
                    {catPreview.length} suggested change{catPreview.length === 1 ? "" : "s"} ·{" "}
                    {catAlreadyCorrect} already look{catAlreadyCorrect === 1 ? "s" : ""} correct
                  </Typography>
                  {catPreview.length > 0 && (
                    <>
                      <Button
                        size="small"
                        disabled={catApplying}
                        onClick={() =>
                          setCatPreview(catPreview.map((row) => ({ ...row, selected: true })))
                        }
                      >
                        Select all
                      </Button>
                      <Button
                        size="small"
                        disabled={catApplying}
                        onClick={() =>
                          setCatPreview(catPreview.map((row) => ({ ...row, selected: false })))
                        }
                      >
                        Select none
                      </Button>
                    </>
                  )}
                </Stack>
                {catPreview.length === 0 ? (
                  <Alert severity="success" variant="outlined">
                    No changes suggested — these transactions already look correctly categorised.
                  </Alert>
                ) : (
                  <Box sx={{ maxHeight: 420, overflowY: "auto", pr: 0.5 }}>
                    <Stack spacing={1}>
                      {(catShowAllPreview ? catPreview : catPreview.slice(0, 250)).map((row, index) => (
                        <Paper
                          key={row.record.id || index}
                          variant="outlined"
                          sx={{
                            p: 1.5,
                            ...(reviewCategories.has((row.record.category || "").trim())
                              ? { borderColor: "warning.main", bgcolor: "action.hover" }
                              : {}),
                          }}
                        >
                          <Stack direction="row" spacing={1} alignItems="flex-start">
                            <Checkbox
                              checked={row.selected}
                              disabled={catApplying}
                              inputProps={{
                                "aria-label": `Apply suggestion for ${row.record.label}`,
                              }}
                              onChange={(e) =>
                                setCatPreview(
                                  catPreview.map((item, i) =>
                                    i === index ? { ...item, selected: e.target.checked } : item,
                                  ),
                                )
                              }
                            />
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography fontWeight={700} sx={{ overflowWrap: "anywhere" }}>
                                {row.record.label}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {formatDate(row.record.date)} · {money(Number(row.record.amount))}
                              </Typography>
                              <Stack
                                direction="row"
                                spacing={0.75}
                                alignItems="center"
                                flexWrap="wrap"
                                useFlexGap
                                sx={{ mt: 0.5 }}
                              >
                                <Typography variant="body2">
                                  {row.record.category || "(empty)"} → <strong>{row.category}</strong>
                                </Typography>
                                {reviewCategories.has((row.record.category || "").trim()) && (
                                  <Chip
                                    size="small"
                                    color="warning"
                                    label="Leaving review bucket"
                                  />
                                )}
                                {row.kindChanged && (
                                  <Chip
                                    size="small"
                                    color="warning"
                                    variant="outlined"
                                    label={`${kindLabel(row.record.kind)} → ${kindLabel(row.kind)}`}
                                  />
                                )}
                                <Chip
                                  size="small"
                                  color={row.source === "learned" ? "success" : "primary"}
                                  variant="outlined"
                                  label={`${row.source === "learned" ? "Learned" : "AI"} · ${Math.round(row.confidence * 100)}%`}
                                />
                              </Stack>
                              {row.reason && (
                                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                                  {row.reason}
                                </Typography>
                              )}
                            </Box>
                          </Stack>
                        </Paper>
                      ))}
                    </Stack>
                  </Box>
                )}
                {!catShowAllPreview && catPreview.length > 250 && (
                  <Button size="small" onClick={() => setCatShowAllPreview(true)}>
                    Show all {catPreview.length} suggestions (showing first 250)
                  </Button>
                )}
                <Typography variant="caption" color="text.secondary">
                  Low-confidence suggestions (under 60%) start unticked — tick any you agree with before applying.
                </Typography>
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, flexWrap: "wrap", gap: 1 }}>
          <Button onClick={() => setCatOpen(false)} disabled={catLoading || catApplying}>
            Cancel
          </Button>
          <Button
            variant={catPreview === null ? "contained" : "outlined"}
            startIcon={catLoading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeIcon />}
            disabled={!catConsent || catCandidates.length === 0 || catLoading || catApplying}
            onClick={() => void generateCategorisation()}
          >
            {catLoading ? catProgress || "Categorising…" : catPreview === null ? "Categorise with Gemini AI" : "Regenerate"}
          </Button>
          {catRemaining.length > 0 && (
            <Button
              variant="contained"
              color="secondary"
              startIcon={catLoading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeIcon />}
              disabled={!catConsent || catLoading || catApplying}
              onClick={() => void generateCategorisation(catRemaining, true)}
            >
              Continue with remaining ({catRemaining.length})
            </Button>
          )}
          {catPreview !== null && catPreview.length > 0 && (
            <Button
              variant="contained"
              disabled={catApplying || catLoading || !catPreview.some((row) => row.selected)}
              startIcon={catApplying ? <CircularProgress size={16} color="inherit" /> : undefined}
              onClick={applyCategorisation}
            >
              {catApplying
                ? catProgress || "Applying…"
                : `Apply selected (${catPreview.filter((row) => row.selected).length})`}
            </Button>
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
              {voicePreview && (
                <Alert severity={voicePreview.uncertain.length ? "warning" : "success"}>
                  <Typography variant="body2">
                    Heard: “{voicePreview.transcript}”
                  </Typography>
                  <Typography variant="body2">
                    {voicePreview.uncertain.length
                      ? `Please check the highlighted field(s): ${voicePreview.uncertain.join(", ")}. Nothing is saved until you tap Save record.`
                      : "Check the details below, then tap Save record. Nothing is saved yet."}
                  </Typography>
                  {voicePreview.notes.map((note) => (
                    <Typography key={note} variant="caption" display="block">
                      {note}
                    </Typography>
                  ))}
                </Alert>
              )}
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
                error={!!voicePreview?.uncertain.includes("label")}
                helperText={
                  voicePreview?.uncertain.includes("label")
                    ? "Voice was unsure of the description — please check it."
                    : undefined
                }
                onChange={(e) => setEdit({ ...edit, label: e.target.value })}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <DictationButton
                        lang={voiceLang}
                        label="Dictate description"
                        onText={(text) =>
                          setEdit((current) =>
                            current
                              ? { ...current, label: text.replace(/\.$/, "") }
                              : current,
                          )
                        }
                      />
                    </InputAdornment>
                  ),
                }}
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
                    error={!!voicePreview?.uncertain.includes("category")}
                    helperText={
                      voicePreview?.uncertain.includes("category")
                        ? "Voice could not guess a category — pick one, or use Suggest category with AI below."
                        : "Custom categories are saved with the record and appear here next time."
                    }
                  />
                )}
              />
              {categorisableKinds.includes(edit.kind) && (
                <Stack spacing={1}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={suggestConsent}
                        onChange={(e) => {
                          setSuggestConsent(e.target.checked);
                          localStorage.setItem(
                            "fintrack-ai-categorise-consent",
                            String(e.target.checked),
                          );
                        }}
                      />
                    }
                    label="I agree to send the masked description, amount and date to Gemini AI for a category suggestion. Learned merchant rules are applied instantly without AI."
                  />
                  <Button
                    variant="outlined"
                    sx={{ alignSelf: "flex-start" }}
                    disabled={!suggestConsent || !edit.label.trim() || suggestLoading}
                    startIcon={
                      suggestLoading ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <AutoAwesomeIcon />
                      )
                    }
                    onClick={suggestCategoryForEdit}
                  >
                    {suggestLoading ? "Suggesting…" : "Suggest category with AI"}
                  </Button>
                  {!edit.label.trim() && (
                    <Typography variant="caption" color="text.secondary">
                      Enter a description first, then ask AI to suggest a category. You can always override it.
                    </Typography>
                  )}
                  {suggestError && <Alert severity="error">{suggestError}</Alert>}
                  {suggestInfo && (
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      <Chip
                        size="small"
                        color={suggestInfo.source === "learned" ? "success" : "primary"}
                        variant="outlined"
                        label={`${suggestInfo.source === "learned" ? "Learned" : "AI"} · ${Math.round(suggestInfo.confidence * 100)}%`}
                      />
                      <Typography variant="caption" color="text.secondary">
                        Suggested “{suggestInfo.category}”
                        {suggestInfo.reason ? ` — ${suggestInfo.reason}` : ""}. Edit the category above if you
                        disagree.
                      </Typography>
                    </Stack>
                  )}
                </Stack>
              )}
              <TextField
                label={edit.kind === "goal" ? "Target amount" : "Amount"}
                type="number"
                value={edit.amount}
                error={!!voicePreview?.uncertain.includes("amount")}
                helperText={
                  voicePreview?.uncertain.includes("amount")
                    ? "No amount was heard — type it here. Voice never guesses amounts."
                    : undefined
                }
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
      <VoiceCommandDialog
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        month={month}
        onCommand={handleVoiceCommand}
      />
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
