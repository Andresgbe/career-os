// Project Management module types.
// A lightweight tracker for personal/freelance software projects.
// These mirror the DB row (snake_case), same approach as the other modules.

import type { RichTableData } from "../../components/TableBlock";

export interface ProjectMilestone {
  id: string;
  title: string;
  done: boolean;
}

// A single piece of reference info attached to a project: a link, a
// credential pair, an uploaded image, or a free-form note. A
// "credential_group" is a user-made category in the Credenciales tab
// (label = name, value = color); credentials point at it via `category`.
export type ResourceType = "link" | "credential" | "credential_group" | "image" | "note";

export const RESOURCE_TYPES: { value: ResourceType; label: string }[] = [
  { value: "note", label: "Note" },
  { value: "link", label: "Link" },
  { value: "credential", label: "Credential" },
  { value: "image", label: "Image" },
];

export const RESOURCE_STYLE: Record<ResourceType, { color: string; bg: string }> = {
  note: { color: "text-emerald-400", bg: "bg-emerald-400/10" },
  link: { color: "text-blue-400", bg: "bg-blue-400/10" },
  credential: { color: "text-amber-400", bg: "bg-amber-400/10" },
  credential_group: { color: "text-amber-400", bg: "bg-amber-400/10" },
  image: { color: "text-purple-400", bg: "bg-purple-400/10" },
};

export interface ProjectResource {
  id: string;
  type: ResourceType;
  label: string;
  value: string; // URL for "link", text for "note"
  username: string; // "credential" only
  password: string; // "credential" only
  category?: string; // "credential" only — id of its credential_group, "" when none
  file_path: string; // "image" only — path inside the "project-files" bucket
}

export type ProjectStatus = "onboarding" | "active" | "review" | "paused" | "completed";

export const PROJECT_STAGES: Array<{
  id: ProjectStatus;
  label: string;
  dotColor: string;
  badgeClass: string;
}> = [
  { id: "onboarding", label: "Onboarding", dotColor: "#06b6d4", badgeClass: "bg-cyan-400/10 text-cyan-300 border-cyan-400/30" },
  { id: "active", label: "Active", dotColor: "#8b5cf6", badgeClass: "bg-primary/15 text-primary-hover border-primary/30" },
  { id: "review", label: "In Review", dotColor: "#f59e0b", badgeClass: "bg-amber-400/10 text-amber-300 border-amber-400/30" },
  { id: "paused", label: "Paused", dotColor: "#a1a1aa", badgeClass: "bg-surface-hover text-muted border-border" },
  { id: "completed", label: "Completed", dotColor: "#10b981", badgeClass: "bg-emerald-400/10 text-emerald-300 border-emerald-400/30" },
];

export type TaskPriority = "high" | "medium" | "low";

export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; dotColor: string; pillClass: string }
> = {
  high: { label: "High", dotColor: "#f87171", pillClass: "bg-red-500/15 text-red-400 border-red-500/30" },
  medium: { label: "Medium", dotColor: "#fbbf24", pillClass: "bg-amber-400/10 text-amber-300 border-amber-400/30" },
  low: { label: "Low", dotColor: "#a1a1aa", pillClass: "bg-surface-hover text-muted border-border" },
};

export interface ProjectRow {
  id: string;
  user_id: string;
  name: string;
  client: string;
  status: ProjectStatus;
  description: string;
  tech_stack: string[];
  resources: ProjectResource[]; // stored as jsonb in Supabase
  milestones: ProjectMilestone[];
  sort_order: number;
  created_at: string;
}

// ============================================
// ENTRIES (Notion-style pages inside a project)
// ============================================

export type ProjectEntryTableData = RichTableData;

export interface ProjectEntryRow {
  id: string;
  user_id: string;
  project_id: string;
  title: string;
  content: string; // rich HTML (bold, color, bullets, inline images)
  code: string; // optional collapsible code snippet
  table_data: ProjectEntryTableData | null; // optional collapsible table
  created_at: string;
}

