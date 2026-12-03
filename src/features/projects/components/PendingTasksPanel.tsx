import { useMemo, useState, type FormEvent, type RefObject } from "react";
import { Link } from "react-router-dom";
import { Check, Star } from "lucide-react";
import { todayIso } from "../../../lib/dates";
import {
  TASK_PRIORITY_META,
  formatDue,
  isDoneColumn,
  projectAccent,
  projectInitials,
  type BoardColumnRow,
  type BoardTaskRow,
  type ProjectRow,
  type TaskPriority,
} from "../types";

export type PendingTask = BoardTaskRow;

interface PendingTasksPanelProps {
  projects: ProjectRow[];
  columns: BoardColumnRow[];
  tasks: BoardTaskRow[];
  canEdit?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  onTogglePin: (task: BoardTaskRow) => void;
  onCompleteTask: (task: BoardTaskRow) => void;
  onQuickAddTask: (fields: {
    projectId: string;
    title: string;
    priority: TaskPriority;
    is_pinned: boolean;
  }) => Promise<void>;
}

type TaskTab = "pinned" | "due" | "all";

const LIMIT = 6;
const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export default function PendingTasksPanel({
  projects,
  columns,
  tasks,
  canEdit = true,
  inputRef,
  onTogglePin,
  onCompleteTask,
  onQuickAddTask,
}: PendingTasksPanelProps) {
  const [tab, setTab] = useState<TaskTab>("pinned");
  const [projectFilter, setProjectFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const [quickTitle, setQuickTitle] = useState("");
  const [quickProjectId, setQuickProjectId] = useState("");
  const [quickPriority, setQuickPriority] = useState<TaskPriority>("high");
  const [adding, setAdding] = useState(false);

  const today = todayIso();
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const columnById = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);

  const effectiveQuickProjectId =
    quickProjectId && projectById.has(quickProjectId)
      ? quickProjectId
      : (projects[0]?.id ?? "");

  const openTasks = useMemo(
    () =>
      tasks.filter((t) => {
        const col = columnById.get(t.column_id);
        return col && projectById.has(t.project_id) && !isDoneColumn(col.name);
      }),
    [tasks, columnById, projectById]
  );

  const scopedTasks = useMemo(
    () =>
      projectFilter === "all"
        ? openTasks
        : openTasks.filter((t) => t.project_id === projectFilter),
    [openTasks, projectFilter]
  );

  const pinnedCount = useMemo(
    () => scopedTasks.filter((t) => t.is_pinned).length,
    [scopedTasks]
  );
  const dueCount = useMemo(
    () => scopedTasks.filter((t) => t.due !== null && t.due <= today).length,
    [scopedTasks, today]
  );

  const sorted = useMemo(() => {
    let list = scopedTasks;
    if (tab === "pinned") {
      list = scopedTasks.filter((t) => t.is_pinned);
    } else if (tab === "due") {
      list = scopedTasks.filter((t) => t.due !== null && t.due <= today);
    }

    return [...list].sort((a, b) => {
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
      const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (pDiff !== 0) return pDiff;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [scopedTasks, tab, today]);

  const visible = showAll ? sorted : sorted.slice(0, LIMIT);

  async function submitQuickTask(e: FormEvent) {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || !effectiveQuickProjectId || adding) return;
    setAdding(true);
    try {
      await onQuickAddTask({
        projectId: effectiveQuickProjectId,
        title,
        priority: quickPriority,
        is_pinned: true,
      });
      setQuickTitle("");
      setTab("pinned");
    } finally {
      setAdding(false);
    }
  }

  return (
    <aside className="bg-surface border border-border rounded-2xl p-4 space-y-3.5 lg:sticky lg:top-20">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
          <h2 className="text-sm font-bold tracking-tight">My Priority Tasks</h2>
        </div>
        <span className="font-mono text-xs text-muted tabular-nums">
          {openTasks.length} open
        </span>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-background border border-border">
        {(
          [
            { id: "pinned", label: `Pinned (${pinnedCount})` },
            { id: "due", label: `Due (${dueCount})` },
            { id: "all", label: `All (${scopedTasks.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === item.id
                ? "bg-surface text-foreground border border-border"
                : "text-muted hover:text-foreground"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Inline Quick Task */}
      {canEdit && projects.length > 0 && (
        <form
          onSubmit={submitQuickTask}
          className="bg-background border border-border focus-within:border-primary rounded-xl p-2.5 space-y-2 transition-colors"
        >
          <input
            ref={inputRef}
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Add a main task across any project..."
            className="w-full bg-transparent text-xs outline-none placeholder:text-muted"
          />
          <div className="flex items-center gap-1.5 flex-wrap">
            <select
              aria-label="Target project"
              value={effectiveQuickProjectId}
              onChange={(e) => setQuickProjectId(e.target.value)}
              className="flex-1 min-w-[120px] bg-surface border border-border rounded-lg px-2 py-1 text-xs outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Task priority"
              value={quickPriority}
              onChange={(e) => setQuickPriority(e.target.value as TaskPriority)}
              className="bg-surface border border-border rounded-lg px-2 py-1 text-xs outline-none"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <button
              type="submit"
              disabled={!quickTitle.trim() || adding}
              className="px-2.5 py-1 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {adding ? "Adding..." : "Pin & Add"}
            </button>
          </div>
        </form>
      )}

      {/* Project scope filter */}
      {projects.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted">Scope</span>
          <select
            aria-label="Filter tasks by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="bg-background border border-border rounded-lg px-2.5 py-1 text-xs outline-none max-w-[200px]"
          >
            <option value="all">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Task list */}
      {visible.length === 0 ? (
        <p className="text-xs text-muted py-5 text-center">
          {tab === "pinned"
            ? "No pinned tasks yet. Star any task to anchor it here."
            : tab === "due"
              ? "Nothing due today or overdue."
              : "All board tasks are completed."}
        </p>
      ) : (
        <ul className="space-y-2">
          {visible.map((task) => {
            const project = projectById.get(task.project_id)!;
            const column = columnById.get(task.column_id)!;
            const accent = projectAccent(project.name);
            const pMeta = TASK_PRIORITY_META[task.priority] ?? TASK_PRIORITY_META.medium;
            const late = task.due !== null && task.due < today;
            const dueToday = task.due === today;

            return (
              <li
                key={task.id}
                className="bg-background border border-border hover:border-primary/45 rounded-xl p-2.5 transition-colors"
              >
                <div className="flex items-start gap-2.5">
                  {canEdit ? (
                    <button
                      onClick={() => onCompleteTask(task)}
                      title="Mark as done"
                      aria-label={`Complete "${task.title || "task"}"`}
                      className="mt-0.5 w-5 h-5 rounded-md border border-border hover:border-emerald-400 hover:bg-emerald-400/10 flex items-center justify-center shrink-0 transition-colors group"
                    >
                      <Check className="w-3 h-3 text-emerald-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>
                  ) : null}

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/projects/${project.id}?tab=board`}
                        className="text-xs font-medium leading-snug hover:text-primary-hover transition-colors line-clamp-2"
                      >
                        {task.title || "Untitled task"}
                      </Link>
                      {canEdit && (
                        <button
                          onClick={() => onTogglePin(task)}
                          title={task.is_pinned ? "Unpin task" : "Pin to Priority Tasks"}
                          aria-label={task.is_pinned ? "Unpin task" : "Pin task"}
                          className={`shrink-0 p-0.5 rounded transition-colors ${
                            task.is_pinned
                              ? "text-amber-400"
                              : "text-muted hover:text-amber-400"
                          }`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${task.is_pinned ? "fill-amber-400" : ""}`}
                          />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: pMeta.dotColor }}
                          title={`${pMeta.label} priority`}
                        />
                        <span
                          className="font-mono font-semibold shrink-0"
                          style={{ color: accent }}
                          title={project.name}
                        >
                          {projectInitials(project.name)}
                        </span>
                        <span className="truncate">{column.name}</span>
                      </span>

                      {task.due && (
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${
                            late
                              ? "bg-red-500/15 text-red-400"
                              : dueToday
                                ? "bg-amber-400/15 text-amber-300"
                                : "bg-surface text-muted border border-border"
                          }`}
                        >
                          {late ? "Overdue" : dueToday ? "Today" : formatDue(task.due)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {sorted.length > LIMIT && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="w-full py-1.5 text-xs font-medium text-muted hover:text-foreground border border-border rounded-lg transition-colors"
        >
          {showAll ? `Show top ${LIMIT}` : `Show all ${sorted.length} tasks`}
        </button>
      )}
    </aside>
  );
}
