import { supabase } from "../../lib/supabase";

export type CurriculumStatus = "seen" | "in_progress" | "tentative";

export interface CurriculumProgressEntry {
  subject_id: string;
  status: CurriculumStatus;
}

const IN_PROGRESS_FALLBACK_KEY = "nexus:curriculum-in-progress-fallback";

async function requireUser() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return user;
}

function readInProgressFallback(): Set<string> {
  try {
    const raw = localStorage.getItem(IN_PROGRESS_FALLBACK_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []
    );
  } catch {
    return new Set();
  }
}

function writeInProgressFallback(ids: Set<string>) {
  try {
    if (ids.size === 0) {
      localStorage.removeItem(IN_PROGRESS_FALLBACK_KEY);
    } else {
      localStorage.setItem(IN_PROGRESS_FALLBACK_KEY, JSON.stringify([...ids]));
    }
  } catch {
    // private mode
  }
}

function addToInProgressFallback(subjectId: string) {
  const set = readInProgressFallback();
  set.add(subjectId);
  writeInProgressFallback(set);
}

function removeFromInProgressFallback(subjectId: string) {
  const set = readInProgressFallback();
  if (set.delete(subjectId)) writeInProgressFallback(set);
}

function isCheckConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === "23514" ||
    (typeof e.message === "string" && e.message.toLowerCase().includes("check constraint"))
  );
}

export async function getCurriculumProgress(): Promise<CurriculumProgressEntry[]> {
  const { data, error } = await supabase
    .from("grades_curriculum_progress")
    .select("subject_id, status");
  if (error) throw error;

  const map = new Map<string, CurriculumStatus>();
  for (const row of (data ?? []) as CurriculumProgressEntry[]) {
    map.set(row.subject_id, row.status);
  }
  for (const id of readInProgressFallback()) {
    if (!map.has(id)) {
      map.set(id, "in_progress");
    }
  }
  return Array.from(map.entries()).map(([subject_id, status]) => ({ subject_id, status }));
}

export async function setSubjectStatus(
  subjectId: string,
  status: CurriculumStatus
): Promise<void> {
  const user = await requireUser();
  const { error } = await supabase
    .from("grades_curriculum_progress")
    .upsert(
      { user_id: user.id, subject_id: subjectId, status },
      { onConflict: "user_id,subject_id" }
    );

  if (!error) {
    removeFromInProgressFallback(subjectId);
    return;
  }

  if (status === "in_progress" && isCheckConstraintError(error)) {
    addToInProgressFallback(subjectId);
    await supabase.from("grades_curriculum_progress").delete().eq("subject_id", subjectId);
    return;
  }

  throw error;
}

export async function clearSubjectStatus(subjectId: string): Promise<void> {
  removeFromInProgressFallback(subjectId);
  const { error } = await supabase
    .from("grades_curriculum_progress")
    .delete()
    .eq("subject_id", subjectId);
  if (error) throw error;
}

export async function getCurrentUC(): Promise<number> {
  const { data, error } = await supabase
    .from("grades_curriculum_stats")
    .select("current_uc")
    .maybeSingle();
  if (error) throw error;
  return data?.current_uc ?? 0;
}

export async function setCurrentUC(uc: number): Promise<void> {
  const user = await requireUser();
  const { error } = await supabase
    .from("grades_curriculum_stats")
    .upsert({ user_id: user.id, current_uc: uc });
  if (error) throw error;
}
