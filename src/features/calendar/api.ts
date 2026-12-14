import { supabase } from "../../lib/supabase";
import type { CalendarEvent, EventFields, EventKind, EventRepeat } from "./types";

const REPEAT_STORAGE_KEY = "calendar-repeat-overrides";

function readRepeatOverrides(): Record<string, EventRepeat> {
  try {
    const raw = localStorage.getItem(REPEAT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, EventRepeat>) : {};
  } catch {
    return {};
  }
}

function writeRepeatOverride(id: string, repeat: EventRepeat) {
  try {
    const map = readRepeatOverrides();
    map[id] = repeat;
    localStorage.setItem(REPEAT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // private mode
  }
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

async function requireUser() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return user;
}

function normalize(row: Record<string, unknown>): CalendarEvent {
  const kind = row.kind;
  const id = String(row.id);
  const repeat: EventRepeat =
    row.repeat === "monthly" || row.repeat === "none"
      ? (row.repeat as EventRepeat)
      : (readRepeatOverrides()[id] ?? "none");
  return {
    id,
    title: String(row.title ?? ""),
    notes: String(row.notes ?? ""),
    event_date: String(row.event_date ?? ""),
    event_time: String(row.event_time ?? "").slice(0, 5),
    kind: kind === "tarea" || kind === "evento" ? (kind as EventKind) : "recordatorio",
    repeat,
    done: row.done === true,
    created_at: String(row.created_at ?? ""),
  };
}

/** Eventos entre dos fechas (YYYY-MM-DD, inclusivo) más los mensuales iniciados antes de `to`. */
export async function getEvents(from: string, to: string): Promise<CalendarEvent[]> {
  const res = await supabase
    .from("calendar_events")
    .select("*")
    .or(`and(event_date.gte.${from},event_date.lte.${to}),and(repeat.eq.monthly,event_date.lte.${to})`)
    .order("event_date");

  if (res.error && isMissingColumnError(res.error)) {
    const fallback = await supabase
      .from("calendar_events")
      .select("*")
      .gte("event_date", from)
      .lte("event_date", to)
      .order("event_date");
    if (fallback.error) throw fallback.error;
    return (fallback.data ?? []).map(normalize);
  }

  if (res.error) throw res.error;
  return (res.data ?? []).map(normalize);
}

export async function addEvent(fields: EventFields): Promise<CalendarEvent> {
  const user = await requireUser();
  const res = await supabase
    .from("calendar_events")
    .insert({ user_id: user.id, ...fields })
    .select("*")
    .single();
  if (res.error && isMissingColumnError(res.error)) {
    const { repeat, ...rest } = fields;
    const retry = await supabase
      .from("calendar_events")
      .insert({ user_id: user.id, ...rest })
      .select("*")
      .single();
    if (retry.error) throw retry.error;
    writeRepeatOverride(String(retry.data.id), repeat);
    return normalize(retry.data);
  }
  if (res.error) throw res.error;
  return normalize(res.data);
}

export async function updateEvent(
  id: string,
  fields: Partial<EventFields> & { done?: boolean }
): Promise<CalendarEvent> {
  const res = await supabase
    .from("calendar_events")
    .update(fields)
    .eq("id", id)
    .select("*")
    .single();
  if (res.error && isMissingColumnError(res.error)) {
    const { repeat, ...rest } = fields;
    if (repeat !== undefined) writeRepeatOverride(id, repeat);
    const retry = await supabase
      .from("calendar_events")
      .update(rest)
      .eq("id", id)
      .select("*")
      .single();
    if (retry.error) throw retry.error;
    return normalize(retry.data);
  }
  if (res.error) throw res.error;
  return normalize(res.data);
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from("calendar_events").delete().eq("id", id);
  if (error) throw error;
}
