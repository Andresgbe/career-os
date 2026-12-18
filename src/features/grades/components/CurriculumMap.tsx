import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Lock, Sparkles } from "lucide-react";
import {
  AREA_META,
  CURRICULUM_CONNECTIONS,
  CURRICULUM_SUBJECTS,
  SEMESTER_LABELS,
  getSemesterSubjects,
  getSemesterTotals,
  isSubjectUnlocked,
  type ConnectionType,
  type CurriculumSubject,
} from "../curriculumData";
import type { CurriculumStatus } from "../api";

interface CurriculumMapProps {
  statusMap: Map<string, CurriculumStatus>;
  onToggle: (id: string) => void;
  hideSeenText: boolean;
  highlightUnlocked: boolean;
  effectiveUC: number;
}

interface ArrowPath {
  key: string;
  from: string;
  to: string;
  type: ConnectionType;
  d: string;
}

const DEFAULT_PRELACION_COLOR = "#94a3b8";
const DEFAULT_COREQ_COLOR = "#34d399";
const UPSTREAM_COLOR = "#f59e0b";
const DOWNSTREAM_COLOR = "#38bdf8";

function SubjectCard({
  subject,
  status,
  unlocked,
  hideSeenText,
  highlightUnlocked,
  effectiveUC,
  hoverRelation,
  isAnyHovered,
  onToggle,
  onHover,
  registerRef,
}: {
  subject: CurriculumSubject;
  status: CurriculumStatus | undefined;
  unlocked: boolean;
  hideSeenText: boolean;
  highlightUnlocked: boolean;
  effectiveUC: number;
  hoverRelation: "self" | "upstream" | "downstream" | null;
  isAnyHovered: boolean;
  onToggle: (id: string) => void;
  onHover: (id: string | null) => void;
  registerRef: (el: HTMLDivElement | null) => void;
}) {
  const area = AREA_META[subject.area];
  const gateMet = subject.minUC != null && effectiveUC >= subject.minUC;
  const isCovered = status === "seen" && hideSeenText;

  let cardClasses =
    "bg-surface border-border hover:border-primary/60";
  if (status === "seen" && !hideSeenText) {
    cardClasses =
      "bg-emerald-500/8 border-emerald-500/35 hover:border-emerald-400/60";
  } else if (status === "in_progress") {
    cardClasses =
      "bg-sky-500/12 border-sky-400/75 hover:border-sky-300";
  } else if (status === "tentative") {
    cardClasses =
      "bg-orange-500/12 border-orange-400/75 hover:border-orange-300";
  } else if (!status && highlightUnlocked) {
    cardClasses = unlocked
      ? "bg-surface border-emerald-400/60 ring-1 ring-emerald-400/40 hover:border-emerald-300"
      : "bg-surface border-border opacity-45 hover:opacity-80";
  }

  let hoverRing = "";
  if (hoverRelation === "self") {
    hoverRing = "ring-2 ring-primary border-primary";
  } else if (hoverRelation === "upstream") {
    hoverRing = "ring-2 ring-amber-400/80 border-amber-400/80";
  } else if (hoverRelation === "downstream") {
    hoverRing = "ring-2 ring-sky-400/80 border-sky-400/80";
  } else if (isAnyHovered && !isCovered) {
    hoverRing = "opacity-55";
  }

  const tooltip =
    status === "seen"
      ? "Vista — clic para cambiar o desmarcar"
      : status === "in_progress"
        ? "Viendo ahora — clic para cambiar o desmarcar"
        : status === "tentative"
          ? "Tentativa — clic para cambiar o desmarcar"
          : unlocked
            ? "Disponible para inscribir — clic para marcar"
            : "Prerrequisitos pendientes — clic para marcar";

  return (
    <div
      ref={registerRef}
      role="button"
      tabIndex={0}
      onClick={() => onToggle(subject.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggle(subject.id);
        }
      }}
      onMouseEnter={() => onHover(subject.id)}
      onMouseLeave={() => onHover(null)}
      title={tooltip}
      className={`relative cursor-pointer select-none rounded-xl border overflow-hidden transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${cardClasses} ${hoverRing}`}
      style={{ minHeight: 88 }}
    >
      {/* Left formation area color bar */}
      <span
        className="absolute left-0 top-0 bottom-0 w-1"
        style={{ backgroundColor: area.color }}
        aria-hidden="true"
      />

      <div className="pl-3 pr-2.5 py-2.5 flex flex-col justify-between gap-2 h-full">
        {/* Top metadata line */}
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <div className="flex items-center gap-1 min-w-0">
            <span className="font-mono text-[10px] text-muted tracking-tight truncate">
              {subject.code}
            </span>
            <span className="font-mono text-[9px] px-1 py-0.2 rounded bg-background/80 border border-border text-muted">
              {subject.modality}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {subject.minUC != null && (
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md border leading-none ${
                  gateMet
                    ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                    : "bg-amber-500/15 border-amber-500/35 text-amber-300"
                }`}
                title={gateMet ? "Requisito de UC cumplido" : `Requiere ${subject.minUC} UC aprobadas`}
              >
                &ge;{subject.minUC}
              </span>
            )}
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-background/90 border border-border text-foreground/90 leading-none tabular-nums">
              {subject.uc} UC
            </span>
          </div>
        </div>

        {/* Subject title */}
        <p
          className={`text-[12px] sm:text-[12.5px] leading-snug font-medium ${
            status === "seen" && !hideSeenText ? "text-muted" : "text-foreground"
          }`}
        >
          {subject.name}
        </p>

        {/* Bottom status pill */}
        <div className="flex items-center justify-between gap-1 min-h-[18px]">
          {status === "seen" && !hideSeenText && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <Check className="w-2.5 h-2.5" />
              Vista
            </span>
          )}
          {status === "in_progress" && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/40">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
              Viendo
            </span>
          )}
          {status === "tentative" && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-400/40">
              <Sparkles className="w-2.5 h-2.5" />
              Tentativa
            </span>
          )}
          {!status && highlightUnlocked && (
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full border ${
                unlocked
                  ? "bg-emerald-500/12 text-emerald-300 border-emerald-500/30"
                  : "bg-background text-muted border-border"
              }`}
            >
              {!unlocked && <Lock className="w-2.5 h-2.5" />}
              {unlocked ? "Disponible" : "Bloqueada"}
            </span>
          )}
        </div>
      </div>

      {/* Opaque cover mask when "Tapar vistas" is enabled */}
      {isCovered && (
        <div className="absolute inset-0 bg-zinc-900/95 backdrop-blur-sm border border-zinc-700/80 flex flex-col items-center justify-center gap-1 px-2 text-center">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold">
            <Check className="w-3.5 h-3.5" />
            Vista
          </span>
          <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
            {subject.code} · {subject.uc} UC
          </span>
        </div>
      )}
    </div>
  );
}

