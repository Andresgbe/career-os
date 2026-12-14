import { useMemo, useState } from "react";
import { marked } from "marked";
import {
  Calendar,
  Download,
  Eye,
  EyeOff,
  FileText,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { errorMessage } from "../../../lib/errors";
import { getReportFileUrl } from "../api";
import {
  formatFileSize,
  formatReportDate,
  isPdfAttachment,
  type ReportAttachment,
  type ReportCategoryRow,
  type ReportEntryRow,
} from "../types";

interface ReportViewerProps {
  report: ReportEntryRow;
  category: ReportCategoryRow | null;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => Promise<void>;
  onTogglePin: () => void;
}

export default function ReportViewer({
  report,
  category,
  canEdit,
  onEdit,
  onDelete,
  onTogglePin,
}: ReportViewerProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [fileError, setFileError] = useState("");

  const renderedHtml = useMemo(
    () =>
      report.content.trim()
        ? (marked.parse(report.content, { async: false }) as string)
        : "",
    [report.content]
  );

  async function togglePdfPreview(file: ReportAttachment) {
    setFileError("");
    if (previewFileId === file.id) {
      setPreviewFileId(null);
      setPreviewUrl(null);
      return;
    }
    try {
      const url = await getReportFileUrl(file, false);
      setPreviewFileId(file.id);
      setPreviewUrl(url);
    } catch (err) {
      setFileError(errorMessage(err, "Could not load PDF preview"));
    }
  }

  async function downloadFile(file: ReportAttachment) {
    setFileError("");
    try {
      const url = await getReportFileUrl(file, true);
      window.location.assign(url);
    } catch (err) {
      setFileError(errorMessage(err, "Could not download file"));
    }
  }

  return (
    <article className="bg-surface border border-border rounded-2xl p-5 space-y-5">
      {/* Header */}
      <header className="flex items-start justify-between gap-3 flex-wrap pb-4 border-b border-border">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            {category ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-background border border-border">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: category.color }}
                />
                {category.name}
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-xs bg-background border border-border text-muted">
                Uncategorized
              </span>
            )}
            {report.period_label && (
              <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-primary/15 text-primary-hover">
                {report.period_label}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-xs text-muted">
              <Calendar className="w-3.5 h-3.5" />
              {formatReportDate(report.report_date)}
            </span>
          </div>

          <h2 className="text-xl font-bold tracking-tight">{report.title}</h2>
          {report.summary && (
            <p className="text-sm text-muted">{report.summary}</p>
          )}
        </div>

        {canEdit && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={onTogglePin}
              className={`p-2 rounded-lg border border-border hover:bg-surface-hover transition-colors ${
                report.pinned ? "text-amber-400" : "text-muted hover:text-amber-400"
              }`}
              title={report.pinned ? "Unpin report" : "Pin report"}
              aria-label={report.pinned ? "Unpin report" : "Pin report"}
            >
              <Star className={`w-4 h-4 ${report.pinned ? "fill-amber-400" : ""}`} />
            </button>
            <button
              onClick={onEdit}
              className="p-2 rounded-lg border border-border text-muted hover:text-primary hover:bg-surface-hover transition-colors"
              title="Edit report"
              aria-label="Edit report"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              onClick={() => setConfirmDelete(true)}
              className="p-2 rounded-lg border border-border text-muted hover:text-red-400 hover:bg-surface-hover transition-colors"
              title="Delete report"
              aria-label="Delete report"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* Markdown / Text Body */}
      {renderedHtml ? (
        <div
          className="text-sm leading-relaxed space-y-3 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-semibold [&_h2]:pt-2 [&_h3]:text-sm [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:text-foreground/90 [&_strong]:font-semibold [&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-3 [&_blockquote]:text-muted [&_table]:w-full [&_table]:text-xs [&_th]:text-left [&_th]:py-1.5 [&_th]:border-b [&_th]:border-border [&_td]:py-1.5 [&_td]:border-b [&_td]:border-border/50"
          dangerouslySetInnerHTML={{ __html: renderedHtml }}
        />
      ) : report.files.length === 0 ? (
        <p className="text-sm text-muted">This report has no text or attachments yet.</p>
      ) : null}

      {/* PDF & File Attachments */}
      {report.files.length > 0 && (
        <section className="pt-4 border-t border-border space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Attachments ({report.files.length})
          </h3>
          {fileError && <p className="text-xs text-red-400">{fileError}</p>}

          <ul className="space-y-2">
            {report.files.map((file) => {
              const isPdf = isPdfAttachment(file);
              const isPreviewing = previewFileId === file.id && previewUrl;
              return (
                <li
                  key={file.id}
                  className="bg-background border border-border rounded-xl p-3 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-primary-hover shrink-0" />
                      <span className="text-sm font-medium truncate">
                        {file.name}
                      </span>
                      {file.size > 0 && (
                        <span className="text-xs text-muted shrink-0">
                          {formatFileSize(file.size)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isPdf && (
                        <button
                          onClick={() => togglePdfPreview(file)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs font-medium transition-colors"
                        >
                          {isPreviewing ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              Hide PDF
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              Preview PDF
                            </>
                          )}
                        </button>
                      )}
                      <button
                        onClick={() => downloadFile(file)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/15 text-primary-hover hover:bg-primary/25 text-xs font-medium transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                  </div>

                  {isPreviewing && (
                    <iframe
                      title={file.name}
                      src={previewUrl}
                      className="w-full h-[520px] rounded-lg border border-border bg-white"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete report"
          message={`Delete "${report.title}" and its attached files?`}
          confirmLabel="Delete"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            setConfirmDelete(false);
            await onDelete();
          }}
        />
      )}
    </article>
  );
}