// ============================================
// DESIGN (titled photo galleries per project)
// ============================================

export interface ProjectDesignImage {
  id: string;
  file_path: string; // path inside the "project-files" bucket
  label: string;
}

export interface ProjectDesignEntryRow {
  id: string;
  user_id: string;
  project_id: string;
  title: string;
  images: ProjectDesignImage[]; // stored as jsonb in Supabase
  created_at: string;
}

// ============================================
// BOARD (Kanban: columns the user creates, tasks dragged between them)
// ============================================

// A credential in the "Privada" category: its own table, readable only by
// the user who created it (see BLOQUE 12 of PENDIENTE.sql).
export interface PrivateCredentialRow {
  id: string;
  user_id: string;
  project_id: string;
  label: string;
  username: string;
  password: string;
  sort_order: number;
  created_at: string;
}

// A link in the "Privada" section of the Links tab, readable only by the
// user who created it (BLOQUE 13 of PENDIENTE.sql).
export interface PrivateLinkRow {
  id: string;
  user_id: string;
  project_id: string;
  label: string;
  url: string;
  sort_order: number;
  created_at: string;
}

// ============================================
// EXPEDIENTE (contracts, documents, notes and payments)
// ============================================

export type DossierKind = "content" | "payments";

export interface DossierFile {
  id: string;
  name: string; // the original file name, shown and used for the download
  path: string; // inside the private "project-dossier" bucket
  size: number;
  uploaded_at?: string; // ISO timestamp set on upload
  doc_date?: string; // YYYY-MM-DD, defaults to upload date, editable per document
  mime_type?: string; // MIME type for preview detection
}

export function getDossierFileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "FILE";
  const ext = name.slice(dot + 1).trim().toUpperCase();
  return ext.slice(0, 5) || "FILE";
}

export function getDossierPreviewKind(file: DossierFile): "pdf" | "image" | "none" {
  const mime = (file.mime_type ?? "").toLowerCase();
  if (mime === "application/pdf" || /\.pdf$/i.test(file.name)) return "pdf";
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name)) return "image";
  return "none";
}

