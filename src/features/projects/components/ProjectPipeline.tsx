import { todayIso } from "../../../lib/dates";
import {
  PROJECT_STAGES,
  computeProjectDeliveryStats,
  projectAccent,
  projectInitials,
  type BoardColumnRow,
  type BoardTaskRow,
  type DossierPaymentSummary,
  type ProjectRow,
  type ProjectStatus,
} from "../types";

interface ProjectPipelineProps {
  projects: ProjectRow[];
  columns: BoardColumnRow[];
  tasks: BoardTaskRow[];
  paymentSummaries?: Record<string, DossierPaymentSummary>;
  canManage: boolean;
  onOpen: (project: ProjectRow) => void;
  onChangeStage: (projectId: string, stage: ProjectStatus) => void;
}

export default function ProjectPipeline({
  projects,
  columns,
  tasks,
  paymentSummaries,
  canManage,
  onOpen,
  onChangeStage,
}: ProjectPipelineProps) {
  const today = todayIso();

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {PROJECT_STAGES.map((stage) => {
        const list = projects.filter((p) => p.status === stage.id);
        return (
          <section
            key={stage.id}
            className="w-64 shrink-0 bg-surface border border-border rounded-2xl p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: stage.dotColor }}
                />
                {stage.label}
              </span>
              <span className="font-mono text-xs text-muted tabular-nums">
                {list.length}
              </span>
            </div>

            <div className="space-y-2">
              {list.length === 0 ? (
                <p className="text-xs text-muted py-4 text-center border border-dashed border-border rounded-xl">
                  Empty
                </p>
              ) : (
                list.map((project) => {
                  const accent = projectAccent(project.name);
                  const pCols = columns.filter((c) => c.project_id === project.id);
                  const pTasks = tasks.filter((t) => t.project_id === project.id);
                  const stats = computeProjectDeliveryStats(pCols, pTasks, today);
                  const payment = paymentSummaries?.[project.id];

                  return (
                    <div
                      key={project.id}
                      className="bg-background border border-border hover:border-primary/45 rounded-xl p-3 space-y-2 transition-colors"
                    >
                      <button
                        onClick={() => onOpen(project)}
                        className="text-left w-full flex items-start gap-2.5"
                      >
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
                          style={{ backgroundColor: `${accent}22`, color: accent }}
                        >
                          {projectInitials(project.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold hover:text-primary-hover truncate">
                            {project.name}
                          </p>
                          <p className="text-xs text-muted truncate">
                            {project.client || "Internal"} · {stats.pct}%
                          </p>
                        </div>
                      </button>

                      {(stats.overdue > 0 || payment) && (
                        <div className="flex items-center justify-between text-xs">
                          {payment ? (
                            <span className="text-muted tabular-nums">
                              ${payment.paid.toLocaleString("en-US")} / $
                              {payment.total.toLocaleString("en-US")}
                            </span>
                          ) : (
                            <span />
                          )}
                          {stats.overdue > 0 && (
                            <span className="text-red-400 font-medium">
                              {stats.overdue} overdue
                            </span>
                          )}
                        </div>
                      )}

                      {canManage && (
                        <select
                          aria-label={`Stage for ${project.name}`}
                          value={project.status}
                          onChange={(e) =>
                            onChangeStage(project.id, e.target.value as ProjectStatus)
                          }
                          className="w-full bg-surface border border-border rounded-lg px-2 py-1 text-xs outline-none focus:border-primary"
                        >
                          {PROJECT_STAGES.map((s) => (
                            <option key={s.id} value={s.id}>
                              Stage: {s.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