export default function CurriculumMap({
  statusMap,
  onToggle,
  hideSeenText,
  highlightUnlocked,
  effectiveUC,
}: CurriculumMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const boxRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [paths, setPaths] = useState<ArrowPath[]>([]);
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const totals = useMemo(() => getSemesterTotals(), []);
  const subjectById = useMemo(() => {
    const map = new Map<string, CurriculumSubject>();
    for (const s of CURRICULUM_SUBJECTS) map.set(s.id, s);
    return map;
  }, []);

  const hoverGraph = useMemo(() => {
    const upstreamArrows = new Set<string>();
    const downstreamArrows = new Set<string>();
    const upstreamIds = new Set<string>();
    const downstreamIds = new Set<string>();
    if (!hoveredId) {
      return { upstreamArrows, downstreamArrows, upstreamIds, downstreamIds };
    }

    // Walk upstream prerequisites recursively so hovering a late-semester course
    // reveals its full prerequisite chain.
    const queue = [hoveredId];
    const visitedUp = new Set<string>([hoveredId]);
    while (queue.length > 0) {
      const target = queue.shift()!;
      for (const conn of CURRICULUM_CONNECTIONS) {
        if (conn.to === target) {
          upstreamArrows.add(`${conn.from}->${conn.to}:${conn.type}`);
          upstreamIds.add(conn.from);
          if (conn.type === "prelacion" && !visitedUp.has(conn.from)) {
            visitedUp.add(conn.from);
            queue.push(conn.from);
          }
        }
      }
    }

    // Direct downstream subjects unlocked/connected from hoveredId.
    for (const conn of CURRICULUM_CONNECTIONS) {
      if (conn.from === hoveredId) {
        downstreamArrows.add(`${conn.from}->${conn.to}:${conn.type}`);
        downstreamIds.add(conn.to);
      }
    }

    return { upstreamArrows, downstreamArrows, upstreamIds, downstreamIds };
  }, [hoveredId]);

  useLayoutEffect(() => {
    const recompute = () => {
      const container = containerRef.current;
      if (!container) return;
      setSvgSize({ width: container.scrollWidth, height: container.scrollHeight });

      const containerRect = container.getBoundingClientRect();
      const next: ArrowPath[] = [];

      for (const conn of CURRICULUM_CONNECTIONS) {
        const fromEl = boxRefs.current[conn.from];
        const toEl = boxRefs.current[conn.to];
        const fromSubject = subjectById.get(conn.from);
        const toSubject = subjectById.get(conn.to);
        if (!fromEl || !toEl || !fromSubject || !toSubject) continue;

        const fromRect = fromEl.getBoundingClientRect();
        const toRect = toEl.getBoundingClientRect();
        const sameSemester = fromSubject.semester === toSubject.semester;

        let d: string;
        if (sameSemester) {
          const fromAbove = fromRect.top < toRect.top;
          const x1 = fromRect.left + fromRect.width / 2 - containerRect.left;
          const y1 = (fromAbove ? fromRect.bottom : fromRect.top) - containerRect.top;
          const x2 = toRect.left + toRect.width / 2 - containerRect.left;
          const y2 = (fromAbove ? toRect.top : toRect.bottom) - containerRect.top;
          const dy = y2 - y1;
          d = `M ${x1} ${y1} C ${x1} ${y1 + dy * 0.5}, ${x2} ${y2 - dy * 0.5}, ${x2} ${y2}`;
        } else {
          const x1 = fromRect.right - containerRect.left;
          const y1 = fromRect.top + fromRect.height / 2 - containerRect.top;
          const x2 = toRect.left - containerRect.left;
          const y2 = toRect.top + toRect.height / 2 - containerRect.top;
          const dx = x2 - x1;
          const semesterGap = Math.abs(toSubject.semester - fromSubject.semester);

          if (semesterGap > 1) {
            const bowY = Math.max(y1, y2) + 56 + (semesterGap - 2) * 24;
            d = `M ${x1} ${y1} C ${x1 + dx * 0.2} ${bowY}, ${x2 - dx * 0.2} ${bowY}, ${x2} ${y2}`;
          } else {
            d = `M ${x1} ${y1} C ${x1 + dx * 0.5} ${y1}, ${x2 - dx * 0.5} ${y2}, ${x2} ${y2}`;
          }
        }

        next.push({
          key: `${conn.from}->${conn.to}:${conn.type}`,
          from: conn.from,
          to: conn.to,
          type: conn.type,
          d,
        });
      }

      setPaths(next);
    };

    recompute();
    const ro = new ResizeObserver(recompute);
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener("resize", recompute);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", recompute);
    };
  }, [subjectById]);

  return (
    <div className="rounded-2xl border border-border bg-surface/40 p-3 sm:p-4 overflow-x-auto">
      <div ref={containerRef} className="relative flex gap-6 pt-2 pb-8 w-full min-w-[1760px]">
        <svg
          className="absolute top-0 left-0 pointer-events-none overflow-visible"
          width={svgSize.width}
          height={svgSize.height}
          style={{ width: svgSize.width, height: svgSize.height }}
        >
          <defs>
            <marker
              id="arrow-default"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={DEFAULT_PRELACION_COLOR} />
            </marker>
            <marker
              id="arrow-coreq"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={DEFAULT_COREQ_COLOR} />
            </marker>
            <marker
              id="arrow-upstream"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={UPSTREAM_COLOR} />
            </marker>
            <marker
              id="arrow-downstream"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 z" fill={DOWNSTREAM_COLOR} />
            </marker>
          </defs>

          {paths.map((p) => {
            const isUp = hoverGraph.upstreamArrows.has(p.key);
            const isDown = hoverGraph.downstreamArrows.has(p.key);
            const isCoreq = p.type === "correquisito";

            let stroke = isCoreq ? DEFAULT_COREQ_COLOR : DEFAULT_PRELACION_COLOR;
            let markerId = isCoreq ? "arrow-coreq" : "arrow-default";
            let opacity = hoveredId ? 0.08 : 0.38;
            let strokeWidth = 1.75;

            if (isUp) {
              stroke = UPSTREAM_COLOR;
              markerId = "arrow-upstream";
              opacity = 1;
              strokeWidth = 2.6;
            } else if (isDown) {
              stroke = isCoreq ? DEFAULT_COREQ_COLOR : DOWNSTREAM_COLOR;
              markerId = isCoreq ? "arrow-coreq" : "arrow-downstream";
              opacity = 1;
              strokeWidth = 2.6;
            }

            return (
              <path
                key={p.key}
                d={p.d}
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={isCoreq ? "6 4" : undefined}
                opacity={opacity}
                fill="none"
                markerEnd={`url(#${markerId})`}
                className="transition-opacity duration-150"
              />
            );
          })}
        </svg>

        {Array.from({ length: 8 }, (_, i) => i + 1).map((sem) => {
          const total = totals[sem - 1];
          const semSubjects = getSemesterSubjects(sem);
          const seenInSem = semSubjects.filter((s) => statusMap.get(s.id) === "seen").length;
          const pct = semSubjects.length > 0 ? Math.round((seenInSem / semSubjects.length) * 100) : 0;

          return (
            <div key={sem} className="relative flex flex-col gap-3.5 flex-1 min-w-[195px]">
              <div className="rounded-xl border border-border bg-surface px-3 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-primary-hover">
                    Semestre {String(sem).padStart(2, "0")}
                  </span>
                  <span className="font-mono text-[10px] text-muted tabular-nums">
                    {seenInSem}/{semSubjects.length}
                  </span>
                </div>
                <div className="text-xs font-semibold tracking-tight">
                  {SEMESTER_LABELS[sem - 1]} Semestre
                </div>
                <div className="text-[11px] text-muted tabular-nums">
                  {total.uc} UC · Acum {total.cumulative}
                </div>
                <div className="h-1 w-full rounded-full bg-background overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              {semSubjects.map((subject) => {
                const status = statusMap.get(subject.id);
                const unlocked = isSubjectUnlocked(subject, statusMap, effectiveUC);
                const hoverRelation =
                  hoveredId === subject.id
                    ? "self"
                    : hoverGraph.upstreamIds.has(subject.id)
                      ? "upstream"
                      : hoverGraph.downstreamIds.has(subject.id)
                        ? "downstream"
                        : null;

                return (
                  <SubjectCard
                    key={subject.id}
                    subject={subject}
                    status={status}
                    unlocked={unlocked}
                    hideSeenText={hideSeenText}
                    highlightUnlocked={highlightUnlocked}
                    effectiveUC={effectiveUC}
                    hoverRelation={hoverRelation}
                    isAnyHovered={hoveredId !== null}
                    onToggle={onToggle}
                    onHover={setHoveredId}
                    registerRef={(el) => {
                      boxRefs.current[subject.id] = el;
                    }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
