import { supabase } from "../../lib/supabase";
import {
  STARTER_REPORT_CATEGORIES,
  type ReportAttachment,
  type ReportCategoryRow,
  type ReportEntryFields,
  type ReportEntryRow,
} from "./types";

const REPORTS_BUCKET = "reports";

async function requireUser() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return user;
}

export function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("does not exist") ||
    message.includes("Could not find the table")
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeReport(row: any): ReportEntryRow {
  return {
    ...row,
    files: Array.isArray(row.files) ? row.files : [],
    pinned: Boolean(row.pinned),
  };
}

// ============================================
// CATEGORIES / ENVIRONMENTS
// ============================================

export async function getCategories(): Promise<ReportCategoryRow[]> {
  const { data, error } = await supabase
    .from("report_categories")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ReportCategoryRow[];
}

export async function addCategory(fields: {
  name: string;
  description: string;
  color: string;
  sort_order: number;
}): Promise<ReportCategoryRow> {
  const user = await requireUser();
  const { data, error } = await supabase
    .from("report_categories")
    .insert({ user_id: user.id, ...fields })
    .select("*")
    .single();
  if (error) throw error;
  return data as ReportCategoryRow;
}

export async function updateCategory(
  id: string,
  fields: Partial<Pick<ReportCategoryRow, "name" | "description" | "color" | "sort_order">>
): Promise<void> {
  const { error } = await supabase
    .from("report_categories")
    .update(fields)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteCategory(id: string): Promise<void> {
  const { error } = await supabase.from("report_categories").delete().eq("id", id);
  if (error) throw error;
}

export async function seedStarterCategories(): Promise<ReportCategoryRow[]> {
  const user = await requireUser();
  const rows = STARTER_REPORT_CATEGORIES.map((c, i) => ({
    user_id: user.id,
    ...c,
    sort_order: i,
  }));
  const { data, error } = await supabase
    .from("report_categories")
    .insert(rows)
    .select("*");
  if (error) throw error;
  return (data ?? []) as ReportCategoryRow[];
}

// ============================================
// REPORT ENTRIES
// ============================================

export async function getReports(): Promise<ReportEntryRow[]> {
  const { data, error } = await supabase
    .from("report_entries")
    .select("*")
    .order("pinned", { ascending: false })
    .order("report_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(normalizeReport);
}

export async function addReport(fields: ReportEntryFields): Promise<ReportEntryRow> {
  const user = await requireUser();
  const { data, error } = await supabase
    .from("report_entries")
    .insert({ user_id: user.id, ...fields })
    .select("*")
    .single();
  if (error) throw error;
  return normalizeReport(data);
}

export async function updateReport(
  id: string,
  fields: Partial<ReportEntryFields>
): Promise<ReportEntryRow> {
  const { data, error } = await supabase
    .from("report_entries")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return normalizeReport(data);
}

export async function deleteReport(report: ReportEntryRow): Promise<void> {
  const { error } = await supabase.from("report_entries").delete().eq("id", report.id);
  if (error) throw error;
  const paths = report.files.map((f) => f.path).filter(Boolean);
  if (paths.length > 0) {
    await supabase.storage.from(REPORTS_BUCKET).remove(paths).catch(() => {});
  }
}

// ============================================
// FILE STORAGE (PDFs & ATTACHMENTS)
// ============================================

export async function uploadReportFile(file: File): Promise<ReportAttachment> {
  const user = await requireUser();
  const id = crypto.randomUUID();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "";
  const path = `${user.id}/${id}${ext ? `.${ext}` : ""}`;
  const { error } = await supabase.storage.from(REPORTS_BUCKET).upload(path, file);
  if (error) throw error;
  return {
    id,
    name: file.name,
    path,
    size: file.size,
    mime: file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream"),
  };
}

export async function deleteReportFile(path: string): Promise<void> {
  const { error } = await supabase.storage.from(REPORTS_BUCKET).remove([path]);
  if (error) throw error;
}

export async function getReportFileUrl(
  file: ReportAttachment,
  download = false
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(REPORTS_BUCKET)
    .createSignedUrl(file.path, 60 * 60, download ? { download: file.name } : undefined);
  if (error) throw error;
  return data.signedUrl;
}
