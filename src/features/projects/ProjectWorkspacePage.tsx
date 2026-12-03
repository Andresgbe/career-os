import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Eye,
  FileText,
  FolderLock,
  Image as ImageIcon,
  Kanban,
  KeyRound,
  LayoutList,
  Link2,
  MessageSquare,
  Pencil,
} from "lucide-react";
import BackNav from "../../components/BackNav";
import { errorMessage } from "../../lib/errors";
import { todayIso } from "../../lib/dates";
import { useAuth } from "../../hooks/useAuth";
import { usePermissions } from "../../hooks/usePermissions";
import {
  getBoard,
  getDossierPaymentSummaries,
  getDossierSections,
  getProject,
  getProjectAccess,
  getUnreadCount,
  updateProjectStatus,
} from "./api";
import {
  ACCESS_CHIP,
  PROJECT_STAGES,
  computeProjectDeliveryStats,
  projectAccent,
  projectInitials,
  type BoardColumnRow,
  type BoardTaskRow,
  type DossierPaymentSummary,
  type ProjectAccess,
  type ProjectRow,
  type ProjectStatus,
} from "./types";
import ProjectModal from "./components/ProjectModal";
import BoardTab from "./tabs/BoardTab";
import MessagesTab from "./tabs/MessagesTab";
import OverviewTab from "./tabs/OverviewTab";
import LinksTab from "./tabs/LinksTab";
import CredentialsTab from "./tabs/CredentialsTab";
import DossierTab from "./tabs/DossierTab";
import EntriesTab from "./tabs/EntriesTab";
import DesignTab from "./tabs/DesignTab";

type TabId =
  | "board"
  | "messages"
  | "overview"
  | "links"
  | "credentials"
  | "dossier"
  | "entries"
  | "design";

const VALID_TABS = new Set<TabId>([
  "board",
  "messages",
  "overview",
  "links",
  "credentials",
  "dossier",
  "entries",
  "design",
]);

