export interface ReportAttachment {
  id: string;
  name: string;
  path: string;
  size: number;
  mime: string;
}

export interface ReportCategoryRow {
  id: string;
  user_id: string;
  name: string;
  description: string;
  color: string;
  sort_order: number;
  created_at: string;
}

export interface ReportEntryRow {
  id: string;
  user_id: string;
  category_id: string | null;
  title: string;
  period_label: string;
  report_date: string; // YYYY-MM-DD
  summary: string;
  content: string;
  files: ReportAttachment[];
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export type ReportEntryFields = Pick<
  ReportEntryRow,
  "category_id" | "title" | "period_label" | "report_date" | "summary" | "content" | "files" | "pinned"
>;

export const REPORT_COLORS = [
  "#8b5cf6",
  "#06b6d4",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#3b82f6",
  "#ef4444",
  "#14b8a6",
  "#f97316",
  "#64748b",
];

export const STARTER_REPORT_CATEGORIES: Array<{
  name: string;
  description: string;
  color: string;
}> = [
  {
    name: "Social Media",
    description: "Weekly TikTok, Instagram, reach, engagement, and follower reports",
    color: "#ec4899",
  },
  {
    name: "Finance",
    description: "Monthly income, expenses, cash flow, and P&L summaries",
    color: "#10b981",
  },
  {
    name: "Payments",
    description: "Client invoices, collections, payroll, and payment receipts",
    color: "#f59e0b",
  },
  {
    name: "Projects",
    description: "Client delivery status, sprint recaps, and milestones",
    color: "#06b6d4",
  },
];

export function formatReportDate(isoDate: string): string {
  if (!isoDate) return "";
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isPdfAttachment(file: ReportAttachment): boolean {
  return (
    file.mime === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}

export function todayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}