export function formatDossierDate(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T00:00:00`)
    : new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("es-VE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// A block the admin creates. The client only gets the row while
// visible_to_client is on (enforced by RLS, BLOQUE 14 of PENDIENTE.sql).
export interface DossierSectionRow {
  id: string;
  user_id: string;
  project_id: string;
  title: string;
  kind: DossierKind;
  body: string; // HTML, "content" sections only
  files: DossierFile[]; // stored as jsonb, "content" sections only
  total_amount: number | null; // "payments" sections only, null until it's set
  total_currency: string; // "payments" sections only
  visible_to_client: boolean;
  sort_order: number;
  created_at: string;
}

export interface DossierPaymentRow {
  id: string;
  user_id: string;
  section_id: string;
  concept: string;
  amount: number;
  currency: string;
  date: string | null; // YYYY-MM-DD
  note: string;
  files: DossierFile[]; // receipts, stored as jsonb
  created_at: string;
}

export interface BoardColumnRow {
  id: string;
  user_id: string;
  project_id: string;
  name: string;
  color: string;
  sort_order: number;
  created_at: string;
}

export interface BoardTaskRow {
  id: string;
  user_id: string;
  project_id: string;
  column_id: string;
  title: string;
  tag: string; // free-form label, '' when none
  assignee: string; // who's on it, '' when nobody
  due: string | null; // YYYY-MM-DD
  priority: TaskPriority;
  is_pinned: boolean;
  sort_order: number;
  created_at: string;
}

export const BOARD_COLORS = [
  "#a1a1aa",
  "#a78bfa",
  "#38bdf8",
  "#34d399",
  "#fbbf24",
  "#fb923c",
  "#f472b6",
  "#f87171",
];

// A stable accent per project, so its badge looks the same everywhere
const PROJECT_ACCENTS = ["#a78bfa", "#38bdf8", "#fbbf24", "#34d399", "#f472b6", "#fb923c"];

export function projectAccent(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PROJECT_ACCENTS[hash % PROJECT_ACCENTS.length];
}

export function projectInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.map((w) => w.charAt(0)).join("").slice(0, 2).toUpperCase() || "?";
}

// "Dec 5" for a YYYY-MM-DD due date
export function formatDue(due: string): string {
  return new Date(`${due}T00:00:00`).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
  });
}

// What a brand-new project's board starts with
export const DEFAULT_BOARD_COLUMNS = [
  { name: "To Do", color: "#a1a1aa" },
  { name: "In Progress", color: "#a78bfa" },
  { name: "Done", color: "#34d399" },
];

export const DONE_COLUMN_RE = /hecho|done|terminad|complet|listo|cerrad|finaliz/i;

export function isDoneColumn(name: string): boolean {
  return DONE_COLUMN_RE.test(name);
}

// USD and USDT are treated 1:1 in project dossier payment summaries
const USD_EQUIVALENTS = new Set(["usd", "usdt"]);

export function normalizeCurrencyGroup(currency: string): string {
  const normalized = currency.trim().toLowerCase();
  return USD_EQUIVALENTS.has(normalized) ? "usd" : normalized;
}

export interface DossierPaymentSummary {
  paid: number;
  total: number;
  currency: string;
}

export interface ProjectDeliveryStats {
  total: number;
  done: number;
  openCount: number;
  overdue: number;
  pct: number;
  spotlight: BoardTaskRow | null;
}

const PRIORITY_ORDER: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export function computeProjectDeliveryStats(
  columns: BoardColumnRow[],
  tasks: BoardTaskRow[],
  today: string
): ProjectDeliveryStats {
  const colById = new Map(columns.map((c) => [c.id, c]));
  const done = tasks.filter((t) => {
    const col = colById.get(t.column_id);
    return col ? isDoneColumn(col.name) : false;
  }).length;
  const open = tasks.filter((t) => {
    const col = colById.get(t.column_id);
    return col ? !isDoneColumn(col.name) : true;
  });
  const overdue = open.filter((t) => t.due !== null && t.due < today).length;
  const pct = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;

  const spotlight =
    [...open].sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      const aLate = a.due !== null && a.due < today;
      const bLate = b.due !== null && b.due < today;
      if (aLate !== bLate) return aLate ? -1 : 1;
      if (a.due && b.due) {
        const cmp = a.due.localeCompare(b.due);
        if (cmp !== 0) return cmp;
      } else if (a.due || b.due) {
        return a.due ? -1 : 1;
      }
      const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (pDiff !== 0) return pDiff;
      return b.created_at.localeCompare(a.created_at);
    })[0] ?? null;

  return {
    total: tasks.length,
    done,
    openCount: open.length,
    overdue,
    pct,
    spotlight,
  };
}

// ============================================
// MESSAGES (conversation between Andrés and the project's client)
// ============================================

export interface ProjectMessageRow {
  id: string;
  user_id: string;
  project_id: string;
  author_name: string;
  body: string;
  task_id: string | null; // optional board task the message is about
  created_at: string;
}

// One column of a project's board, summarized for the project list
export interface ColumnCount {
  name: string;
  color: string;
  count: number;
}

// Who besides the owner can see a project, as shown on the project list
export type ProjectAccess = "private" | "view" | "edit";

// How each access level reads on the project list
export const ACCESS_CHIP: Record<ProjectAccess, { label: string; className: string }> = {
  private: { label: "Private", className: "bg-surface-hover text-muted" },
  view: { label: "Portal: View", className: "bg-emerald-400/10 text-emerald-300" },
  edit: { label: "Portal: Edit", className: "bg-emerald-400/10 text-emerald-300" },
};
