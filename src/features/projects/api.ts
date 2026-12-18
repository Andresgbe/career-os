import { supabase } from "../../lib/supabase";
import { compressImage } from "../../lib/compressImage";
import { todayIso } from "../../lib/dates";
import {
  normalizeCurrencyGroup,
  PROJECT_STAGES,
  type BoardColumnRow,
  type BoardTaskRow,
  type DossierFile,
  type DossierKind,
  type DossierPaymentRow,
  type DossierPaymentSummary,
  type DossierSectionRow,
  type PrivateCredentialRow,
  type PrivateLinkRow,
  type ProjectAccess,
  type ProjectDesignEntryRow,
  type ProjectDesignImage,
  type ProjectEntryRow,
  type ProjectMessageRow,
  type ProjectMilestone,
  type ProjectResource,
  type ProjectRow,
  type ProjectStatus,
  type TaskPriority,
} from "./types";

const STATUS_STORAGE_KEY = "projects-crm-status-overrides";
const TASK_META_STORAGE_KEY = "projects-crm-task-meta";
const VALID_STATUSES = new Set<ProjectStatus>(PROJECT_STAGES.map((s) => s.id));
const VALID_PRIORITIES = new Set<TaskPriority>(["high", "medium", "low"]);

function readStorageMap<T>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeStorageMap<T>(key: string, map: Record<string, T>) {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore private mode
  }
}

function getLocalProjectStatus(id: string): ProjectStatus | undefined {
  const val = readStorageMap<ProjectStatus>(STATUS_STORAGE_KEY)[id];
  return val && VALID_STATUSES.has(val) ? val : undefined;
}

function setLocalProjectStatus(id: string, status: ProjectStatus) {
  const map = readStorageMap<ProjectStatus>(STATUS_STORAGE_KEY);
  map[id] = status;
  writeStorageMap(STATUS_STORAGE_KEY, map);
}

interface LocalTaskMeta {
  priority?: TaskPriority;
  is_pinned?: boolean;
}

function getLocalTaskMeta(id: string): LocalTaskMeta {
  return readStorageMap<LocalTaskMeta>(TASK_META_STORAGE_KEY)[id] ?? {};
}

function setLocalTaskMeta(id: string, patch: LocalTaskMeta) {
  const map = readStorageMap<LocalTaskMeta>(TASK_META_STORAGE_KEY);
  map[id] = { ...(map[id] ?? {}), ...patch };
  writeStorageMap(TASK_META_STORAGE_KEY, map);
}

function isMissingColumnError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const msg = typeof record.message === "string" ? record.message : "";
  return (
    code === "42703" ||
    code === "PGRST204" ||
    msg.includes("schema cache") ||
    (msg.includes("column") && msg.includes("does not exist"))
  );
}

function isStatusConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const msg = typeof record.message === "string" ? record.message : "";
  return code === "23514" || msg.includes("personal_projects_status_check");
}

function isStatusSchemaFallback(err: unknown): boolean {
  return isMissingColumnError(err) || isStatusConstraintError(err);
}

async function requireUser() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return user;
}

