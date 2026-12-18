import { useEffect, useState } from "react";
import {
  Calendar,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  X,
} from "lucide-react";
import { errorMessage } from "../../../lib/errors";
import { getDossierFileUrl } from "../api";
import {
  formatDossierDate,
  getDossierFileExtension,
  getDossierPreviewKind,
  type DossierFile,
} from "../types";

interface DossierFilePreviewModalProps {
  file: DossierFile;
  fallbackDate?: string;
  onClose: () => void;
  onDownload: (file: DossierFile) => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DossierFilePreviewModal({
  file,
  fallbackDate,
  onClose,
  onDownload,
}: DossierFilePreviewModalProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const kind = getDossierPreviewKind(file);
  const ext = getDossierFileExtension(file.name);
  const formattedDate = formatDossierDate(file.doc_date || file.uploaded_at || fallbackDate);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    getDossierFileUrl(file, false)
      .then((signed) => {
        if (!cancelled) setUrl(signed);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "No se pudo cargar la vista previa"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Vista previa de ${file.name}`}
    >
      <div
        className="bg-surface border border-border rounded-2xl w-full max-w-5xl h-[86vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-border flex-wrap">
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

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-sm font-semibold truncate">{file.name}</h3>
                <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-background border border-border text-muted shrink-0">
                  {ext}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted mt-0.5">
                {formattedDate && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {formattedDate}
                  </span>
                )}
                <span className="tabular-nums">{formatSize(file.size)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-surface-hover text-xs font-medium transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir
              </a>
            )}
            <button
              type="button"
              onClick={() => onDownload(file)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
              aria-label="Cerrar vista previa"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 bg-background relative flex items-center justify-center overflow-auto">
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-muted text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-primary-hover" />
              <span>Cargando vista previa...</span>
            </div>
          ) : error ? (
            <div className="p-6 text-center space-y-3 max-w-md">
              <p className="text-sm text-red-400">{error}</p>
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar archivo
              </button>
            </div>
          ) : kind === "pdf" && url ? (
            <iframe src={url} title={file.name} className="w-full h-full border-0 bg-white" />
          ) : kind === "image" && url ? (
            <div className="p-4 w-full h-full flex items-center justify-center">
              <img
                src={url}
                alt={file.name}
                className="max-w-full max-h-full object-contain rounded-lg"
              />
            </div>
          ) : (
            <div className="p-6 text-center space-y-3 max-w-md">
              <div className="w-12 h-12 rounded-2xl bg-surface border border-border flex items-center justify-center mx-auto text-muted">
                <FileText className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">Vista previa no disponible para .{ext.toLowerCase()}</p>
                <p className="text-xs text-muted">
                  La vista previa en línea está disponible para documentos PDF e imágenes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar archivo
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
