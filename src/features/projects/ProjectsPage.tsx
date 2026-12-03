import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { todayIso } from "../../lib/dates";
import { usePermissions } from "../../hooks/usePermissions";
import ProjectCard from "./components/ProjectCard";
import ProjectTable from "./components/ProjectTable";
import ProjectPipeline from "./components/ProjectPipeline";
import ProjectModal from "./components/ProjectModal";
import PendingTasksPanel from "./components/PendingTasksPanel";
import {
  addBoardColumn,
  addBoardTask,
  getAllUnreadCounts,
  getBoardSummaries,
  getDossierPaymentSummaries,
  getProjectAccess,
  getProjects,
  moveBoardTasks,
  updateBoardTask,
  updateProjectStatus,
} from "./api";
import {
  DEFAULT_BOARD_COLUMNS,
  isDoneColumn,
  normalizeCurrencyGroup,
  type BoardColumnRow,
  type BoardTaskRow,
  type DossierPaymentSummary,
  type ProjectAccess,
  type ProjectRow,
  type ProjectStatus,
  type TaskPriority,
} from "./types";

type ViewMode = "cards" | "table" | "pipeline";
type FilterMode = "all" | "active" | "review" | "risk" | "portal";

const VIEW_KEY = "projects-view";

export default function ProjectsPage() {
  const navigate = useNavigate();
  const { isAdmin, canEdit } = usePermissions();
  const canEditProjects = isAdmin || canEdit("projects");

  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [boardColumns, setBoardColumns] = useState<BoardColumnRow[]>([]);
  const [boardTasks, setBoardTasks] = useState<BoardTaskRow[]>([]);
  const [access, setAccess] = useState<Record<string, ProjectAccess>>({});
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [paymentSummaries, setPaymentSummaries] = useState<
    Record<string, DossierPaymentSummary>
  >({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [view, setView] = useState<ViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      if (saved === "table" || saved === "pipeline") return saved;
      return "cards";
    } catch {
      return "cards";
    }
  });

  const quickTaskInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      // private mode
    }
  }, [view]);

  useEffect(() => {
    getProjects()
      .then(setProjects)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));

    getBoardSummaries()
      .then(({ columns, tasks }) => {
        setBoardColumns(columns);
        setBoardTasks(tasks);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    getProjectAccess().then(setAccess).catch(() => {});
    getAllUnreadCounts().then(setUnreadCounts).catch(() => {});
    getDossierPaymentSummaries().then(setPaymentSummaries).catch(() => {});
  }, [isAdmin]);

  const today = todayIso();

  const columnById = useMemo(
    () => new Map(boardColumns.map((c) => [c.id, c])),
    [boardColumns]
  );

  const overdueProjectIds = useMemo(() => {
    const ids = new Set<string>();
    for (const t of boardTasks) {
      const col = columnById.get(t.column_id);
      if (col && !isDoneColumn(col.name) && t.due && t.due < today) {
        ids.add(t.project_id);
      }
    }
    return ids;
  }, [boardTasks, columnById, today]);

  const visibleProjects = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === "active" && p.status !== "active") return false;
      if (filter === "review" && p.status !== "review") return false;
      if (filter === "risk" && !overdueProjectIds.has(p.id)) return false;
      if (filter === "portal" && (access[p.id] ?? "private") === "private") {
        return false;
      }
      if (needle) {
        const hay = `${p.name} ${p.client} ${p.tech_stack.join(" ")}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [projects, search, filter, overdueProjectIds, access]);

  const kpis = useMemo(() => {
    const open = boardTasks.filter((t) => {
      const col = columnById.get(t.column_id);
      return col ? !isDoneColumn(col.name) : true;
    });
    const doneCount = boardTasks.length - open.length;
    const pinnedCount = open.filter((t) => t.is_pinned).length;
    const urgentCount = open.filter((t) => t.due !== null && t.due <= today).length;
    const completionPct =
      boardTasks.length > 0 ? Math.round((doneCount / boardTasks.length) * 100) : 0;
    const portalCount = Object.values(access).filter((a) => a !== "private").length;

    let revPaid = 0;
    let revTotal = 0;
    for (const summary of Object.values(paymentSummaries)) {
      if (normalizeCurrencyGroup(summary.currency) === "usd") {
        revPaid += summary.paid;
        revTotal += summary.total;
      }
    }
    const unreadTotal = Object.values(unreadCounts).reduce((s, n) => s + n, 0);

    return {
      openCount: open.length,
      doneCount,
      totalTasks: boardTasks.length,
      pinnedCount,
      urgentCount,
      completionPct,
      portalCount,
      revPaid: Math.round(revPaid * 100) / 100,
      revTotal: Math.round(revTotal * 100) / 100,
      unreadTotal,
    };
  }, [boardTasks, columnById, today, access, paymentSummaries, unreadCounts]);

  const openProject = (project: ProjectRow, tab?: string) => {
    navigate(tab ? `/projects/${project.id}?tab=${tab}` : `/projects/${project.id}`);
  };

  const handleSaved = (saved: ProjectRow) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
    });
    setShowModal(false);
  };

  const handleDeleted = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setShowModal(false);
  };

  async function handleTogglePin(task: BoardTaskRow) {
    const nextPinned = !task.is_pinned;
    setBoardTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, is_pinned: nextPinned } : t))
    );
    try {
      await updateBoardTask(task.id, { is_pinned: nextPinned });
    } catch (err) {
      setBoardTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, is_pinned: task.is_pinned } : t))
      );
      setError(err instanceof Error ? err.message : "Could not update task");
    }
  }

  async function handleCompleteTask(task: BoardTaskRow) {
    const pCols = boardColumns
      .filter((c) => c.project_id === task.project_id)
      .sort((a, b) => a.sort_order - b.sort_order);
    const doneCol =
      pCols.find((c) => isDoneColumn(c.name)) ?? pCols[pCols.length - 1];
    if (!doneCol || doneCol.id === task.column_id) return;

    const nextOrder = boardTasks.filter((t) => t.column_id === doneCol.id).length;
    const prevTasks = boardTasks;
    setBoardTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? { ...t, column_id: doneCol.id, sort_order: nextOrder }
          : t
      )
    );
    try {
      await moveBoardTasks([
        { id: task.id, column_id: doneCol.id, sort_order: nextOrder },
      ]);
    } catch (err) {
      setBoardTasks(prevTasks);
      setError(err instanceof Error ? err.message : "Could not complete task");
    }
  }

  async function handleQuickAddTask(fields: {
    projectId: string;
    title: string;
    priority: TaskPriority;
    is_pinned: boolean;
  }) {
    let pCols = boardColumns
      .filter((c) => c.project_id === fields.projectId)
      .sort((a, b) => a.sort_order - b.sort_order);

    if (pCols.length === 0) {
      const createdCols = await Promise.all(
        DEFAULT_BOARD_COLUMNS.map((c, i) =>
          addBoardColumn(fields.projectId, c.name, c.color, i)
        )
      );
      setBoardColumns((prev) => [...prev, ...createdCols]);
      pCols = createdCols;
    }

    const targetCol =
      pCols.find((c) => !isDoneColumn(c.name)) ?? pCols[0];
    const sortOrder = boardTasks.filter((t) => t.column_id === targetCol.id).length;

    const created = await addBoardTask(
      fields.projectId,
      targetCol.id,
      fields.title,
      sortOrder,
      { priority: fields.priority, is_pinned: fields.is_pinned }
    );
    setBoardTasks((prev) => [created, ...prev]);
  }

  async function handleChangeStage(projectId: string, status: ProjectStatus) {
    const prevProjects = projects;
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, status } : p))
    );
    try {
      await updateProjectStatus(projectId, status);
    } catch (err) {
      setProjects(prevProjects);
      setError(err instanceof Error ? err.message : "Could not update stage");
    }
  }

  if (loading) return <p className="text-sm text-muted">Loading projects...</p>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
            AGENCY CRM · DELIVERY COMMAND CENTER
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Projects</h1>
          <p className="text-sm text-muted">
            {isAdmin
              ? "Manage active client work, delivery progress, and your pinned priority tasks."
              : "Projects shared with you."}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canEditProjects && projects.length > 0 && (
            <button
              onClick={() => {
                quickTaskInputRef.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                });
                quickTaskInputRef.current?.focus();
              }}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-surface border border-border hover:border-primary/50 text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4 text-primary" />
              Quick Task
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Project
            </button>
          )}
        </div>
      </header>

      {/* 4 Live KPI Cards */}
      {isAdmin && (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="bg-surface border border-border rounded-2xl p-4 space-y-1">
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-muted">
              Active Projects
            </p>
            <p className="text-2xl font-bold tabular-nums">{projects.length}</p>
            <p className="text-xs text-muted">
              {kpis.portalCount} client portals enabled
            </p>
          </div>

          <div className="bg-surface border border-border rounded-2xl p-4 space-y-1">
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-muted">
              Priority & Due
            </p>
            <p className="text-2xl font-bold tabular-nums">
              {kpis.openCount}{" "}
              <span className="text-sm font-normal text-muted">open</span>
            </p>
            <p className="text-xs text-muted">
              <span className="text-primary-hover font-medium">
                {kpis.pinnedCount} pinned
              </span>{" "}
              ·{" "}
              <span className="text-amber-300 font-medium">
                {kpis.urgentCount} due / late
              </span>
            </p>
          </div>

          <div className="bg-surface border border-border rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs uppercase tracking-[0.08em] text-muted">
                Delivery Health
              </p>
              <span className="text-sm font-bold tabular-nums text-emerald-400">
                {kpis.completionPct}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-background overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${kpis.completionPct}%` }}
              />
            </div>
            <p className="text-xs text-muted tabular-nums">
              {kpis.doneCount} of {kpis.totalTasks} tasks completed
            </p>
          </div>

          <div className="bg-surface border border-border rounded-2xl p-4 space-y-1">
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-muted">
              Client Revenue
            </p>
            <p className="text-2xl font-bold tabular-nums">
              ${kpis.revPaid.toLocaleString("en-US")}{" "}
              <span className="text-sm font-normal text-muted">
                / ${kpis.revTotal.toLocaleString("en-US")}
              </span>
            </p>
            <p className="text-xs text-muted tabular-nums">
              ${Math.max(0, kpis.revTotal - kpis.revPaid).toLocaleString("en-US")}{" "}
              pending · {kpis.unreadTotal} unread msgs
            </p>
          </div>
        </section>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-4 rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* 12-column CRM Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            canEditProjects ? "lg:col-span-8" : "lg:col-span-12"
          } space-y-4 min-w-0`}
        >
          {/* Search + View Switcher + Filter Pills */}
          <div className="bg-surface border border-border rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <label className="flex-1 min-w-[200px] flex items-center gap-2 h-10 px-3 rounded-xl bg-background border border-border focus-within:border-primary transition-colors">
                <Search className="w-4 h-4 text-muted shrink-0" />
                <span className="sr-only">Search projects</span>
                <input
                  type="search"
                  placeholder="Search projects, clients, or tech stack..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="flex-1 min-w-0 bg-transparent outline-none text-xs placeholder:text-muted"
                />
              </label>

              <div className="flex gap-1 p-1 rounded-xl bg-background border border-border">
                {(
                  [
                    { id: "cards", label: "Cards" },
                    { id: "table", label: "Table" },
                    { id: "pipeline", label: "Pipeline" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setView(mode.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      view === mode.id
                        ? "bg-surface text-foreground border border-border"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {isAdmin && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "active", label: "Active" },
                    { id: "review", label: "In Review" },
                    { id: "risk", label: "At Risk (Overdue)" },
                    { id: "portal", label: "Client Portal" },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    onClick={() => setFilter(chip.id)}
                    className={`px-2.5 py-1 rounded-full text-xs transition-colors ${
                      filter === chip.id
                        ? "bg-primary/15 text-primary-hover border border-primary/40 font-medium"
                        : "bg-background text-muted border border-border hover:text-foreground"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Projects Directory */}
          {visibleProjects.length === 0 ? (
            <div className="bg-surface border border-border rounded-2xl p-8 text-center text-xs text-muted">
              {projects.length === 0
                ? "No projects yet. Create your first project to get started."
                : "No projects match your current search or filter."}
            </div>
          ) : view === "table" ? (
            <ProjectTable
              projects={visibleProjects}
              columns={boardColumns}
              tasks={boardTasks}
              access={isAdmin ? access : null}
              paymentSummaries={isAdmin ? paymentSummaries : undefined}
              unreadCounts={isAdmin ? unreadCounts : undefined}
              onOpen={(p) => openProject(p)}
            />
          ) : view === "pipeline" ? (
            <ProjectPipeline
              projects={visibleProjects}
              columns={boardColumns}
              tasks={boardTasks}
              paymentSummaries={isAdmin ? paymentSummaries : undefined}
              canManage={isAdmin}
              onOpen={(p) => openProject(p)}
              onChangeStage={handleChangeStage}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {visibleProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  columns={boardColumns.filter((c) => c.project_id === project.id)}
                  tasks={boardTasks.filter((t) => t.project_id === project.id)}
                  access={isAdmin ? (access[project.id] ?? "private") : null}
                  paymentSummary={isAdmin ? paymentSummaries[project.id] : undefined}
                  unreadCount={isAdmin ? (unreadCounts[project.id] ?? 0) : 0}
                  onOpen={(tab) => openProject(project, tab)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Sticky Priority Tasks Rail */}
        {canEditProjects && (
          <div className="lg:col-span-4 order-first lg:order-last">
            <PendingTasksPanel
              projects={projects}
              columns={boardColumns}
              tasks={boardTasks}
              canEdit={canEditProjects}
              inputRef={quickTaskInputRef}
              onTogglePin={handleTogglePin}
              onCompleteTask={handleCompleteTask}
              onQuickAddTask={handleQuickAddTask}
            />
          </div>
        )}
      </div>

      {showModal && (
        <ProjectModal
          project={null}
          nextSortOrder={projects.length}
          onClose={() => setShowModal(false)}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}