// Supabase returns jsonb as raw JSON; ensure arrays are properly typed
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeProject(row: any): ProjectRow {
  const dbStatus = VALID_STATUSES.has(row.status) ? (row.status as ProjectStatus) : undefined;
  return {
    ...row,
    status: dbStatus ?? getLocalProjectStatus(row.id) ?? "active",
    tech_stack: Array.isArray(row.tech_stack) ? row.tech_stack : [],
    resources: Array.isArray(row.resources) ? row.resources : [],
    milestones: Array.isArray(row.milestones) ? row.milestones : [],
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeBoardTask(row: any): BoardTaskRow {
  const local = getLocalTaskMeta(row.id);
  const priority: TaskPriority = VALID_PRIORITIES.has(row.priority)
    ? row.priority
    : local.priority ?? "medium";
  const is_pinned =
    typeof row.is_pinned === "boolean" ? row.is_pinned : Boolean(local.is_pinned);
  return {
    ...row,
    tag: row.tag ?? "",
    assignee: row.assignee ?? "",
    due: row.due ?? null,
    priority,
    is_pinned,
  };
}

export async function getProjects(): Promise<ProjectRow[]> {
  const { data, error } = await supabase
    .from("personal_projects")
    .select("*")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(normalizeProject);
}

export async function getProject(id: string): Promise<ProjectRow> {
  const { data, error } = await supabase
    .from("personal_projects")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  return normalizeProject(data);
}

export interface ProjectFormFields {
  name: string;
  client: string;
  status?: ProjectStatus;
  description: string;
  tech_stack: string[];
  // Omitted by the project modal: links, credentials and the rest are
  // edited one at a time in their own tabs, so a modal save must not
  // overwrite whatever those tabs have changed since it opened.
  resources?: ProjectResource[];
  milestones: ProjectMilestone[];
}

// Save (insert or update) a project
export async function saveProject(
  fields: ProjectFormFields,
  existingId: string | null,
  nextSortOrder: number
): Promise<ProjectRow> {
  if (existingId) {
    const res = await supabase
      .from("personal_projects")
      .update(fields)
      .eq("id", existingId)
      .select("*")
      .single();
    if (res.error && isStatusSchemaFallback(res.error) && fields.status) {
      const { status, ...rest } = fields;
      setLocalProjectStatus(existingId, status);
      const retry = await supabase
        .from("personal_projects")
        .update(rest)
        .eq("id", existingId)
        .select("*")
        .single();
      if (retry.error) throw retry.error;
      return normalizeProject(retry.data);
    }
    if (res.error) throw res.error;
    return normalizeProject(res.data);
  }

  const user = await requireUser();
  const res = await supabase
    .from("personal_projects")
    .insert({
      user_id: user.id,
      sort_order: nextSortOrder,
      resources: [],
      ...fields,
    })
    .select("*")
    .single();
  if (res.error && isStatusSchemaFallback(res.error) && fields.status) {
    const { status, ...rest } = fields;
    const retry = await supabase
      .from("personal_projects")
      .insert({
        user_id: user.id,
        sort_order: nextSortOrder,
        resources: [],
        ...rest,
      })
      .select("*")
      .single();
    if (retry.error) throw retry.error;
    setLocalProjectStatus(retry.data.id, status);
    return normalizeProject(retry.data);
  }
  if (res.error) throw res.error;
  return normalizeProject(res.data);
}

export async function updateProjectStatus(id: string, status: ProjectStatus): Promise<void> {
  const { error } = await supabase
    .from("personal_projects")
    .update({ status })
    .eq("id", id);
  if (error) {
    if (isStatusSchemaFallback(error)) {
      setLocalProjectStatus(id, status);
      return;
    }
    throw error;
  }
}

export async function deleteProject(id: string): Promise<void> {
  const { error } = await supabase
    .from("personal_projects")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

// Partial updates used by the workspace tabs, so adding a link/credential/
// image or checking off a milestone doesn't require the full edit modal.
export async function updateProjectResources(
  id: string,
  resources: ProjectResource[]
): Promise<ProjectRow> {
  const { data, error } = await supabase
    .from("personal_projects")
    .update({ resources })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return normalizeProject(data);
}

export async function updateProjectMilestones(
  id: string,
  milestones: ProjectMilestone[]
): Promise<ProjectRow> {
  const { data, error } = await supabase
    .from("personal_projects")
    .update({ milestones })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return normalizeProject(data);
}

// ============================================
// PROJECT IMAGES (Supabase Storage)
// ============================================

const BUCKET = "project-files";

// Upload an image and return its storage path (to be saved on a resource entry)
export async function uploadProjectImage(file: File): Promise<string> {
  const user = await requireUser();
  const compressed = await compressImage(file);
  const filePath = `${user.id}/${Date.now()}-${compressed.name}`;

  const { error } = await supabase.storage.from(BUCKET).upload(filePath, compressed);
  if (error) throw error;
  return filePath;
}

// Get a temporary signed URL to view an uploaded image
export async function getProjectFileUrl(filePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(filePath, 60 * 60); // valid for 1 hour
  if (error) throw error;
  return data.signedUrl;
}

// ============================================
// ENTRIES (Notion-style pages inside a project)
// ============================================

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeEntry(row: any): ProjectEntryRow {
  return {
    ...row,
    table_data: Array.isArray(row.table_data?.cells) ? row.table_data : null,
  };
}

export async function getProjectEntries(projectId: string): Promise<ProjectEntryRow[]> {
  const { data, error } = await supabase
    .from("project_entries")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(normalizeEntry);
}

export async function saveProjectEntry(
  projectId: string,
  fields: { title: string; content: string; code: string; table_data: ProjectEntryRow["table_data"] },
  existingId: string | null
): Promise<ProjectEntryRow> {
  if (existingId) {
    const { data, error } = await supabase
      .from("project_entries")
      .update(fields)
      .eq("id", existingId)
      .select("*")
      .single();
    if (error) throw error;
    return normalizeEntry(data);
  }

  const user = await requireUser();
  const { data, error } = await supabase
    .from("project_entries")
    .insert({ user_id: user.id, project_id: projectId, ...fields })
    .select("*")
    .single();
  if (error) throw error;
  return normalizeEntry(data);
}

export async function deleteProjectEntry(id: string): Promise<void> {
  const { error } = await supabase.from("project_entries").delete().eq("id", id);
  if (error) throw error;
}

const ENTRY_FILES_BUCKET = "project-entry-files";

// Upload an image embedded inline in an entry's rich text. Separate public
// bucket (unlike the private "project-files" gallery bucket) so the
// returned URL can be embedded directly in stored HTML without re-signing
// it every render — same reasoning as the Work module's inline images.
export async function uploadProjectEntryImage(file: File): Promise<string> {
  const user = await requireUser();
  const compressed = await compressImage(file);
  const filePath = `${user.id}/${Date.now()}-${compressed.name}`;

  const { error } = await supabase.storage
    .from(ENTRY_FILES_BUCKET)
    .upload(filePath, compressed);
  if (error) throw error;

  return supabase.storage.from(ENTRY_FILES_BUCKET).getPublicUrl(filePath).data
    .publicUrl;
}

// ============================================
// DESIGN (titled photo galleries per project)
// ============================================

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeDesignEntry(row: any): ProjectDesignEntryRow {
  return {
    ...row,
    images: Array.isArray(row.images) ? row.images : [],
  };
}

export async function getProjectDesignEntries(
  projectId: string
): Promise<ProjectDesignEntryRow[]> {
  const { data, error } = await supabase
    .from("project_design_entries")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(normalizeDesignEntry);
}

export async function saveProjectDesignEntry(
  projectId: string,
  title: string,
  existingId: string | null
): Promise<ProjectDesignEntryRow> {
  if (existingId) {
    const { data, error } = await supabase
      .from("project_design_entries")
      .update({ title })
      .eq("id", existingId)
      .select("*")
      .single();
    if (error) throw error;
    return normalizeDesignEntry(data);
  }

  const user = await requireUser();
  const { data, error } = await supabase
    .from("project_design_entries")
    .insert({ user_id: user.id, project_id: projectId, title, images: [] })
    .select("*")
    .single();
  if (error) throw error;
  return normalizeDesignEntry(data);
}

export async function updateProjectDesignImages(
  id: string,
  images: ProjectDesignImage[]
): Promise<ProjectDesignEntryRow> {
  const { data, error } = await supabase
    .from("project_design_entries")
    .update({ images })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return normalizeDesignEntry(data);
}

export async function deleteProjectDesignEntry(id: string): Promise<void> {
  const { error } = await supabase.from("project_design_entries").delete().eq("id", id);
  if (error) throw error;
}

// ============================================
// BOARD (Kanban)
// ============================================

export async function getBoard(
  projectId: string
): Promise<{ columns: BoardColumnRow[]; tasks: BoardTaskRow[] }> {
  const [cols, tasks] = await Promise.all([
    supabase
      .from("project_board_columns")
      .select("*")
      .eq("project_id", projectId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("project_board_tasks")
      .select("*")
      .eq("project_id", projectId)
      .order("sort_order", { ascending: true }),
  ]);
  if (cols.error) throw cols.error;
  if (tasks.error) throw tasks.error;
  return {
    columns: (cols.data ?? []) as BoardColumnRow[],
    tasks: (tasks.data ?? []).map(normalizeBoardTask),
  };
}

// Columns and tasks for every project the user can see, for the CRM list
export async function getBoardSummaries(): Promise<{
  columns: BoardColumnRow[];
  tasks: BoardTaskRow[];
}> {
  const [cols, tasks] = await Promise.all([
    supabase
      .from("project_board_columns")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase
      .from("project_board_tasks")
      .select("*")
      .order("sort_order", { ascending: true }),
  ]);
  if (cols.error) throw cols.error;
  if (tasks.error) throw tasks.error;
  return {
    columns: (cols.data ?? []) as BoardColumnRow[],
    tasks: (tasks.data ?? []).map(normalizeBoardTask),
  };
}

export async function addBoardColumn(
  projectId: string,
  name: string,
  color: string,
  sortOrder: number
): Promise<BoardColumnRow> {
  const user = await requireUser();
  const { data, error } = await supabase
    .from("project_board_columns")
    .insert({ user_id: user.id, project_id: projectId, name, color, sort_order: sortOrder })
    .select("*")
    .single();
  if (error) throw error;
  return data as BoardColumnRow;
}

export async function updateBoardColumn(
  id: string,
  fields: Partial<Pick<BoardColumnRow, "name" | "color">>
): Promise<void> {
  const { error } = await supabase.from("project_board_columns").update(fields).eq("id", id);
  if (error) throw error;
}

export async function reorderBoardColumns(
  updates: { id: string; sort_order: number }[]
): Promise<void> {
  const results = await Promise.all(
    updates.map(({ id, sort_order }) =>
      supabase.from("project_board_columns").update({ sort_order }).eq("id", id)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}

// Deleting a column takes its tasks with it (on delete cascade)
export async function deleteBoardColumn(id: string): Promise<void> {
  const { error } = await supabase.from("project_board_columns").delete().eq("id", id);
  if (error) throw error;
}

export async function addBoardTask(
  projectId: string,
  columnId: string,
  title: string,
  sortOrder: number,
  extra?: { priority?: TaskPriority; is_pinned?: boolean; due?: string | null }
): Promise<BoardTaskRow> {
  const user = await requireUser();
  const payload = {
    user_id: user.id,
    project_id: projectId,
    column_id: columnId,
    title,
    sort_order: sortOrder,
    ...(extra?.priority ? { priority: extra.priority } : {}),
    ...(extra?.is_pinned !== undefined ? { is_pinned: extra.is_pinned } : {}),
    ...(extra?.due !== undefined ? { due: extra.due } : {}),
  };
  const res = await supabase
    .from("project_board_tasks")
    .insert(payload)
    .select("*")
    .single();
  if (res.error && isMissingColumnError(res.error)) {
    const retry = await supabase
      .from("project_board_tasks")
      .insert({
        user_id: user.id,
        project_id: projectId,
        column_id: columnId,
        title,
        sort_order: sortOrder,
        ...(extra?.due !== undefined ? { due: extra.due } : {}),
      })
      .select("*")
      .single();
    if (retry.error) throw retry.error;
    setLocalTaskMeta(retry.data.id, {
      priority: extra?.priority,
      is_pinned: extra?.is_pinned,
    });
    return normalizeBoardTask(retry.data);
  }
  if (res.error) throw res.error;
  return normalizeBoardTask(res.data);
}

export async function updateBoardTask(
  id: string,
  fields: Partial<Pick<BoardTaskRow, "title" | "tag" | "assignee" | "due" | "priority" | "is_pinned">>
): Promise<void> {
  const { error } = await supabase.from("project_board_tasks").update(fields).eq("id", id);
  if (error) {
    if (isMissingColumnError(error)) {
      const { priority, is_pinned, ...rest } = fields;
      if (priority !== undefined || is_pinned !== undefined) {
        setLocalTaskMeta(id, { priority, is_pinned });
      }
      if (Object.keys(rest).length > 0) {
        const retry = await supabase.from("project_board_tasks").update(rest).eq("id", id);
        if (retry.error) throw retry.error;
      }
      return;
    }
    throw error;
  }
}

// Saves the position of every task that moved after a drag
export async function moveBoardTasks(
  updates: { id: string; column_id: string; sort_order: number }[]
): Promise<void> {
  const results = await Promise.all(
    updates.map(({ id, column_id, sort_order }) =>
      supabase.from("project_board_tasks").update({ column_id, sort_order }).eq("id", id)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}

export async function deleteBoardTask(id: string): Promise<void> {
  const { error } = await supabase.from("project_board_tasks").delete().eq("id", id);
  if (error) throw error;
}

// ============================================
// MESSAGES
// ============================================

export async function getProjectMessages(projectId: string): Promise<ProjectMessageRow[]> {
  const { data, error } = await supabase
    .from("project_messages")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function sendProjectMessage(
  projectId: string,
  authorName: string,
  body: string,
  taskId: string | null
): Promise<ProjectMessageRow> {
  const user = await requireUser();
  const { data, error } = await supabase
    .from("project_messages")
    .insert({
      user_id: user.id,
      project_id: projectId,
      author_name: authorName,
      body,
      task_id: taskId,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as ProjectMessageRow;
}

export async function deleteProjectMessage(id: string): Promise<void> {
  const { error } = await supabase.from("project_messages").delete().eq("id", id);
  if (error) throw error;
}

// Live updates: calls onInsert for every new message in this project.
// Returns the unsubscribe function.
export function subscribeToProjectMessages(
  projectId: string,
  onInsert: (row: ProjectMessageRow) => void
): () => void {
  const channel = supabase
    .channel(`project-messages-${projectId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "project_messages",
        filter: `project_id=eq.${projectId}`,
      },
      (payload) => onInsert(payload.new as ProjectMessageRow)
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

export async function markMessagesRead(projectId: string): Promise<void> {
  const user = await requireUser();
  const { error } = await supabase.from("project_message_reads").upsert(
    { user_id: user.id, project_id: projectId, last_read_at: new Date().toISOString() },
    { onConflict: "user_id,project_id" }
  );
  if (error) throw error;
}

// Messages from someone else posted since this user last opened the
// conversation
export async function getUnreadCount(projectId: string): Promise<number> {
  const user = await requireUser();
  const { data: read } = await supabase
    .from("project_message_reads")
    .select("last_read_at")
    .eq("project_id", projectId)
    .maybeSingle();
  let query = supabase
    .from("project_messages")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId)
    .neq("user_id", user.id);
  if (read?.last_read_at) query = query.gt("created_at", read.last_read_at);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

export async function getAllUnreadCounts(): Promise<Record<string, number>> {
  const user = await requireUser();
  const [readsRes, msgsRes] = await Promise.all([
    supabase
      .from("project_message_reads")
      .select("project_id, last_read_at")
      .eq("user_id", user.id),
    supabase
      .from("project_messages")
      .select("project_id, created_at")
      .neq("user_id", user.id),
  ]);
  if (readsRes.error) throw readsRes.error;
  if (msgsRes.error) throw msgsRes.error;

  const lastReadByProject = new Map<string, string>();
  for (const r of readsRes.data ?? []) {
    if (r.last_read_at) lastReadByProject.set(r.project_id, r.last_read_at);
  }

  const counts: Record<string, number> = {};
  for (const m of msgsRes.data ?? []) {
    const lastRead = lastReadByProject.get(m.project_id);
    if (!lastRead || m.created_at > lastRead) {
      counts[m.project_id] = (counts[m.project_id] ?? 0) + 1;
    }
  }
  return counts;
}

// ============================================
// CLIENT ACCESS (admin only: the list shows who else sees each project)
// ============================================

export async function getProjectAccess(): Promise<Record<string, ProjectAccess>> {
  const [projectPerms, modulePerms] = await Promise.all([
    supabase.from("app_project_permissions").select("user_id, project_id"),
    supabase.from("app_module_permissions").select("user_id, can_edit").eq("module", "projects"),
  ]);
  if (projectPerms.error) throw projectPerms.error;
  if (modulePerms.error) throw modulePerms.error;

  const editors = new Set(
    (modulePerms.data ?? []).filter((p) => p.can_edit).map((p) => p.user_id)
  );
  const access: Record<string, ProjectAccess> = {};
  for (const p of projectPerms.data ?? []) {
    const level: ProjectAccess = editors.has(p.user_id) ? "edit" : "view";
    if (access[p.project_id] !== "edit") access[p.project_id] = level;
  }
  return access;
}

// ============================================
// PRIVATE CREDENTIALS
// ============================================

// RLS only returns the caller's own rows, so this is "my private
// credentials for this project" for whoever is logged in.
export async function getPrivateCredentials(
  projectId: string
): Promise<PrivateCredentialRow[]> {
  const { data, error } = await supabase
    .from("project_private_credentials")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as PrivateCredentialRow[];
}

export async function addPrivateCredential(
  projectId: string,
  fields: Pick<PrivateCredentialRow, "label" | "username" | "password" | "sort_order">
): Promise<PrivateCredentialRow> {
  const user = await requireUser();
  const { data, error } = await supabase
    .from("project_private_credentials")
    .insert({ user_id: user.id, project_id: projectId, ...fields })
    .select("*")
    .single();
  if (error) throw error;
  return data as PrivateCredentialRow;
}

export async function updatePrivateCredential(
  id: string,
  fields: Partial<Pick<PrivateCredentialRow, "label" | "username" | "password">>
): Promise<void> {
  const { error } = await supabase
    .from("project_private_credentials")
    .update(fields)
    .eq("id", id);
  if (error) throw error;
}

export async function reorderPrivateCredentials(
  updates: { id: string; sort_order: number }[]
): Promise<void> {
  const results = await Promise.all(
    updates.map(({ id, sort_order }) =>
      supabase.from("project_private_credentials").update({ sort_order }).eq("id", id)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}

export async function deletePrivateCredential(id: string): Promise<void> {
  const { error } = await supabase
    .from("project_private_credentials")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

// ============================================
// PRIVATE LINKS
// ============================================

export async function getPrivateLinks(projectId: string): Promise<PrivateLinkRow[]> {
  const { data, error } = await supabase
    .from("project_private_links")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as PrivateLinkRow[];
}

export async function addPrivateLink(
  projectId: string,
  fields: Pick<PrivateLinkRow, "label" | "url" | "sort_order">
): Promise<PrivateLinkRow> {
  const user = await requireUser();
  const { data, error } = await supabase
    .from("project_private_links")
    .insert({ user_id: user.id, project_id: projectId, ...fields })
    .select("*")
    .single();
  if (error) throw error;
  return data as PrivateLinkRow;
}

export async function updatePrivateLink(
  id: string,
  fields: Partial<Pick<PrivateLinkRow, "label" | "url">>
): Promise<void> {
  const { error } = await supabase.from("project_private_links").update(fields).eq("id", id);
  if (error) throw error;
}

export async function deletePrivateLink(id: string): Promise<void> {
  const { error } = await supabase.from("project_private_links").delete().eq("id", id);
  if (error) throw error;
}

// ============================================
// EXPEDIENTE
// ============================================

const DOSSIER_BUCKET = "project-dossier";

// The switch for the whole tab, per project. No row means hidden.
export async function getDossierVisible(projectId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("project_dossier_settings")
    .select("visible")
    .eq("project_id", projectId)
    .maybeSingle();
  if (error) throw error;
  return data?.visible ?? false;
}

export async function setDossierVisible(projectId: string, visible: boolean): Promise<void> {
  const user = await requireUser();
  const { error } = await supabase
    .from("project_dossier_settings")
    .upsert(
      {
        project_id: projectId,
        user_id: user.id,
        visible,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "project_id" }
    );
  if (error) throw error;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeDossierSection(row: any): DossierSectionRow {
  return {
    ...row,
    files: Array.isArray(row.files) ? row.files : [],
    total_amount: row.total_amount == null ? null : Number(row.total_amount),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeDossierPayment(row: any): DossierPaymentRow {
  return {
    ...row,
    amount: Number(row.amount),
    files: Array.isArray(row.files) ? row.files : [],
  };
}

// RLS decides what comes back: the admin gets every section, a client only
// the ones marked visible.
export async function getDossierSections(projectId: string): Promise<DossierSectionRow[]> {
  const { data, error } = await supabase
    .from("project_dossier_sections")
    .select("*")
    .eq("project_id", projectId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(normalizeDossierSection);
}

export async function addDossierSection(
  projectId: string,
  kind: DossierKind,
  title: string,
  sortOrder: number
): Promise<DossierSectionRow> {
  const user = await requireUser();
  const { data, error } = await supabase
    .from("project_dossier_sections")
    .insert({ user_id: user.id, project_id: projectId, kind, title, sort_order: sortOrder })
    .select("*")
    .single();
  if (error) throw error;
  return normalizeDossierSection(data);
}

export async function updateDossierSection(
  id: string,
  fields: Partial<
    Pick<
      DossierSectionRow,
      "title" | "body" | "files" | "visible_to_client" | "total_amount" | "total_currency"
    >
  >
): Promise<void> {
  const { error } = await supabase.from("project_dossier_sections").update(fields).eq("id", id);
  if (error) throw error;
}

export async function reorderDossierSections(
  updates: { id: string; sort_order: number }[]
): Promise<void> {
  const results = await Promise.all(
    updates.map(({ id, sort_order }) =>
      supabase.from("project_dossier_sections").update({ sort_order }).eq("id", id)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}

// Payments go with it (on delete cascade); the files have to be removed by
// hand, so the receipts are looked up before the rows disappear.
export async function deleteDossierSection(section: DossierSectionRow): Promise<void> {
  const payments = await getDossierPayments(section.id);
  const { error } = await supabase.from("project_dossier_sections").delete().eq("id", section.id);
  if (error) throw error;
  const paths = [...section.files, ...payments.flatMap((p) => p.files)].map((f) => f.path);
  if (paths.length > 0) await supabase.storage.from(DOSSIER_BUCKET).remove(paths);
}

export async function uploadDossierFile(
  projectId: string,
  sectionId: string,
  file: File,
  docDate?: string
): Promise<DossierFile> {
  const id = crypto.randomUUID();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "";
  const path = `${projectId}/${sectionId}/${id}${ext ? `.${ext}` : ""}`;
  const { error } = await supabase.storage.from(DOSSIER_BUCKET).upload(path, file);
  if (error) throw error;
  return {
    id,
    name: file.name,
    path,
    size: file.size,
    uploaded_at: new Date().toISOString(),
    doc_date: docDate || todayIso(),
    mime_type: file.type || undefined,
  };
}

export async function deleteDossierFile(path: string): Promise<void> {
  const { error } = await supabase.storage.from(DOSSIER_BUCKET).remove([path]);
  if (error) throw error;
}

// The bucket is private: download URLs expire in 60s with attachment headers,
// while inline preview URLs expire in 10 minutes without attachment headers.
export async function getDossierFileUrl(file: DossierFile, asDownload = true): Promise<string> {
  const { data, error } = asDownload
    ? await supabase.storage.from(DOSSIER_BUCKET).createSignedUrl(file.path, 60, {
        download: file.name,
      })
    : await supabase.storage.from(DOSSIER_BUCKET).createSignedUrl(file.path, 60 * 10);
  if (error) throw error;
  return data.signedUrl;
}

export type DossierPaymentFields = Pick<
  DossierPaymentRow,
  "concept" | "amount" | "currency" | "date" | "note" | "files"
>;

export async function getDossierPayments(sectionId: string): Promise<DossierPaymentRow[]> {
  const { data, error } = await supabase
    .from("project_dossier_payments")
    .select("*")
    .eq("section_id", sectionId);
  if (error) throw error;
  return (data ?? []).map(normalizeDossierPayment);
}

export async function addDossierPayment(
  sectionId: string,
  fields: DossierPaymentFields
): Promise<DossierPaymentRow> {
  const user = await requireUser();
  const { data, error } = await supabase
    .from("project_dossier_payments")
    .insert({ user_id: user.id, section_id: sectionId, ...fields })
    .select("*")
    .single();
  if (error) throw error;
  return normalizeDossierPayment(data);
}

export async function updateDossierPayment(
  id: string,
  fields: DossierPaymentFields
): Promise<void> {
  const { error } = await supabase.from("project_dossier_payments").update(fields).eq("id", id);
  if (error) throw error;
}

export async function deleteDossierPayment(id: string): Promise<void> {
  const { error } = await supabase.from("project_dossier_payments").delete().eq("id", id);
  if (error) throw error;
}

export async function getDossierPaymentSummaries(): Promise<
  Record<string, DossierPaymentSummary>
> {
  const { data: sections, error: secErr } = await supabase
    .from("project_dossier_sections")
    .select("id, project_id, total_amount, total_currency")
    .eq("kind", "payments");
  if (secErr) throw secErr;
  if (!sections || sections.length === 0) return {};

  const sectionIds = sections.map((s) => s.id as string);
  const { data: payments, error: payErr } = await supabase
    .from("project_dossier_payments")
    .select("section_id, amount, currency")
    .in("section_id", sectionIds);
  if (payErr) throw payErr;

  const bySection = new Map<string, Array<{ amount: number; currency: string }>>();
  for (const p of payments ?? []) {
    const list = bySection.get(p.section_id) ?? [];
    list.push({ amount: Number(p.amount ?? 0), currency: String(p.currency ?? "USD") });
    bySection.set(p.section_id, list);
  }

  const summaries: Record<string, DossierPaymentSummary> = {};
  for (const s of sections) {
    const total = s.total_amount == null ? 0 : Number(s.total_amount);
    const totalCurrency = String(s.total_currency || "USD");
    const group = normalizeCurrencyGroup(totalCurrency);
    const secPayments = bySection.get(s.id) ?? [];
    const paid = secPayments
      .filter((p) => normalizeCurrencyGroup(p.currency) === group)
      .reduce((acc, p) => acc + p.amount, 0);

    if (total === 0 && paid === 0) continue;
    const prev = summaries[s.project_id];
    if (!prev) {
      summaries[s.project_id] = {
        paid: Math.round(paid * 100) / 100,
        total: Math.round(total * 100) / 100,
        currency: totalCurrency,
      };
    } else if (normalizeCurrencyGroup(prev.currency) === group) {
      summaries[s.project_id] = {
        paid: Math.round((prev.paid + paid) * 100) / 100,
        total: Math.round((prev.total + total) * 100) / 100,
        currency: prev.currency,
      };
    }
  }
  return summaries;
}
