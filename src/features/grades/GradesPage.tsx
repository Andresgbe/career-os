import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  GraduationCap,
  RefreshCw,
  Sparkles,
  Unlock,
} from "lucide-react";
import { errorMessage } from "../../lib/errors";
import {
  clearSubjectStatus,
  getCurriculumProgress,
  getCurrentUC,
  setCurrentUC,
  setSubjectStatus,
  type CurriculumStatus,
} from "./api";
import CurriculumMap from "./components/CurriculumMap";
import {
  AREA_META,
  CURRICULUM_SUBJECTS,
  TOTAL_CURRICULUM_UC,
  isSubjectUnlocked,
  type CurriculumArea,
} from "./curriculumData";

export default function GradesPage() {
  const [statusMap, setStatusMap] = useState<Map<string, CurriculumStatus>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hideSeenText, setHideSeenText] = useState(false);
  const [highlightUnlocked, setHighlightUnlocked] = useState(false);
  const [markMode, setMarkMode] = useState<CurriculumStatus>("seen");
  const [currentUC, setCurrentUCState] = useState<number>(0);
  const [ucInput, setUcInput] = useState("0");
  const [savingUC, setSavingUC] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getCurriculumProgress(), getCurrentUC()])
      .then(([entries, uc]) => {
        if (cancelled) return;
        setStatusMap(new Map(entries.map((e) => [e.subject_id, e.status])));
        setCurrentUCState(uc);
        setUcInput(String(uc));
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e, "No se pudo cargar la malla curricular"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    let seenCount = 0;
    let inProgressCount = 0;
    let tentativeCount = 0;
    let autoSeenUC = 0;
    let inProgressUC = 0;
    let tentativeUC = 0;

    for (const subject of CURRICULUM_SUBJECTS) {
      const st = statusMap.get(subject.id);
      if (st === "seen") {
        seenCount += 1;
        autoSeenUC += subject.uc;
      } else if (st === "in_progress") {
        inProgressCount += 1;
        inProgressUC += subject.uc;
      } else if (st === "tentative") {
        tentativeCount += 1;
        tentativeUC += subject.uc;
      }
    }

    const effectiveUC = currentUC > 0 ? currentUC : autoSeenUC;
    const remainingCount = CURRICULUM_SUBJECTS.length - seenCount;
    const unlockedCount = CURRICULUM_SUBJECTS.filter(
      (s) => !statusMap.has(s.id) && isSubjectUnlocked(s, statusMap, effectiveUC)
    ).length;

    const seenPct = Math.min(100, (autoSeenUC / TOTAL_CURRICULUM_UC) * 100);
    const inProgressPct = Math.min(100 - seenPct, (inProgressUC / TOTAL_CURRICULUM_UC) * 100);
    const tentativePct = Math.min(
      100 - seenPct - inProgressPct,
      (tentativeUC / TOTAL_CURRICULUM_UC) * 100
    );
    const overallPct = Math.min(100, Math.round((effectiveUC / TOTAL_CURRICULUM_UC) * 100));

    return {
      seenCount,
      inProgressCount,
      tentativeCount,
      remainingCount,
      autoSeenUC,
      inProgressUC,
      tentativeUC,
      effectiveUC,
      unlockedCount,
      seenPct,
      inProgressPct,
      tentativePct,
      overallPct,
    };
  }, [statusMap, currentUC]);

  const saveUCValue = async (value: number) => {
    const clean = Math.max(0, Math.floor(value));
    if (Number.isNaN(clean)) return;
    setSavingUC(true);
    setError("");
    try {
      await setCurrentUC(clean);
      setCurrentUCState(clean);
      setUcInput(String(clean));
    } catch (err) {
      setError(errorMessage(err, "No se pudieron guardar las UC"));
    } finally {
      setSavingUC(false);
    }
  };

  const handleToggle = async (id: string) => {
    const prevMap = statusMap;
    const current = statusMap.get(id);
    const next = current === markMode ? undefined : markMode;

    setStatusMap((prev) => {
      const map = new Map(prev);
      if (next) map.set(id, next);
      else map.delete(id);
      return map;
    });
    setError("");

    try {
      if (next) await setSubjectStatus(id, next);
      else await clearSubjectStatus(id);
    } catch (err) {
      setStatusMap(prevMap);
      setError(errorMessage(err, "No se pudo guardar el estado de la materia"));
    }
  };

  if (loading) return <p className="text-sm text-muted">Cargando malla curricular...</p>;

  return (
    <div className="space-y-5">
      {/* Executive Header Card */}
      <header className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary-hover flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5" />
              UCAB · INGENIERÍA INFORMÁTICA · PLAN SEPT. 2026 (241 UC)
            </p>
            <h1 className="text-2xl font-bold tracking-tight">Malla Curricular</h1>
            <p className="text-sm text-muted">
              Marca tus materias vistas, en curso o tentativas y visualiza las líneas de prelación.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 bg-background border border-border rounded-xl px-3.5 py-2">
            <span className="text-xs text-muted">Avance de carrera</span>
            <span className="font-mono text-base font-bold text-emerald-300 tabular-nums">
              {stats.overallPct}%
            </span>
          </div>
        </div>

        {/* Multi-segment career progress bar */}
        <div className="space-y-1.5">
          <div className="h-2.5 w-full rounded-full bg-background border border-border/70 overflow-hidden flex">
            {stats.seenPct > 0 && (
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${stats.seenPct}%` }}
                title={`Aprobadas según malla: ${stats.autoSeenUC} UC`}
              />
            )}
            {stats.inProgressPct > 0 && (
              <div
                className="h-full bg-sky-400 transition-all"
                style={{ width: `${stats.inProgressPct}%` }}
                title={`Viendo ahora: ${stats.inProgressUC} UC`}
              />
            )}
            {stats.tentativePct > 0 && (
              <div
                className="h-full bg-orange-400 transition-all"
                style={{ width: `${stats.tentativePct}%` }}
                title={`Tentativas: ${stats.tentativeUC} UC`}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Aprobadas ({stats.autoSeenUC} UC)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-400" />
              Viendo ({stats.inProgressUC} UC)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-orange-400" />
              Tentativas ({stats.tentativeUC} UC)
            </span>
          </div>
        </div>
      </header>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <div className="bg-surface border border-border rounded-xl px-3.5 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
            Materias restantes
          </p>
          <p className="text-xl font-bold tabular-nums mt-0.5">{stats.remainingCount}</p>
          <p className="text-xs text-muted mt-0.5 tabular-nums">
            {stats.seenCount}/{CURRICULUM_SUBJECTS.length} vistas
          </p>
        </div>

        <div className="bg-surface border border-border rounded-xl px-3.5 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
            Viendo ahora
          </p>
          <p className="text-xl font-bold tabular-nums text-sky-300 mt-0.5">
            {stats.inProgressCount}
          </p>
          <p className="text-xs text-muted mt-0.5 tabular-nums">{stats.inProgressUC} UC en curso</p>
        </div>

        <div className="bg-surface border border-border rounded-xl px-3.5 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
            Tentativas
          </p>
          <p className="text-xl font-bold tabular-nums text-orange-300 mt-0.5">
            {stats.tentativeCount}
          </p>
          <p className="text-xs text-muted mt-0.5 tabular-nums">{stats.tentativeUC} UC planeadas</p>
        </div>

        <div className="bg-surface border border-border rounded-xl px-3.5 py-3 space-y-1">
          <div className="flex items-center justify-between gap-1">
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
              UC aprobadas
            </p>
            {currentUC !== stats.autoSeenUC && (
              <button
                type="button"
                onClick={() => saveUCValue(stats.autoSeenUC)}
                disabled={savingUC}
                className="inline-flex items-center gap-1 text-[10px] text-primary-hover hover:underline disabled:opacity-50"
                title={`Sincronizar con las ${stats.autoSeenUC} UC de materias vistas`}
              >
                <RefreshCw className="w-2.5 h-2.5" />
                Sincronizar
              </button>
            )}
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl font-bold tabular-nums text-emerald-300">
              {stats.effectiveUC}
            </span>
            <span className="text-xs text-muted tabular-nums">/ {TOTAL_CURRICULUM_UC}</span>
          </div>
          <div className="flex items-center gap-1 pt-0.5">
            <input
              type="number"
              min={0}
              max={TOTAL_CURRICULUM_UC}
              aria-label="Mis UC aprobadas"
              value={ucInput}
              onChange={(e) => setUcInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveUCValue(Number(ucInput))}
              className="w-14 bg-background border border-border rounded-md px-1.5 py-0.5 text-xs text-foreground focus:border-primary outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button
              type="button"
              onClick={() => saveUCValue(Number(ucInput))}
              disabled={savingUC || Number(ucInput) === currentUC}
              className="px-2 py-0.5 rounded-md bg-primary hover:bg-primary-hover text-white text-[11px] font-medium transition-colors disabled:opacity-40"
            >
              Guardar
            </button>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl px-3.5 py-3 col-span-2 sm:col-span-1">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Disponibles
          </p>
          <p className="text-xl font-bold tabular-nums text-emerald-300 mt-0.5">
            {stats.unlockedCount}
          </p>
          <p className="text-xs text-muted mt-0.5">Listas para inscribir</p>
        </div>
      </div>

      {/* Action & Paint-Mode Toolbar */}
      <div className="bg-surface border border-border rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-muted">Modo de marcado:</span>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-background border border-border">
              <button
                type="button"
                onClick={() => setMarkMode("seen")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  markMode === "seen"
                    ? "bg-emerald-500 text-white"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                Vista
              </button>
              <button
                type="button"
                onClick={() => setMarkMode("in_progress")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  markMode === "in_progress"
                    ? "bg-sky-500 text-white"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    markMode === "in_progress" ? "bg-white" : "bg-sky-400"
                  }`}
                />
                Viendo
              </button>
              <button
                type="button"
                onClick={() => setMarkMode("tentative")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  markMode === "tentative"
                    ? "bg-orange-500 text-white"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Tentativa
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setHighlightUnlocked((v) => !v)}
              aria-pressed={highlightUnlocked}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                highlightUnlocked
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                  : "bg-background border-border text-muted hover:text-foreground"
              }`}
            >
              <Unlock className="w-3.5 h-3.5" />
              Resaltar disponibles
            </button>

            <button
              type="button"
              onClick={() => setHideSeenText((v) => !v)}
              aria-pressed={hideSeenText}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                hideSeenText
                  ? "bg-primary/15 border-primary/40 text-primary-hover"
                  : "bg-background border-border text-muted hover:text-foreground"
              }`}
            >
              {hideSeenText ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  Mostrar vistas
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  Tapar vistas
                </>
              )}
            </button>
          </div>
        </div>

        {/* Compact Legend */}
        <div className="pt-2.5 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-5 h-0.5 bg-slate-400 inline-block" />
              Prerrequisito
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-5 border-t-2 border-dashed border-emerald-400 inline-block" />
              Correquisito
            </span>
            <span className="text-muted/80">
              Pasa el cursor sobre una materia para resaltar sus prelaciones
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(AREA_META) as CurriculumArea[]).map((key) => (
              <span key={key} className="inline-flex items-center gap-1 text-[10px]">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: AREA_META[key].color }}
                />
                {AREA_META[key].label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/40 text-red-400 px-4 py-3 rounded-xl text-sm">
          {error}
        </div>
      )}

      <CurriculumMap
        statusMap={statusMap}
        onToggle={handleToggle}
        hideSeenText={hideSeenText}
        highlightUnlocked={highlightUnlocked}
        effectiveUC={stats.effectiveUC}
      />
    </div>
  );
}