export default function ProjectWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isAdmin, canEdit } = usePermissions();

  const initialTabParam = searchParams.get("tab") as TabId | null;
  const [activeTab, setActiveTab] = useState<TabId>(
    initialTabParam && VALID_TABS.has(initialTabParam) ? initialTabParam : "board"
  );

  const [project, setProject] = useState<ProjectRow | null>(null);
  const [boardColumns, setBoardColumns] = useState<BoardColumnRow[]>([]);
  const [boardTasks, setBoardTasks] = useState<BoardTaskRow[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<DossierPaymentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showEditModal, setShowEditModal] = useState(false);
  const [unread, setUnread] = useState(0);
  const [access, setAccess] = useState<ProjectAccess>("private");
  const [clientHasDossier, setClientHasDossier] = useState(false);

  useEffect(() => {
    if (!id) return;
    getProject(id)
      .then(setProject)
      .catch((e) => setError(errorMessage(e, "Could not open project")))
      .finally(() => setLoading(false));
    getBoard(id)
      .then(({ columns, tasks }) => {
        setBoardColumns(columns);
        setBoardTasks(tasks);
      })
      .catch(() => {});
    getUnreadCount(id).then(setUnread).catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!isAdmin || !id) return;
    getProjectAccess()
      .then((map) => setAccess(map[id] ?? "private"))
      .catch(() => {});
    getDossierPaymentSummaries()
      .then((map) => setPaymentSummary(map[id] ?? null))
      .catch(() => {});
  }, [isAdmin, id]);

  useEffect(() => {
    if (isAdmin || !id) return;
    getDossierSections(id)
      .then((sections) => setClientHasDossier(sections.length > 0))
      .catch(() => {});
  }, [isAdmin, id]);

  const clearUnread = useCallback(() => setUnread(0), []);

  async function handleStageChange(nextStatus: ProjectStatus) {
    if (!project) return;
    const prevStatus = project.status;
    setProject({ ...project, status: nextStatus });
    try {
      await updateProjectStatus(project.id, nextStatus);
    } catch (err) {
      setProject((p) => (p ? { ...p, status: prevStatus } : p));
      setError(errorMessage(err, "Could not update project stage"));
    }
  }

  if (loading) return <p className="text-sm text-muted">Loading project...</p>;

  if (!project) {
    return (
      <div className="space-y-4">
        {error && (
          <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-4 rounded-xl">
            {error}
          </div>
        )}
        <BackNav to="/projects" crumbs={[{ label: "Projects", to: "/projects" }]} />
      </div>
    );
  }

  const editable = canEdit("projects");
  const isOwner = project.user_id === user?.id;
  const canSeePrivate = isAdmin || isOwner;
  const accent = projectAccent(project.name);
  const stats = computeProjectDeliveryStats(boardColumns, boardTasks, todayIso());
  const stage =
    PROJECT_STAGES.find((s) => s.id === project.status) ?? PROJECT_STAGES[1];

  const tabs: {
    id: TabId;
    label: string;
    icon: typeof Kanban;
    badge?: number;
  }[] = [
    { id: "board", label: "Board", icon: Kanban, badge: stats.openCount || undefined },
    { id: "messages", label: "Messages", icon: MessageSquare, badge: unread || undefined },
    { id: "overview", label: "Overview", icon: LayoutList },
    { id: "links", label: "Links", icon: Link2 },
    { id: "credentials", label: "Credentials", icon: KeyRound },
    ...(isAdmin || clientHasDossier
      ? [{ id: "dossier" as const, label: "Dossier", icon: FolderLock }]
      : []),
    { id: "entries", label: "Entries", icon: FileText },
    { id: "design", label: "Design", icon: ImageIcon },
  ];

  return (
    <div className="space-y-5">
      <BackNav
        to="/projects"
        crumbs={[{ label: "Projects", to: "/projects" }, { label: project.name }]}
      />

      {/* CRM Workspace Header */}
      <section className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3.5 min-w-0">
            <span
              className="w-12 h-12 rounded-[13px] flex items-center justify-center font-bold shrink-0"
              style={{ backgroundColor: `${accent}22`, color: accent }}
            >
              {projectInitials(project.name)}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
                  {project.name}
                </h1>
                {!editable && (
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-hover border border-border text-xs text-muted">
                    <Eye className="w-3 h-3" />
                    Read-only
                  </span>
                )}
              </div>
              <p className="text-xs text-muted mt-1 flex items-center gap-2 flex-wrap">
                <span>
                  Client:{" "}
                  <strong className="text-foreground">
                    {project.client || "Internal"}
                  </strong>
                </span>
                {isAdmin && (
                  <>
                    <span>·</span>
                    <span className={access !== "private" ? "text-emerald-300" : ""}>
                      {ACCESS_CHIP[access].label}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {editable ? (
              <select
                aria-label="Project stage"
                value={project.status}
                onChange={(e) => handleStageChange(e.target.value as ProjectStatus)}
                className="h-10 px-3 rounded-xl bg-background border border-border text-xs font-medium outline-none focus:border-primary"
              >
                {PROJECT_STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    Stage: {s.label}
                  </option>
                ))}
              </select>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border ${stage.badgeClass}`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: stage.dotColor }}
                />
                {stage.label}
              </span>
            )}

            {editable && (
              <button
                onClick={() => setShowEditModal(true)}
                className="flex items-center gap-2 h-10 px-3.5 rounded-xl border border-border bg-background text-xs font-medium hover:bg-surface-hover transition-colors shrink-0"
                aria-label="Edit project"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Edit project</span>
              </button>
            )}
          </div>
        </div>

        {/* CRM Context Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-border">
          <div className="bg-background border border-border rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">Delivery Progress</span>
              <span className="font-bold tabular-nums">{stats.pct}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${stats.pct}%`, backgroundColor: accent }}
              />
            </div>
          </div>

          <div className="bg-background border border-border rounded-xl p-3 flex items-center justify-between text-xs">
            <span className="text-muted">Open / Overdue</span>
            <span className="font-semibold tabular-nums">
              {stats.openCount} open
              {stats.overdue > 0 && (
                <span className="text-red-400"> · {stats.overdue} overdue</span>
              )}
            </span>
          </div>

          {isAdmin ? (
            <div className="bg-background border border-border rounded-xl p-3 flex items-center justify-between text-xs">
              <span className="text-muted">Dossier Payments</span>
              <span className="font-semibold tabular-nums">
                {paymentSummary
                  ? `${paymentSummary.paid.toLocaleString("en-US")} / ${paymentSummary.total.toLocaleString("en-US")} ${paymentSummary.currency}`
                  : "No billing set"}
              </span>
            </div>
          ) : (
            <div className="bg-background border border-border rounded-xl p-3 flex items-center justify-between text-xs">
              <span className="text-muted">Tech Stack</span>
              <span className="font-semibold truncate ml-2">
                {project.tech_stack.slice(0, 3).join(", ") || "—"}
              </span>
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-4 rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* Tab Bar */}
      <div className="flex gap-1 p-1 rounded-xl bg-surface border border-border w-fit max-w-full overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs whitespace-nowrap transition-colors ${
                active
                  ? "bg-primary text-white font-semibold"
                  : "text-muted hover:text-foreground hover:bg-surface-hover"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              {!!tab.badge && (
                <span
                  className={`px-1.5 min-w-[20px] text-center rounded-full text-xs font-semibold tabular-nums ${
                    active ? "bg-black/20 text-white" : "bg-surface-hover text-foreground"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === "board" && (
        <BoardTab
          projectId={project.id}
          canEdit={editable}
          onTasksChange={(nextTasks, nextCols) => {
            setBoardTasks(nextTasks);
            setBoardColumns(nextCols);
          }}
        />
      )}
      {activeTab === "messages" && (
        <MessagesTab projectId={project.id} onRead={clearUnread} />
      )}
      {activeTab === "overview" && <OverviewTab project={project} />}
      {activeTab === "links" && (
        <LinksTab
          project={project}
          onProjectChange={setProject}
          allowPrivate={canSeePrivate}
        />
      )}
      {activeTab === "credentials" && (
        <CredentialsTab
          project={project}
          onProjectChange={setProject}
          allowPrivate={canSeePrivate}
          canEdit={editable}
        />
      )}
      {activeTab === "dossier" && (
        <DossierTab projectId={project.id} canManage={isAdmin} />
      )}
      {activeTab === "entries" && <EntriesTab projectId={project.id} />}
      {activeTab === "design" && <DesignTab projectId={project.id} />}

      {showEditModal && (
        <ProjectModal
          project={project}
          nextSortOrder={0}
          canDelete={isOwner}
          onClose={() => setShowEditModal(false)}
          onSaved={(saved) => {
            setProject(saved);
            setShowEditModal(false);
          }}
          onDeleted={() => navigate("/projects")}
        />
      )}
    </div>
  );
}
