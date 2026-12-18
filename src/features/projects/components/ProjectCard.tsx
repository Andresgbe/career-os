import { AlertCircle, MessageSquare } from "lucide-react";
import { todayIso } from "../../../lib/dates";
import {
  ACCESS_CHIP,
  PROJECT_STAGES,
  computeProjectDeliveryStats,
  formatDue,
  projectAccent,
  projectInitials,
  type BoardColumnRow,
  type BoardTaskRow,
  type DossierPaymentSummary,
  type ProjectAccess,
  type ProjectRow,
} from "../types";

interface ProjectCardProps {
  project: ProjectRow;
  columns: BoardColumnRow[];
  tasks: BoardTaskRow[];
  access: ProjectAccess | null;
  paymentSummary?: DossierPaymentSummary;
  unreadCount?: number;
  onOpen: (tab?: string) => void;
}

export default function ProjectCard({
  project,
  columns,
  tasks,
  access,
  paymentSummary,
  unreadCount = 0,
  onOpen,
}: ProjectCardProps) {
  const accent = projectAccent(project.name);
  const today = todayIso();
  const stats = computeProjectDeliveryStats(columns, tasks, today);
  const stage = PROJECT_STAGES.find((s) => s.id === project.status) ?? PROJECT_STAGES[1];

  const payPct =
    paymentSummary && paymentSummary.total > 0
      ? Math.min(100, Math.round((paymentSummary.paid / paymentSummary.total) * 100))
      : null;

  const spotlight = stats.spotlight;
  const spotlightLate = spotlight?.due ? spotlight.due < today : false;
  const spotlightToday = spotlight?.due === today;

  return (
    <article
      onClick={() => onOpen("board")}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen("board");
        }
      }}
      role="button"
      tabIndex={0}
      className="bg-surface border border-border hover:border-primary/45 rounded-2xl p-4 flex flex-col gap-3.5 transition-all hover:-translate-y-0.5 cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {/* Identity header */}
      <div className="flex items-start gap-3">
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center text-sm font-bold shrink-0"
          style={{ backgroundColor: `${accent}22`, color: accent }}
        >
          {projectInitials(project.name)}
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="text-left text-base font-semibold tracking-tight group-hover:text-primary-hover truncate block w-full">
            {project.name}
          </h3>
          <p className="text-xs text-muted truncate mt-0.5">
            {project.client ? (
              <>
                Client: <span className="text-foreground">{project.client}</span>
              </>
            ) : (
              "Internal project"
            )}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border shrink-0 ${stage.badgeClass}`}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: stage.dotColor }}
          />
          {stage.label}
        </span>
      </div>

      {project.description && (
        <p className="text-xs text-muted leading-relaxed line-clamp-2">
          {project.description}
        </p>
      )}

      {/* Delivery progress */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted tabular-nums">
            {stats.total > 0
              ? `${stats.done}/${stats.total} tasks done`
              : "No tasks yet"}
          </span>
          <span className="flex items-center gap-2">
            {stats.overdue > 0 && (
              <span className="inline-flex items-center gap-1 text-red-400 font-medium">
                <AlertCircle className="w-3.5 h-3.5" />
                {stats.overdue} overdue
              </span>
            )}
            <span className="font-semibold tabular-nums">{stats.pct}%</span>
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-background overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${stats.pct}%`, backgroundColor: accent }}
          />
        </div>
      </div>

      {/* Spotlight priority task */}
      <div className="bg-background border border-border rounded-xl px-3 py-2">
        <p className="font-mono text-xs uppercase tracking-[0.06em] text-muted mb-1">
          {spotlight?.is_pinned ? "★ Main Focus" : "Next Deliverable"}
        </p>
        {spotlight ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium truncate">
              {spotlight.title || "Untitled task"}
            </span>
            {spotlight.due && (
              <span
                className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${
                  spotlightLate
                    ? "bg-red-500/15 text-red-400"
                    : spotlightToday
                      ? "bg-amber-400/15 text-amber-300"
                      : "bg-surface text-muted"
                }`}
              >
                {spotlightLate
                  ? "Overdue"
                  : spotlightToday
                    ? "Today"
                    : formatDue(spotlight.due)}
              </span>
            )}
          </div>
        ) : (
          <p className="text-xs text-emerald-400">
            {stats.total > 0 ? "All board tasks completed" : "Ready for tasks"}
          </p>
        )}
      </div>

      {/* Stack + Portal access */}
      {(project.tech_stack.length > 0 || access) && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex gap-1.5 flex-wrap">
            {project.tech_stack.slice(0, 3).map((tech) => (
              <span
                key={tech}
                className="px-2 py-0.5 rounded-full bg-background border border-border text-xs text-muted"
              >
                {tech}
              </span>
            ))}
            {project.tech_stack.length > 3 && (
              <span className="px-2 py-0.5 rounded-full bg-background border border-border text-xs text-muted">
                +{project.tech_stack.length - 3}
              </span>
            )}
          </div>
          {access && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${ACCESS_CHIP[access].className}`}
            >
              {ACCESS_CHIP[access].label}
            </span>
          )}
        </div>
      )}

      {/* CRM Footer */}
      <div className="pt-3 border-t border-border flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-3 text-xs">
          {paymentSummary ? (
            <span className="tabular-nums text-muted">
              <strong className="text-foreground">
                {paymentSummary.paid.toLocaleString("en-US")}
              </strong>{" "}
              / {paymentSummary.total.toLocaleString("en-US")} {paymentSummary.currency}
              {payPct !== null && ` (${payPct}%)`}
            </span>
          ) : (
            <span className="text-muted">No billing set</span>
          )}

          {unreadCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/15 text-primary-hover font-medium">
              <MessageSquare className="w-3 h-3" />
              {unreadCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen("board");
            }}
            className="px-2 py-1 rounded-lg text-xs text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
          >
            Board
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen("messages");
            }}
            className="px-2 py-1 rounded-lg text-xs text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
          >
            Chat
          </button>
          {access !== null && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpen("dossier");
              }}
              className="px-2 py-1 rounded-lg text-xs text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
            >
              Dossier
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
