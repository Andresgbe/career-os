import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bot,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import ConfirmDialog from "../../components/ConfirmDialog";
import { errorMessage } from "../../lib/errors";
import { addTask, deleteTask, getTasks, updateTask } from "./api";
import Checklist from "./Checklist";
import { renderMarkdown, TASK_MD_CLASS } from "./markdown";
import {
  caracasToday,
  checklistProgress,
  formatDue,
  isOverdue,
  PRIORITY_BADGE_CLASS,
  PRIORITY_LABEL,
  sortDone,
  sortOpen,
  STATUS_CLASS,
  STATUS_LABEL,
  STATUS_ORDER,
  timeAgo,
  type ChecklistItem,
  type TaskFields,
  type TaskPriority,
  type TaskRow,
  type TaskStatus,
} from "./types";

type Filter = "abiertas" | "hechas" | "todas";

// Cada cuánto se vuelve a leer la lista, para ver lo que el asistente fue
// marcando desde el chat sin tener que recargar.
const REFRESH_MS = 30000;

const EMPTY_DRAFT: TaskFields = {
  title: "",
  details: "",
  priority: "media",
  due_date: null,
  checklist: [],
};

const inputClass =
  "w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 focus:outline-none focus:border-primary transition-colors";

/**
 * Tareas que Andrés le deja al asistente. El asistente las ve por MCP
 * (tasks_list), avanza con ellas y deja su reporte con task_update; acá se
 * lleva el control.
 */
