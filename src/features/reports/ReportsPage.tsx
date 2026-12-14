import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  FileBarChart2,
  FileText,
  FolderPlus,
  Plus,
  RefreshCw,
  Search,
  Star,
} from "lucide-react";
import { errorMessage } from "../../lib/errors";
import { usePermissions } from "../../hooks/usePermissions";
import CategoryManagerModal from "./components/CategoryManagerModal";
import ReportModal from "./components/ReportModal";
import ReportViewer from "./components/ReportViewer";
import {
  addReport,
  deleteReport,
  getCategories,
  getReports,
  isMissingTableError,
  seedStarterCategories,
  updateReport,
} from "./api";
import {
  formatReportDate,
  type ReportCategoryRow,
  type ReportEntryFields,
  type ReportEntryRow,
} from "./types";

const SEEDED_KEY = "reports_categories_seeded";

export default function ReportsPage() {
  const { canEdit: canEditModule } = usePermissions();
  const canEdit = canEditModule("reports");

  const [categories, setCategories] = useState<ReportCategoryRow[]>([]);
  const [reports, setReports] = useState<ReportEntryRow[]>([]);
  const [selectedScope, setSelectedScope] = useState<string>("all"); // "all" | "pinned" | category.id
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [missingSchema, setMissingSchema] = useState(false);
  const [error, setError] = useState("");

  const [showCatModal, setShowCatModal] = useState(false);
  const [modalReport, setModalReport] = useState<ReportEntryRow | "new" | null>(null);

  const seededRef = useRef(false);

  const loadAll = useCallback(() => {
    Promise.all([getCategories(), getReports()])
      .then(async ([cats, reps]) => {
        let nextCats = cats;
        if (
          !seededRef.current &&
          canEdit &&
          nextCats.length === 0 &&
          !localStorage.getItem(SEEDED_KEY)
        ) {
          seededRef.current = true;
          nextCats = await seedStarterCategories().catch(() => nextCats);
          localStorage.setItem(SEEDED_KEY, "1");
        }
        setCategories(nextCats);
        setReports(reps);
        setSelectedReportId((prev) =>
          prev && reps.some((r) => r.id === prev) ? prev : (reps[0]?.id ?? null)
        );
        setMissingSchema(false);
        setError("");
      })
      .catch((err) => {
        if (isMissingTableError(err)) setMissingSchema(true);
        else setError(errorMessage(err, "Could not load reports"));
      })
      .finally(() => setLoading(false));
  }, [canEdit]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (selectedScope === "pinned" && !r.pinned) return false;
      if (
        selectedScope !== "all" &&
        selectedScope !== "pinned" &&
        r.category_id !== selectedScope
      ) {
        return false;
      }
      if (q) {
        const hay = `${r.title} ${r.period_label} ${r.summary} ${r.content}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, selectedScope, search]);

  const activeReport = useMemo(
    () =>
      filteredReports.find((r) => r.id === selectedReportId) ??
      filteredReports[0] ??
      null,
    [filteredReports, selectedReportId]
  );

  async function handleSaveReport(
    fields: ReportEntryFields,
    existingId: string | null
  ) {
    if (existingId) {
      const saved = await updateReport(existingId, fields);
      setReports((prev) => prev.map((r) => (r.id === existingId ? saved : r)));
      setSelectedReportId(saved.id);
    } else {
      const saved = await addReport(fields);
      setReports((prev) => [saved, ...prev]);
      setSelectedReportId(saved.id);
    }
  }

  async function handleDeleteReport(report: ReportEntryRow) {
    const prev = reports;
    const next = reports.filter((r) => r.id !== report.id);
    setReports(next);
    setSelectedReportId(next[0]?.id ?? null);
    try {
      await deleteReport(report);
    } catch (err) {
      setReports(prev);
      setError(errorMessage(err, "Could not delete report"));
    }
  }

  async function handleTogglePin(report: ReportEntryRow) {
    const nextPinned = !report.pinned;
    const prev = reports;
    setReports((list) =>
      list.map((r) => (r.id === report.id ? { ...r, pinned: nextPinned } : r))
    );
    try {
      await updateReport(report.id, { pinned: nextPinned });
    } catch (err) {
      setReports(prev);
      setError(errorMessage(err, "Could not update pin"));
    }
  }

  if (loading) return <p className="text-sm text-muted">Loading Reports...</p>;

  if (missingSchema) {
    return (
      <div className="bg-surface border border-border rounded-xl p-6 max-w-2xl space-y-3">
        <div className="flex items-center gap-2 text-amber-400">
          <AlertTriangle className="w-5 h-5" />
          <h2 className="text-lg font-semibold text-foreground">
            Database setup required
          </h2>
        </div>
        <p className="text-sm text-muted">
          The Reports tables are not in Supabase yet. Run{" "}
          <strong className="text-foreground">BLOQUE 38 — REPORTS</strong> from{" "}
          <code className="text-xs bg-background px-1.5 py-0.5 rounded">PENDIENTE.sql</code>{" "}
          in your Supabase SQL Editor, then click Retry.
        </p>
        <button
          onClick={() => {
            setLoading(true);
            loadAll();
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-medium transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2.5">
            <FileBarChart2 className="w-6 h-6 text-primary" />
            Reports
          </h1>
          <p className="text-sm text-muted mt-0.5">
            Weekly social media performance, finance, payments, and custom environments
            with text or PDFs.
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setShowCatModal(true)}
              className="flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-surface border border-border hover:border-primary/50 text-xs font-medium transition-colors"
            >
              <FolderPlus className="w-4 h-4 text-primary" />
              Manage Categories
            </button>
            <button
              onClick={() => setModalReport("new")}
              className="flex items-center gap-1.5 h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Report
            </button>
          </div>
        )}
      </header>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column: Categories/Environments + Report list */}
        <div className="lg:col-span-4 space-y-4">
          {/* Categories / Environments */}
          <div className="bg-surface border border-border rounded-2xl p-3 space-y-1.5">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="font-mono text-xs uppercase tracking-wider text-muted">
                Environments
              </span>
              {canEdit && (
                <button
                  onClick={() => setShowCatModal(true)}
                  className="text-xs text-primary hover:text-primary-hover"
                >
                  + Edit
                </button>
              )}
            </div>

            <button
              onClick={() => setSelectedScope("all")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                selectedScope === "all"
                  ? "bg-primary/15 text-primary-hover"
                  : "text-muted hover:text-foreground hover:bg-surface-hover"
              }`}
            >
              <span>All Reports</span>
              <span className="tabular-nums">{reports.length}</span>
            </button>

            <button
              onClick={() => setSelectedScope("pinned")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                selectedScope === "pinned"
                  ? "bg-amber-400/15 text-amber-300"
                  : "text-muted hover:text-foreground hover:bg-surface-hover"
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-400" />
                Pinned
              </span>
              <span className="tabular-nums">
                {reports.filter((r) => r.pinned).length}
              </span>
            </button>

            {categories.map((cat) => {
              const count = reports.filter((r) => r.category_id === cat.id).length;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedScope(cat.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                    selectedScope === cat.id
                      ? "bg-surface-hover text-foreground border border-border"
                      : "text-muted hover:text-foreground hover:bg-surface-hover"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span className="tabular-nums shrink-0">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Search + Report List */}
          <div className="bg-surface border border-border rounded-2xl p-3 space-y-3">
            <label className="flex items-center gap-2 h-9 px-3 rounded-xl bg-background border border-border focus-within:border-primary">
              <Search className="w-3.5 h-3.5 text-muted shrink-0" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search reports..."
                className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:text-muted"
              />
            </label>

            {filteredReports.length === 0 ? (
              <p className="text-xs text-muted py-6 text-center">
                No reports in this environment yet.
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-[520px] overflow-y-auto pr-0.5">
                {filteredReports.map((r) => {
                  const cat = r.category_id ? categoryMap.get(r.category_id) : null;
                  const isSelected = activeReport?.id === r.id;
                  return (
                    <li key={r.id}>
                      <button
                        onClick={() => setSelectedReportId(r.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-colors space-y-1 ${
                          isSelected
                            ? "bg-background border-primary/60"
                            : "bg-background/50 border-border hover:border-primary/35"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold leading-snug line-clamp-2">
                            {r.title}
                          </span>
                          {r.pinned && (
                            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted flex-wrap">
                          {cat && (
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: cat.color }}
                              />
                              {cat.name}
                            </span>
                          )}
                          {r.period_label && <span>· {r.period_label}</span>}
                          <span>· {formatReportDate(r.report_date)}</span>
                          {r.files.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-primary-hover">
                              · <FileText className="w-3 h-3" /> {r.files.length}
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right column: Report Reader / Viewer */}
        <div className="lg:col-span-8 min-w-0">
          {activeReport ? (
            <ReportViewer
              key={activeReport.id}
              report={activeReport}
              category={
                activeReport.category_id
                  ? (categoryMap.get(activeReport.category_id) ?? null)
                  : null
              }
              canEdit={canEdit}
              onEdit={() => setModalReport(activeReport)}
              onDelete={() => handleDeleteReport(activeReport)}
              onTogglePin={() => handleTogglePin(activeReport)}
            />
          ) : (
            <div className="bg-surface border border-border rounded-2xl p-10 text-center space-y-3">
              <FileBarChart2 className="w-8 h-8 text-muted mx-auto" />
              <p className="text-sm text-muted">
                Select a report or create your first weekly/monthly report.
              </p>
              {canEdit && (
                <button
                  onClick={() => setModalReport("new")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  New Report
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {showCatModal && (
        <CategoryManagerModal
          categories={categories}
          onChange={setCategories}
          onClose={() => setShowCatModal(false)}
        />
      )}

      {modalReport && (
        <ReportModal
          report={modalReport === "new" ? null : modalReport}
          categories={categories}
          defaultCategoryId={
            selectedScope !== "all" && selectedScope !== "pinned"
              ? selectedScope
              : null
          }
          onClose={() => setModalReport(null)}
          onSave={handleSaveReport}
        />
      )}
    </div>
  );
}
