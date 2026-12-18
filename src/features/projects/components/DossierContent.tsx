import { useRef, useState } from "react";
import {
  Calendar,
  Check,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import ConfirmDialog from "../../../components/ConfirmDialog";
import RichTextEditor, { RICH_CONTENT_CLASS } from "../../../components/RichTextEditor";
import { todayIso } from "../../../lib/dates";
import { errorMessage } from "../../../lib/errors";
import {
  deleteDossierFile,
  getDossierFileUrl,
  uploadDossierFile,
  uploadProjectEntryImage,
} from "../api";
import {
  formatDossierDate,
  getDossierFileExtension,
  getDossierPreviewKind,
  type DossierFile,
  type DossierSectionRow,
} from "../types";
import DossierFilePreviewModal from "./DossierFilePreviewModal";

interface DossierContentProps {
  section: DossierSectionRow;
  canManage: boolean;
  onUpdate: (fields: Partial<Pick<DossierSectionRow, "body" | "files">>) => Promise<boolean>;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isEmptyHtml(html: string): boolean {
  return !html.includes("<img") && !html.replace(/<[^>]*>|&nbsp;/g, "").trim();
}

function rawDateForInput(file: DossierFile, fallback: string): string {
  if (file.doc_date && /^\d{4}-\d{2}-\d{2}$/.test(file.doc_date)) return file.doc_date;
  if (file.uploaded_at && file.uploaded_at.length >= 10) return file.uploaded_at.slice(0, 10);
  if (fallback.length >= 10) return fallback.slice(0, 10);
  return todayIso();
}

// A "Documentación" block: dated documents with inline preview + rich-text notes.
export default function DossierContent({ section, canManage, onUpdate }: DossierContentProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [uploadDate, setUploadDate] = useState(() => todayIso());
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState<DossierFile | null>(null);
  const [previewFile, setPreviewFile] = useState<DossierFile | null>(null);
  const [editingDateId, setEditingDateId] = useState<string | null>(null);
  const [dateDraft, setDateDraft] = useState("");

  const saveBody = async () => {
    setEditing(false);
    await onUpdate({ body: draft });
  };

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setUploading(true);
    setError("");
    const uploaded: DossierFile[] = [];
    try {
      for (const file of Array.from(list)) {
        uploaded.push(await uploadDossierFile(section.project_id, section.id, file, uploadDate));
      }
    } catch (err) {
      setError(errorMessage(err, "No se pudo subir el archivo"));
    }
    if (uploaded.length > 0) await onUpdate({ files: [...section.files, ...uploaded] });
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const download = async (file: DossierFile) => {
    setError("");
    try {
      // The URL answers as an attachment, so this downloads without leaving the page
      window.location.assign(await getDossierFileUrl(file, true));
    } catch (err) {
      setError(errorMessage(err, "No se pudo descargar el archivo"));
    }
  };

  const saveFileDate = async (fileId: string) => {
    const nextDate = dateDraft.trim();
    setEditingDateId(null);
    if (!nextDate) return;
    const nextFiles = section.files.map((f) =>
      f.id === fileId ? { ...f, doc_date: nextDate } : f
    );
    await onUpdate({ files: nextFiles });
  };

  const confirmDeleteFile = async () => {
    const file = toDelete;
    setToDelete(null);
    if (!file) return;
    const ok = await onUpdate({ files: section.files.filter((f) => f.id !== file.id) });
    if (ok) {
      deleteDossierFile(file.path).catch(() => {
        // the record is gone; an orphaned file in Storage breaks nothing
      });
    }
  };

  const hasBody = !isEmptyHtml(section.body);

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-400">{error}</p>}

      {/* Documents list & upload dropzone */}
      {(section.files.length > 0 || canManage) && (
        <div className="space-y-3">
          {section.files.length > 0 && (
            <ul className="space-y-2">
              {section.files.map((file) => {
                const kind = getDossierPreviewKind(file);
                const ext = getDossierFileExtension(file.name);
                const dateLabel =
                  formatDossierDate(file.doc_date || file.uploaded_at || section.created_at) ??
                  "Sin fecha";
                const isEditingDate = editingDateId === file.id;

                return (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap bg-background border border-border hover:border-primary/40 rounded-xl p-3 sm:p-3.5 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                          kind === "pdf"
                            ? "bg-rose-500/10 border-rose-500/25 text-rose-400"
                            : kind === "image"
                              ? "bg-sky-500/10 border-sky-500/25 text-sky-400"
                              : "bg-primary/10 border-primary/25 text-primary-hover"
                        }`}
                      >
                        {kind === "image" ? (
                          <ImageIcon className="w-4 h-4" />
                        ) : (
                          <FileText className="w-4 h-4" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1 space-y-1">
                        <button
                          type="button"
                          onClick={() =>
                            kind === "none" ? download(file) : setPreviewFile(file)
                          }
                          className="block w-full text-left text-sm font-medium hover:text-primary-hover truncate transition-colors"
                          title={file.name}
                        >
                          {file.name}
                        </button>

                        <div className="flex items-center gap-2 flex-wrap text-xs text-muted">
                          {isEditingDate ? (
                            <span className="inline-flex items-center gap-1">
                              <input
                                type="date"
                                value={dateDraft}
                                onChange={(e) => setDateDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") saveFileDate(file.id);
                                  if (e.key === "Escape") setEditingDateId(null);
                                }}
                                className="bg-surface border border-primary rounded px-2 py-0.5 text-xs text-foreground outline-none"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => saveFileDate(file.id)}
                                className="p-1 rounded text-emerald-400 hover:bg-surface-hover"
                                aria-label="Guardar fecha"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDateId(null)}
                                className="p-1 rounded text-muted hover:bg-surface-hover"
                                aria-label="Cancelar edición de fecha"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          ) : canManage ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDateId(file.id);
                                setDateDraft(rawDateForInput(file, section.created_at));
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface border border-border hover:border-primary/50 text-xs text-muted hover:text-foreground transition-colors"
                              title="Cambiar fecha del documento"
                            >
                              <Calendar className="w-3 h-3" />
                              <span>{dateLabel}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface border border-border text-xs text-muted">
                              <Calendar className="w-3 h-3" />
                              <span>{dateLabel}</span>
                            </span>
                          )}

                          <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-surface border border-border text-muted">
                            {ext}
                          </span>

                          <span className="tabular-nums">{formatSize(file.size)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary/12 hover:bg-primary/20 text-primary-hover border border-primary/25 text-xs font-medium transition-colors"
                        title="Previsualizar documento"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Previsualizar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => download(file)}
                        className="p-2 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                        title="Descargar"
                        aria-label={`Descargar ${file.name}`}
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setToDelete(file)}
                          className="p-2 rounded-lg text-muted hover:text-red-400 hover:bg-surface-hover transition-colors"
                          title="Eliminar archivo"
                          aria-label={`Eliminar ${file.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {canManage && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={`rounded-xl border border-dashed px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap transition-colors ${
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/40 bg-background/60"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-muted shrink-0">
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-primary-hover" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium">
                    {uploading
                      ? "Subiendo archivos..."
                      : "Arrastra documentos aquí o súbelos manualmente"}
                  </p>
                  <p className="text-[11px] text-muted">
                    PDF, imágenes, contratos o entregables con fecha registrada
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap ml-auto">
                <label className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span>Fecha</span>
                  <input
                    type="date"
                    value={uploadDate}
                    onChange={(e) => setUploadDate(e.target.value)}
                    className="bg-surface border border-border rounded-lg px-2 py-1 text-xs text-foreground focus:border-primary outline-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-hover hover:bg-border text-xs font-medium transition-colors disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? "Subiendo..." : "Subir archivos"}
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
            </div>
          )}
        </div>
      )}

      {/* Notes sub-section */}
      {(hasBody || editing || canManage) && (
        <div className="pt-3 border-t border-border/80 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              Notas y especificaciones
            </span>
            {canManage && !editing && (
              <button
                type="button"
                onClick={() => {
                  setDraft(section.body);
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-hover hover:bg-border text-xs font-medium transition-colors"
              >
                <Pencil className="w-3 h-3" />
                {hasBody ? "Editar notas" : "Agregar notas"}
              </button>
            )}
          </div>

          {editing ? (
            <div className="space-y-2">
              <RichTextEditor
                value={section.body}
                onChange={setDraft}
                uploadImage={uploadProjectEntryImage}
                placeholder="Notas, cláusulas, instrucciones..."
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-hover hover:bg-border text-xs font-medium transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={saveBody}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-medium transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  Guardar
                </button>
              </div>
            </div>
          ) : (
            hasBody && (
              <div
                className={`text-sm leading-relaxed bg-background border border-border rounded-xl px-3.5 py-3 break-words ${RICH_CONTENT_CLASS}`}
                dangerouslySetInnerHTML={{ __html: section.body }}
              />
            )
          )}
        </div>
      )}

      {!hasBody && section.files.length === 0 && !editing && !canManage && (
        <p className="text-sm text-muted">Todavía no hay nada aquí.</p>
      )}

      {previewFile && (
        <DossierFilePreviewModal
          file={previewFile}
          fallbackDate={section.created_at}
          onClose={() => setPreviewFile(null)}
          onDownload={download}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          title="Eliminar archivo"
          message={`¿Eliminar "${toDelete.name}"?`}
          confirmLabel="Eliminar"
          onConfirm={confirmDeleteFile}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
