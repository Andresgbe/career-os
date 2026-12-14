import { useMemo, useRef, useState } from "react";
import { marked } from "marked";
import { FileText, Paperclip, Save, Star, Upload, X } from "lucide-react";
import { errorMessage } from "../../../lib/errors";
import { deleteReportFile, uploadReportFile } from "../api";
import {
  formatFileSize,
  todayIsoDate,
  type ReportAttachment,
  type ReportCategoryRow,
  type ReportEntryFields,
  type ReportEntryRow,
} from "../types";

interface ReportModalProps {
  report: ReportEntryRow | null;
  categories: ReportCategoryRow[];
  defaultCategoryId?: string | null;
  onClose: () => void;
  onSave: (fields: ReportEntryFields, existingId: string | null) => Promise<void>;
}

export default function ReportModal({
  report,
  categories,
  defaultCategoryId = null,
  onClose,
  onSave,
}: ReportModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textImportRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(report?.title ?? "");
  const [categoryId, setCategoryId] = useState(
    report?.category_id ?? defaultCategoryId ?? categories[0]?.id ?? ""
  );
  const [periodLabel, setPeriodLabel] = useState(report?.period_label ?? "");
  const [reportDate, setReportDate] = useState(
    report?.report_date ?? todayIsoDate()
  );
  const [summary, setSummary] = useState(report?.summary ?? "");
  const [content, setContent] = useState(report?.content ?? "");
  const [pinned, setPinned] = useState(report?.pinned ?? false);
  const [editorTab, setEditorTab] = useState<"write" | "preview">("write");

  const [stored, setStored] = useState<ReportAttachment[]>(report?.files ?? []);
  const [picked, setPicked] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const previewHtml = useMemo(
    () =>
      marked.parse(content || "_Nothing written yet._", {
        async: false,
      }) as string,
    [content]
  );

  async function handleTextFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      setContent((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${text}` : text));
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, ""));
      }
    } catch {
      setError("Could not read text file.");
    }
  }

  async function submit() {
    if (!title.trim()) {
      setError("Enter a report title.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const uploaded: ReportAttachment[] = [];
      for (const file of picked) {
        uploaded.push(await uploadReportFile(file));
      }
      const files = [...stored, ...uploaded];
      setStored(files);
      setPicked([]);

      const removedPaths = (report?.files ?? [])
        .filter((old) => !files.some((kept) => kept.id === old.id))
        .map((f) => f.path);

      await onSave(
        {
          category_id: categoryId || null,
          title: title.trim(),
          period_label: periodLabel.trim(),
          report_date: reportDate || todayIsoDate(),
          summary: summary.trim(),
          content,
          files,
          pinned,
        },
        report?.id ?? null
      );

      removedPaths.forEach((p) => deleteReportFile(p).catch(() => {}));
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Could not save report"));
      setSaving(false);
    }
  }

  const inputClass =
    "w-full bg-background border border-border rounded-lg px-3 py-2 text-sm outline-none focus:border-primary";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-surface border border-border my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="font-semibold">
            {report ? "Edit report" : "New report"}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPinned((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                pinned
                  ? "border-amber-400/40 bg-amber-400/10 text-amber-300"
                  : "border-border text-muted hover:text-foreground"
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${pinned ? "fill-amber-400 text-amber-400" : ""}`} />
              {pinned ? "Pinned" : "Pin"}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="p-5 space-y-4">
          {error && <p className="text-sm text-red-400">{error}</p>}

          <label className="block space-y-1">
            <span className="text-xs text-muted">Report title *</span>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekly Social Media Report — W50"
              className={inputClass}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Category / Environment</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={inputClass}
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-muted">Period (optional)</span>
              <input
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                placeholder="e.g. 2026-W50, Dec 2026"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-muted">Date</span>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className={inputClass}
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-muted">Key highlight / Summary (optional)</span>
            <input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="One-line takeaway (e.g. +24% reach on TikTok, 3 new leads)"
              className={inputClass}
            />
          </label>

          {/* Markdown / Text editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex gap-1 p-0.5 rounded-lg bg-background border border-border">
                <button
                  type="button"
                  onClick={() => setEditorTab("write")}
                  className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                    editorTab === "write"
                      ? "bg-surface text-foreground"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  Write (Markdown / Text)
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab("preview")}
                  className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                    editorTab === "preview"
                      ? "bg-surface text-foreground"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  Preview
                </button>
              </div>

              <button
                type="button"
                onClick={() => textImportRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-background border border-border hover:border-primary/50 text-xs text-muted hover:text-foreground transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Import .txt / .md
              </button>
              <input
                ref={textImportRef}
                type="file"
                accept=".txt,.md,.markdown,text/plain,text/markdown"
                className="hidden"
                onChange={handleTextFileImport}
              />
            </div>

            {editorTab === "write" ? (
              <textarea
                rows={9}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Paste or write your report in plain text or Markdown (metrics, wins, next steps...)"
                className={`${inputClass} font-mono text-xs leading-relaxed resize-y min-h-[200px]`}
              />
            ) : (
              <div
                className="min-h-[200px] max-h-[340px] overflow-y-auto rounded-lg bg-background border border-border p-4 text-sm leading-relaxed space-y-2 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-semibold [&_h3]:text-sm [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:text-foreground/90 [&_strong]:font-semibold"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            )}
          </div>

          {/* PDF & File Attachments */}
          <div className="space-y-2">
            <span className="text-xs text-muted block">
              PDF & File Attachments
            </span>

            {(stored.length > 0 || picked.length > 0) && (
              <ul className="space-y-1.5">
                {stored.map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <FileText className="w-4 h-4 text-primary-hover shrink-0" />
                    <span className="flex-1 min-w-0 truncate">{file.name}</span>
                    {file.size > 0 && (
                      <span className="text-xs text-muted shrink-0">
                        {formatFileSize(file.size)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setStored((list) => list.filter((f) => f.id !== file.id))
                      }
                      className="p-0.5 rounded text-muted hover:text-red-400 shrink-0"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
                {picked.map((file, index) => (
                  <li
                    key={`${file.name}-${index}`}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-background border border-border text-sm"
                  >
                    <FileText className="w-4 h-4 text-muted shrink-0" />
                    <span className="flex-1 min-w-0 truncate">{file.name}</span>
                    <span className="text-xs text-muted shrink-0">
                      {formatFileSize(file.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPicked((list) => list.filter((_, i) => i !== index))
                      }
                      className="p-0.5 rounded text-muted hover:text-red-400 shrink-0"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg border border-dashed border-border text-xs font-medium text-muted hover:text-foreground hover:border-primary/60 transition-colors"
            >
              <Paperclip className="w-4 h-4" />
              Attach PDF or document
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.md,.csv,.xlsx,.docx,application/pdf"
              className="hidden"
              onChange={(e) => {
                const chosen = Array.from(e.target.files ?? []);
                setPicked((list) => [...list, ...chosen]);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        <footer className="flex justify-end gap-2 px-5 py-4 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-surface-hover hover:bg-border text-sm font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save report"}
          </button>
        </footer>
      </div>
    </div>
  );
}
