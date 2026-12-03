import { MessageSquare } from "lucide-react";
import { todayIso } from "../../../lib/dates";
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
} from "../types";

interface ProjectTableProps {
  projects: ProjectRow[];
  columns: BoardColumnRow[];
  tasks: BoardTaskRow[];
  access: Record<string, ProjectAccess> | null;
  paymentSummaries?: Record<string, DossierPaymentSummary>;
  unreadCounts?: Record<string, number>;
  onOpen: (project: ProjectRow) => void;
}

export default function ProjectTable({
  projects,
  columns,
  tasks,
  access,
  paymentSummaries,
  unreadCounts,
  onOpen,
}: ProjectTableProps) {
  const today = todayIso();

  return (
    <div className="bg-surface border border-border rounded-2xl overflow-x-auto">
      <table className="w-full min-w-[720px] text-xs text-left">
        <thead className="font-mono uppercase text-muted border-b border-border">
          <tr>
            <th className="px-4 py-3 font-medium">Project / Client</th>
            <th className="px-4 py-3 font-medium">Stage</th>
            <th className="px-4 py-3 font-medium">Progress</th>
            <th className="px-4 py-3 font-medium">Priority Task</th>
            {paymentSummaries && <th className="px-4 py-3 font-medium">Payments</th>}
            {access && <th className="px-4 py-3 font-medium">Portal</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {projects.map((project) => {
            const accent = projectAccent(project.name);
            const pCols = columns.filter((c) => c.project_id === project.id);
            const pTasks = tasks.filter((t) => t.project_id === project.id);
            const stats = computeProjectDeliveryStats(pCols, pTasks, today);
            const stage =
              PROJECT_STAGES.find((s) => s.id === project.status) ?? PROJECT_STAGES[1];
            const level = access?.[project.id] ?? "private";
            const payment = paymentSummaries?.[project.id];
            const unread = unreadCounts?.[project.id] ?? 0;

            return (
              <tr
                key={project.id}
                onClick={() => onOpen(project)}
                className="hover:bg-surface-hover/60 cursor-pointer transition-colors"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
                      style={{ backgroundColor: `${accent}22`, color: accent }}
                    >
                      {projectInitials(project.name)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-semibold text-foreground truncate">
                          {project.name}
                        </p>
                        {unread > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-primary/15 text-primary-hover font-medium">
                            <MessageSquare className="w-3 h-3" />
                            {unread}
                          </span>
                        )}
                      </div>
                      <p className="text-muted truncate">
                        {project.client || "Internal"}
                      </p>
                    </div>
                  </div>
                </td>

                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-medium border whitespace-nowrap ${stage.badgeClass}`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: stage.dotColor }}
                    />
                    {stage.label}
                  </span>
                </td>

                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-1.5 rounded-full bg-background overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${stats.pct}%`, backgroundColor: accent }}
                      />
                    </div>
                    <span className="tabular-nums font-medium">{stats.pct}%</span>
                  </div>
                </td>

                <td className="px-4 py-3 max-w-[200px] truncate text-muted">
                  {stats.spotlight
                    ? `${stats.spotlight.is_pinned ? "★ " : ""}${stats.spotlight.title}`
                    : stats.total > 0
                      ? "All clear"
                      : "—"}
                </td>

                {paymentSummaries && (
                  <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                    {payment
                      ? `${payment.paid.toLocaleString("en-US")} / ${payment.total.toLocaleString("en-US")} ${payment.currency}`
                      : "—"}
                  </td>
                )}

                {access && (
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-1 rounded-full font-medium whitespace-nowrap ${ACCESS_CHIP[level].className}`}
                    >
                      {ACCESS_CHIP[level].label}
                    </span>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