export default function TasksPanel() {
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("abiertas");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<TaskFields>(EMPTY_DRAFT);
  const [showChecklist, setShowChecklist] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const [deleting, setDeleting] = useState<TaskRow | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const rows = await getTasks();
      setTasks(rows);
      setError("");
    } catch (e) {
      setError(errorMessage(e, "No pude cargar las tareas"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const refresh = () =>
      getTasks()
        .then((rows) => {
          if (cancelled) return;
          setTasks(rows);
          setError("");
        })
        .catch((e) => !cancelled && setError(errorMessage(e, "No pude cargar las tareas")))
        .finally(() => !cancelled && setLoading(false));
    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const replace = (row: TaskRow) =>
    setTasks((prev) => prev.map((t) => (t.id === row.id ? row : t)));

  const open = useMemo(() => tasks.filter((t) => t.status !== "hecha").sort(sortOpen), [tasks]);
  const done = useMemo(() => tasks.filter((t) => t.status === "hecha").sort(sortDone), [tasks]);
  const inProgressCount = useMemo(
    () => open.filter((t) => t.status === "en_curso").length,
    [open]
  );
  const overdueCount = useMemo(() => open.filter((t) => isOverdue(t)).length, [open]);

  const baseVisible = useMemo(
    () => (filter === "abiertas" ? open : filter === "hechas" ? done : [...open, ...done]),
    [filter, open, done]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return baseVisible;
    return baseVisible.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.details.toLowerCase().includes(q) ||
        t.result.toLowerCase().includes(q)
    );
  }, [baseVisible, search]);

  async function submitNewTask() {
    const title = draft.title.trim();
    if (!title || saving) return;
    setSaving(true);
    try {
      const maxOrder = tasks.reduce((m, t) => Math.max(m, t.sort_order), 0);
      const row = await addTask({ ...draft, title, details: draft.details.trim() }, maxOrder + 1);
      setTasks((prev) => [...prev, row]);
      setDraft(EMPTY_DRAFT);
      setShowChecklist(false);
      if (filter === "hechas") setFilter("abiertas");
    } catch (err) {
      setError(errorMessage(err, "No pude guardar la tarea"));
    } finally {
      setSaving(false);
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    await submitNewTask();
  }

  async function setStatus(task: TaskRow, status: TaskStatus) {
    try {
      replace(await updateTask(task.id, { status }));
    } catch (err) {
      setError(errorMessage(err, "No pude cambiar el estado"));
    }
  }

  async function handleDelete(task: TaskRow) {
    setDeleting(null);
    try {
      await deleteTask(task.id);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
    } catch (err) {
      setError(errorMessage(err, "No pude borrar la tarea"));
    }
  }

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "abiertas", label: "Abiertas", count: open.length },
    { id: "hechas", label: "Hechas", count: done.length },
    { id: "todas", label: "Todas", count: tasks.length },
  ];

  const checklistCount = draft.checklist?.length ?? 0;

  return (
    <div className="space-y-5">
      {/* Header & KPI Strip */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary-hover">
              ASISTENTE · GESTOR DE TAREAS
            </p>
            <h2 className="text-xl font-bold tracking-tight">Tareas para el asistente</h2>
            <p className="text-sm text-muted">
              Déjale instrucciones claras y sigue su avance. En el chat, pídele por ejemplo{" "}
              <span className="text-foreground font-medium">&quot;revisa mis tareas pendientes&quot;</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => load()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-surface hover:bg-surface-hover text-xs font-medium shrink-0 transition-colors disabled:opacity-60"
            title="Volver a cargar"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-primary-hover" : ""}`} />
            Actualizar
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted">Abiertas</p>
            <p className="text-lg font-bold tabular-nums mt-0.5">{open.length}</p>
          </div>
          <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
              En curso
            </p>
            <p className="text-lg font-bold tabular-nums mt-0.5">{inProgressCount}</p>
          </div>
          <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Completadas
            </p>
            <p className="text-lg font-bold tabular-nums mt-0.5">{done.length}</p>
          </div>
          <div className="bg-surface border border-border rounded-xl px-3.5 py-2.5">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  overdueCount > 0 ? "bg-rose-400" : "bg-muted/50"
                }`}
              />
              Vencidas
            </p>
            <p
              className={`text-lg font-bold tabular-nums mt-0.5 ${
                overdueCount > 0 ? "text-rose-300" : ""
              }`}
            >
              {overdueCount}
            </p>
          </div>
        </div>
      </div>

      {/* Always-Visible Task Composer */}
      <form
        onSubmit={handleAdd}
        className="bg-surface border border-border focus-within:border-primary/60 rounded-2xl p-4 sm:p-5 space-y-3 transition-colors"
      >
        <div className="space-y-2.5">
          <input
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="Nueva tarea (ej. Prepara el guion del video del lunes)"
            className={`${inputClass} text-sm sm:text-base font-medium`}
            maxLength={300}
          />
          <textarea
            value={draft.details}
            onChange={(e) => setDraft({ ...draft, details: e.target.value })}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                submitNewTask();
              }
            }}
            placeholder="Descripción o contexto (admite Markdown): qué hay que hacer, links, entregable esperado…"
            rows={2}
            className={`${inputClass} resize-y`}
          />
        </div>

        {showChecklist && (
          <div className="rounded-xl border border-border bg-background px-3.5 py-2.5">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted mb-1.5 flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" />
              Subtareas iniciales
            </p>
            <Checklist
              items={draft.checklist ?? []}
              onChange={(checklist) => setDraft({ ...draft, checklist })}
              compact
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-border/70">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-background border border-border"
              role="group"
              aria-label="Prioridad"
            >
              {(["alta", "media", "baja"] as TaskPriority[]).map((p) => {
                const active = draft.priority === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setDraft({ ...draft, priority: p })}
                    aria-pressed={active}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? PRIORITY_BADGE_CLASS[p]
                        : "border-transparent text-muted hover:text-foreground"
                    }`}
                  >
                    {PRIORITY_LABEL[p]}
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-background border border-border text-xs text-muted hover:border-primary/40 transition-colors">
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              <input
                type="date"
                aria-label="Fecha límite"
                value={draft.due_date ?? ""}
                onChange={(e) => setDraft({ ...draft, due_date: e.target.value || null })}
                className="bg-transparent text-xs text-foreground focus:outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowChecklist((v) => !v)}
              aria-expanded={showChecklist}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                showChecklist || checklistCount > 0
                  ? "bg-primary/12 border-primary/30 text-primary-hover"
                  : "bg-background border-border text-muted hover:text-foreground"
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Subtareas</span>
              {checklistCount > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-primary/20 text-primary-hover tabular-nums">
                  {checklistCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="submit"
            disabled={!draft.title.trim() || saving}
            aria-label="Agregar tarea"
            className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-medium disabled:opacity-40 transition-colors ml-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? "Guardando…" : "Agregar tarea"}</span>
          </button>
        </div>
      </form>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-surface border border-border rounded-xl p-1">
          {filters.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? "bg-primary text-white shadow-sm"
                    : "text-muted hover:text-foreground hover:bg-surface-hover"
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? "text-white/80" : "text-muted"
                  }`}
                >
                  {f.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar tareas..."
            className="w-full bg-surface border border-border rounded-xl pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted/60 focus:outline-none focus:border-primary transition-colors"
          />
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/40 text-red-400 px-4 py-3 rounded-xl text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted py-6">Cargando…</p>
      ) : visible.length === 0 ? (
        <div className="text-center py-12 px-4 border border-dashed border-border rounded-2xl bg-surface/40">
          <p className="text-sm text-muted">
            {search.trim()
              ? "No hay tareas que coincidan con esa búsqueda."
              : filter === "hechas"
                ? "Todavía no hay tareas hechas."
                : "No hay tareas abiertas. Escribe una arriba para dejársela al asistente."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visible.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              onToggle={() => setStatus(task, task.status === "hecha" ? "pendiente" : "hecha")}
              onChecklist={async (checklist) => {
                replace({ ...task, checklist });
                try {
                  replace(await updateTask(task.id, { checklist }));
                } catch (err) {
                  setError(
                    errorMessage(err, "No pude guardar las subtareas (¿corriste el BLOQUE 32?)")
                  );
                  load();
                }
              }}
              onStatus={(s) => setStatus(task, s)}
              onEdit={() => setEditing(task)}
              onDelete={() => setDeleting(task)}
            />
          ))}
        </ul>
      )}

      {editing && (
        <TaskEditModal
          task={editing}
          onClose={() => setEditing(null)}
          onSaved={(row) => {
            replace(row);
            setEditing(null);
          }}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Borrar tarea"
          message={`¿Borrar "${deleting.title}"? No se puede deshacer.`}
          confirmLabel="Borrar"
          onConfirm={() => handleDelete(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

// ============================================
// UNA TAREA
// ============================================

function TaskItem({
  task,
  onToggle,
  onChecklist,
  onStatus,
  onEdit,
  onDelete,
}: {
  task: TaskRow;
  onToggle: () => void;
  onChecklist: (items: ChecklistItem[]) => void;
  onStatus: (s: TaskStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const isDone = task.status === "hecha";
  const overdue = isOverdue(task, caracasToday());
  const [expanded, setExpanded] = useState(false);
  const progress = checklistProgress(task.checklist);
  const hasMore = !!task.details || progress.total > 0 || !!task.result;
  const html = useMemo(
    () => (expanded && task.details ? renderMarkdown(task.details) : ""),
    [expanded, task.details]
  );

  const accentBorder = isDone
    ? "border-l-emerald-500/70"
    : overdue || task.priority === "alta"
      ? "border-l-rose-400/80"
      : task.status === "en_curso"
        ? "border-l-sky-400/80"
        : task.status === "bloqueada"
          ? "border-l-amber-400/80"
          : "border-l-border";

  return (
    <li
      onClick={onEdit}
      onKeyDown={(e) =>
        e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && onEdit()
      }
      tabIndex={0}
      role="button"
      aria-label={`Abrir tarea: ${task.title}`}
      className={`group cursor-pointer bg-surface border border-border border-l-2 ${accentBorder} hover:border-primary/45 rounded-2xl p-4 space-y-2.5 transition-all focus:outline-none focus-visible:border-primary`}
    >
      {/* Top row: check + title + inline controls */}
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          aria-label={isDone ? "Marcar como pendiente" : "Marcar como hecha"}
          className={`mt-0.5 w-5 h-5 shrink-0 rounded-full border flex items-center justify-center transition-colors ${
            isDone ? "bg-emerald-500 border-emerald-500" : "border-muted/50 hover:border-primary"
          }`}
        >
          {isDone && <Check className="w-3.5 h-3.5 text-white" />}
        </button>

        <div className="flex-1 min-w-0">
          <h3
            className={`text-sm sm:text-[15px] font-semibold leading-snug break-words ${
              isDone ? "line-through text-muted" : ""
            }`}
          >
            {task.title}
          </h3>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <select
            value={task.status}
            onChange={(e) => onStatus(e.target.value as TaskStatus)}
            aria-label="Estado"
            className={`text-[11px] font-medium rounded-lg px-2.5 py-1 border-0 cursor-pointer focus:outline-none ${STATUS_CLASS[task.status]}`}
          >
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s} className="bg-surface text-foreground">
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Contraer" : "Ver detalle"}
            aria-expanded={expanded}
            title={hasMore ? "Ver detalle" : "Ver detalle y agregar subtareas"}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${expanded ? "rotate-180" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="Borrar tarea"
            className="p-1.5 rounded-lg text-muted opacity-70 sm:opacity-0 group-hover:opacity-100 hover:text-red-400 hover:bg-surface-hover transition-all"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Description preview */}
      {!expanded && task.details && (
        <p className="pl-8 text-xs sm:text-[13px] text-muted leading-relaxed line-clamp-2 whitespace-pre-line">
          {task.details}
        </p>
      )}

      {/* Metadata pills row */}
      <div className="pl-8 flex flex-wrap items-center gap-2 text-[11px]">
        {!isDone && (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full border font-medium ${PRIORITY_BADGE_CLASS[task.priority]}`}
          >
            {PRIORITY_LABEL[task.priority]}
          </span>
        )}

        {task.due_date && (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
              overdue
                ? "bg-rose-500/12 border-rose-500/30 text-rose-300 font-medium"
                : "bg-background border-border text-muted"
            }`}
            title={overdue ? "Vencida" : "Fecha límite"}
          >
            <CalendarDays className="w-3 h-3" />
            {formatDue(task.due_date)}
            {overdue && " · vencida"}
          </span>
        )}

        {progress.total > 0 && (
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border tabular-nums ${
              progress.done === progress.total
                ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-300"
                : "bg-background border-border text-muted"
            }`}
            title="Subtareas completadas"
          >
            <ListChecks className="w-3 h-3" />
            {progress.done}/{progress.total}
            <span className="w-10 h-1 rounded-full bg-surface-hover overflow-hidden">
              <span
                className="block h-full bg-emerald-500 transition-all"
                style={{ width: `${(progress.done / progress.total) * 100}%` }}
              />
            </span>
          </span>
        )}

        {task.updated_by === "agent" && (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/12 border border-primary/25 text-primary-hover font-medium"
            title="El asistente fue el último en tocarla"
          >
            <Bot className="w-3 h-3" />
            Asistente
          </span>
        )}

        <span className="inline-flex items-center gap-1 text-muted ml-auto">
          <Clock className="w-3 h-3" />
          {timeAgo(task.updated_at)}
        </span>
      </div>

      {/* Assistant report callout */}
      {!expanded && task.result && (
        <div className="ml-8 rounded-xl bg-primary/5 border border-primary/20 px-3.5 py-2.5 space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-primary-hover flex items-center gap-1.5">
            <Bot className="w-3 h-3" />
            Reporte del asistente
          </p>
          <p className="text-xs text-foreground whitespace-pre-line line-clamp-4">{task.result}</p>
        </div>
      )}

      {/* Expanded panel */}
      {expanded && (
        <div
          className="ml-8 pt-2.5 border-t border-border/70 space-y-3"
          onClick={(e) => e.stopPropagation()}
        >
          {task.details && (
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted mb-1">
                Descripción
              </p>
              <div
                className={`${TASK_MD_CLASS} bg-background border border-border rounded-xl px-3.5 py-2.5`}
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
          )}

          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted mb-1">
              Subtareas
            </p>
            <div className="bg-background border border-border rounded-xl px-3.5 py-2">
              <Checklist items={task.checklist} onChange={onChecklist} />
            </div>
          </div>

          {task.result && (
            <div className="rounded-xl bg-primary/5 border border-primary/20 px-3.5 py-2.5 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-primary-hover flex items-center gap-1.5">
                <Bot className="w-3 h-3" />
                Reporte del asistente
              </p>
              <p className="text-xs text-foreground whitespace-pre-line">{task.result}</p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
            <p className="text-[11px] text-muted">
              Creada {timeAgo(task.created_at)}
              {task.updated_at !== task.created_at && ` · actualizada ${timeAgo(task.updated_at)}`}
              {task.completed_at && ` · terminada ${timeAgo(task.completed_at)}`}
            </p>
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-hover hover:bg-border text-xs font-medium transition-colors"
            >
              <Pencil className="w-3 h-3" />
              Editar
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

// ============================================
// EDITAR
// ============================================

function TaskEditModal({
  task,
  onClose,
  onSaved,
}: {
  task: TaskRow;
  onClose: () => void;
  onSaved: (row: TaskRow) => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [details, setDetails] = useState(task.details);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [dueDate, setDueDate] = useState(task.due_date ?? "");
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [result, setResult] = useState(task.result);
  const [checklist, setChecklist] = useState<ChecklistItem[]>(task.checklist);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save() {
    if (!title.trim()) {
      setError("La tarea necesita un título.");
      return;
    }
    setSaving(true);
    try {
      const row = await updateTask(task.id, {
        title: title.trim(),
        details: details.trim(),
        priority,
        due_date: dueDate || null,
        result: result.trim(),
        ...(JSON.stringify(checklist) !== JSON.stringify(task.checklist) ? { checklist } : {}),
        ...(status !== task.status ? { status } : {}),
      });
      onSaved(row);
    } catch (e) {
      setError(errorMessage(e, "No pude guardar los cambios"));
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-surface border border-border rounded-2xl w-full max-w-6xl max-h-[92dvh] overflow-y-auto space-y-5 p-5 sm:p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1 pr-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary-hover">
            EDITAR TAREA
          </p>
          <h3 className="text-lg font-semibold">Detalle y seguimiento</h3>
        </div>

        <label className="block text-xs text-muted space-y-1">
          Título
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={`${inputClass} text-base font-medium`}
            maxLength={300}
          />
        </label>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="text-xs text-muted space-y-1">
            <div className="flex items-center justify-between">
              <span>Descripción (Markdown)</span>
              <span className="flex gap-1">
                {[false, true].map((p) => (
                  <button
                    key={String(p)}
                    type="button"
                    onClick={() => setPreview(p)}
                    className={`px-2 py-0.5 rounded-lg ${
                      preview === p ? "bg-surface-hover text-foreground" : "hover:text-foreground"
                    }`}
                  >
                    {p ? "Vista previa" : "Escribir"}
                  </button>
                ))}
              </span>
            </div>
            {preview ? (
              <div
                className={`${TASK_MD_CLASS} min-h-[10rem] lg:min-h-[22rem] rounded-xl border border-border bg-background px-3.5 py-2.5`}
                dangerouslySetInnerHTML={{
                  __html: details.trim()
                    ? renderMarkdown(details)
                    : "<p class='text-muted'>Sin descripción.</p>",
                }}
              />
            ) : (
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={9}
                placeholder="Qué hay que hacer, contexto, links, cómo saber que está lista…"
                className={`${inputClass} resize-y lg:min-h-[22rem]`}
              />
            )}
          </div>

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
              <label className="text-xs text-muted space-y-1">
                Estado
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className={inputClass}
                >
                  {STATUS_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-muted space-y-1">
                Prioridad
                <PrioritySelect value={priority} onChange={setPriority} />
              </label>
              <label className="text-xs text-muted space-y-1">
                Fecha límite
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>

            <div className="text-xs text-muted space-y-1">
              Subtareas
              <div className="rounded-xl border border-border bg-background px-3.5 py-2.5">
                <Checklist items={checklist} onChange={setChecklist} />
              </div>
            </div>

            <label className="block text-xs text-muted space-y-1">
              Reporte del asistente
              <textarea
                value={result}
                onChange={(e) => setResult(e.target.value)}
                rows={6}
                placeholder="Lo escribe el asistente al avanzar o terminar."
                className={`${inputClass} resize-y`}
              />
            </label>
          </div>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex sm:justify-end pt-1">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-semibold disabled:opacity-50 transition-colors"
          >
            {saving ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </div>
    </div>
  );
}

function PrioritySelect({
  value,
  onChange,
}: {
  value: TaskPriority;
  onChange: (p: TaskPriority) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as TaskPriority)}
      className={inputClass}
    >
      {(["alta", "media", "baja"] as TaskPriority[]).map((p) => (
        <option key={p} value={p}>
          {PRIORITY_LABEL[p]}
        </option>
      ))}
    </select>
  );
}
