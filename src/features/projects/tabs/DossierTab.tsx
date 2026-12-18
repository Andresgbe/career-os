import { useEffect, useState } from "react";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  GripVertical,
  Pencil,
  Plus,
  Receipt,
  Trash2,
} from "lucide-react";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { errorMessage } from "../../../lib/errors";
import {
  addDossierSection,
  deleteDossierSection,
  getDossierSections,
  getDossierVisible,
  reorderDossierSections,
  setDossierVisible,
  updateDossierSection,
} from "../api";
import DossierContent from "../components/DossierContent";
import DossierPayments from "../components/DossierPayments";
import type { DossierKind, DossierSectionRow } from "../types";

interface DossierTabProps {
  projectId: string;
  // The admin builds it. Everyone else only reads the blocks shown to them.
  canManage: boolean;
}

type DossierView = "all" | "content" | "payments";

const DEFAULT_TITLE: Record<DossierKind, string> = {
  content: "Documentación",
  payments: "Pagos",
};

export default function DossierTab({ projectId, canManage }: DossierTabProps) {
  const [sections, setSections] = useState<DossierSectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [toDelete, setToDelete] = useState<DossierSectionRow | null>(null);
  const [tabVisible, setTabVisible] = useState(false);
  const [view, setView] = useState<DossierView>("all");

  useEffect(() => {
    if (!canManage) return;
    let cancelled = false;
    getDossierVisible(projectId)
      .then((visible) => {
        if (!cancelled) setTabVisible(visible);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "No se pudo leer si el cliente ve el expediente"));
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, canManage]);

  useEffect(() => {
    let cancelled = false;
    getDossierSections(projectId)
      .then((rows) => {
        if (!cancelled) setSections(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "No se pudo cargar el expediente"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const toggleTabVisible = async () => {
    const next = !tabVisible;
    setTabVisible(next);
    setError("");
    try {
      await setDossierVisible(projectId, next);
    } catch (err) {
      setTabVisible(!next);
      setError(errorMessage(err, "No se pudo cambiar la visibilidad"));
    }
  };

  const addSection = async (kind: DossierKind) => {
    setError("");
    try {
      const row = await addDossierSection(projectId, kind, DEFAULT_TITLE[kind], sections.length);
      setSections((prev) => [...prev, row]);
      setRenameId(row.id);
      setRenameDraft(row.title);
      if (view !== "all" && view !== kind) {
        setView(kind);
      }
    } catch (err) {
      setError(errorMessage(err, "No se pudo crear el bloque"));
    }
  };

  const updateSection = async (
    id: string,
    fields: Partial<
      Pick<
        DossierSectionRow,
        "title" | "body" | "files" | "visible_to_client" | "total_amount" | "total_currency"
      >
    >
  ) => {
    const prev = sections;
    setSections((list) => list.map((s) => (s.id === id ? { ...s, ...fields } : s)));
    try {
      await updateDossierSection(id, fields);
      return true;
    } catch (err) {
      setSections(prev);
      setError(errorMessage(err, "No se pudo guardar el cambio"));
      return false;
    }
  };

  const commitRename = (section: DossierSectionRow) => {
    const title = renameDraft.trim();
    setRenameId(null);
    if (title && title !== section.title) updateSection(section.id, { title });
  };

  const confirmDelete = async () => {
    const section = toDelete;
    setToDelete(null);
    if (!section) return;
    const prev = sections;
    setSections((list) => list.filter((s) => s.id !== section.id));
    try {
      await deleteDossierSection(section);
    } catch (err) {
      setSections(prev);
      setError(errorMessage(err, "No se pudo eliminar el bloque"));
    }
  };

  const onDragEnd = async ({ source, destination }: DropResult) => {
    if (!destination) return;
    if (source.droppableId !== destination.droppableId) return;
    if (source.index === destination.index) return;

    const kind: DossierKind =
      source.droppableId === "dossier-payments" ? "payments" : "content";
    const prev = sections;
    const subset = sections.filter((s) => s.kind === kind);
    const others = sections.filter((s) => s.kind !== kind);

    const [moved] = subset.splice(source.index, 1);
    if (!moved) return;
    subset.splice(destination.index, 0, moved);

    const merged = kind === "content" ? [...subset, ...others] : [...others, ...subset];
    setSections(merged);
    try {
      await reorderDossierSections(merged.map((s, i) => ({ id: s.id, sort_order: i })));
    } catch (err) {
      setSections(prev);
      setError(errorMessage(err, "No se pudo reordenar"));
    }
  };

  const toggleCollapsed = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (loading) return <p className="text-sm text-muted">Cargando...</p>;

  const contentSections = sections.filter((s) => s.kind === "content");
  const paymentSections = sections.filter((s) => s.kind === "payments");
  const totalDocs = contentSections.reduce((sum, s) => sum + s.files.length, 0);
  const shownCount = sections.filter((s) => s.visible_to_client).length;

  const showContentColumn =
    (view === "all" && contentSections.length > 0) || view === "content";
  const showPaymentsColumn =
    (view === "all" && paymentSections.length > 0) || view === "payments";
  const twoColumnOverview =
    view === "all" && contentSections.length > 0 && paymentSections.length > 0;

  const renderSectionList = (list: DossierSectionRow[], droppableId: string) => (
    <Droppable droppableId={droppableId}>
      {(provided) => (
        <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-4">
          {list.map((section, index) => {
            const isCollapsed = collapsed.has(section.id);
            const Icon = section.kind === "payments" ? Receipt : FileText;
            const badgeText =
              section.kind === "content"
                ? `${section.files.length} doc${section.files.length === 1 ? "" : "s"}`
                : "Facturación";

            return (
              <Draggable
                key={section.id}
                draggableId={section.id}
                index={index}
                isDragDisabled={!canManage}
              >
                {(dragProvided, snapshot) => (
                  <section
                    ref={dragProvided.innerRef}
                    {...dragProvided.draggableProps}
                    className={`bg-surface border rounded-2xl p-4 sm:p-5 transition-colors ${
                      snapshot.isDragging
                        ? "border-primary/60 shadow-lg shadow-black/40"
                        : "border-border"
                    }`}
                  >
                    <div
                      className={`flex items-center gap-2.5 flex-wrap sm:flex-nowrap ${
                        isCollapsed ? "" : "mb-4"
                      }`}
                    >
                      {canManage && (
                        <span
                          {...dragProvided.dragHandleProps}
                          className="p-1 -ml-1 rounded text-muted hover:text-foreground cursor-grab shrink-0"
                          title="Arrastrar bloque"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                      )}

                      <span className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-primary-hover" />
                      </span>

                      {renameId === section.id ? (
                        <div className="flex items-center gap-1.5 flex-1 min-w-[160px]">
                          <input
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onFocus={(e) => e.target.select()}
                            onBlur={() => commitRename(section)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename(section);
                              if (e.key === "Escape") setRenameId(null);
                            }}
                            placeholder="Nombre del bloque (ej. Contratos)"
                            className="flex-1 min-w-0 bg-background border border-primary rounded-lg px-3 py-1 text-sm outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(section)}
                            className="p-1.5 rounded text-emerald-400 hover:bg-surface-hover shrink-0"
                            aria-label="Guardar nombre"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleCollapsed(section.id)}
                          className="flex-1 min-w-0 text-left flex items-center gap-2"
                        >
                          <span className="font-semibold text-sm tracking-tight truncate">
                            {section.title || "Sin nombre"}
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-background border border-border text-muted shrink-0">
                            {badgeText}
                          </span>
                        </button>
                      )}

                      <div className="flex items-center gap-1 shrink-0 ml-auto">
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                updateSection(section.id, {
                                  visible_to_client: !section.visible_to_client,
                                })
                              }
                              aria-pressed={section.visible_to_client}
                              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                                !section.visible_to_client
                                  ? "bg-surface-hover text-muted hover:text-foreground"
                                  : tabVisible
                                    ? "bg-emerald-400/15 text-emerald-300"
                                    : "bg-emerald-400/5 text-emerald-300/70"
                              }`}
                              title={
                                !section.visible_to_client
                                  ? "El cliente no lo ve. Clic para mostrárselo."
                                  : tabVisible
                                    ? "El cliente lo ve. Clic para ocultarlo."
                                    : "Se mostrará cuando enciendas el Expediente. Clic para ocultarlo."
                              }
                            >
                              {section.visible_to_client ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5" />
                              )}
                              <span className="hidden sm:inline">
                                {!section.visible_to_client
                                  ? "Oculto"
                                  : tabVisible
                                    ? "Lo ve el cliente"
                                    : "Se mostrará"}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenameId(section.id);
                                setRenameDraft(section.title);
                              }}
                              className="p-1.5 rounded-lg text-muted hover:bg-surface-hover hover:text-primary shrink-0"
                              title="Renombrar"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setToDelete(section)}
                              className="p-1.5 rounded-lg text-muted hover:bg-surface-hover hover:text-red-400 shrink-0"
                              title="Eliminar bloque"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleCollapsed(section.id)}
                          className="p-1.5 rounded-lg text-muted hover:bg-surface-hover hover:text-foreground shrink-0"
                          title={isCollapsed ? "Expandir" : "Minimizar"}
                          aria-expanded={!isCollapsed}
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform ${
                              isCollapsed ? "-rotate-90" : ""
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {!isCollapsed &&
                      (section.kind === "payments" ? (
                        <DossierPayments
                          section={section}
                          canManage={canManage}
                          onUpdate={(fields) => updateSection(section.id, fields)}
                        />
                      ) : (
                        <DossierContent
                          section={section}
                          canManage={canManage}
                          onUpdate={(fields) => updateSection(section.id, fields)}
                        />
                      ))}
                  </section>
                )}
              </Draggable>
            );
          })}
          {provided.placeholder}
        </div>
      )}
    </Droppable>
  );

  return (
    <div className="space-y-5">
      {/* Unified Expediente Header Card */}
      <header className="bg-surface border border-border rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-primary-hover">
            EXPEDIENTE DEL PROYECTO
          </p>
          <p className="text-sm text-muted max-w-2xl">
            Documentación fechada, contratos, notas técnicas y control de pagos. El cliente nunca puede editarlos.
          </p>
          <div className="flex items-center gap-2 flex-wrap pt-0.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-background border border-border text-xs text-muted tabular-nums">
              <FileText className="w-3.5 h-3.5 text-primary-hover" />
              {totalDocs} documento{totalDocs === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-background border border-border text-xs text-muted tabular-nums">
              <FolderOpen className="w-3.5 h-3.5 text-muted" />
              {sections.length} bloque{sections.length === 1 ? "" : "s"}
            </span>
            {canManage && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs ${
                  tabVisible && shownCount > 0
                    ? "bg-emerald-400/10 border-emerald-400/30 text-emerald-300"
                    : "bg-background border-border text-muted"
                }`}
              >
                {tabVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                {!tabVisible
                  ? "Oculto al cliente"
                  : shownCount === 0
                    ? "Encendido (0 bloques visibles)"
                    : `Cliente ve ${shownCount} de ${sections.length}`}
              </span>
            )}
          </div>
        </div>

        {canManage && (
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-background border border-border">
              <span className="text-xs font-medium whitespace-nowrap">Visible al cliente</span>
              <button
                type="button"
                role="switch"
                aria-checked={tabVisible}
                aria-label="Visible al cliente"
                onClick={toggleTabVisible}
                className={`relative w-10 h-5 rounded-full shrink-0 transition-colors ${
                  tabVisible ? "bg-emerald-500" : "bg-border"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    tabVisible ? "translate-x-5" : ""
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={() => addSection("content")}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs sm:text-sm font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              Documentación
            </button>

            <button
              type="button"
              onClick={() => addSection("payments")}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-border bg-background hover:bg-surface-hover text-xs sm:text-sm font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              Pagos
            </button>
          </div>
        )}
      </header>

      {/* Segmented View Filter */}
      {sections.length > 0 && (
        <div className="flex items-center gap-1.5 bg-surface border border-border rounded-xl p-1 w-fit max-w-full overflow-x-auto">
          {(
            [
              { id: "all", label: "Vista general" },
              { id: "content", label: `Documentación (${contentSections.length})` },
              { id: "payments", label: `Pagos (${paymentSections.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                view === item.id
                  ? "bg-primary text-white shadow-sm"
                  : "text-muted hover:text-foreground hover:bg-surface-hover"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-4 rounded-xl text-sm">
          {error}
        </div>
      )}

      {sections.length === 0 && !error && (
        <div className="py-12 px-4 text-center space-y-3 rounded-2xl border border-dashed border-border bg-surface/50">
          <FolderOpen className="w-8 h-8 text-muted mx-auto" />
          <p className="text-sm text-muted">
            {canManage
              ? "Todavía no hay bloques en este expediente. Crea un bloque de Documentación o Pagos arriba."
              : "Todavía no hay información publicada en este expediente."}
          </p>
        </div>
      )}

      {sections.length > 0 && (
        <DragDropContext onDragEnd={onDragEnd}>
          <div
            className={
              twoColumnOverview
                ? "grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
                : "space-y-4"
            }
          >
            {showContentColumn && (
              <div className={twoColumnOverview ? "xl:col-span-7 space-y-3" : "space-y-3"}>
                <div className="flex items-center justify-between px-1">
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                    Documentación y notas ({contentSections.length})
                  </h3>
                </div>
                {contentSections.length > 0 ? (
                  renderSectionList(contentSections, "dossier-content")
                ) : (
                  <p className="py-10 text-center text-sm text-muted rounded-2xl border border-dashed border-border">
                    No hay bloques de documentación todavía.
                  </p>
                )}
              </div>
            )}

            {showPaymentsColumn && (
              <div className={twoColumnOverview ? "xl:col-span-5 space-y-3" : "space-y-3"}>
                <div className="flex items-center justify-between px-1">
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                    Pagos y facturación ({paymentSections.length})
                  </h3>
                </div>
                {paymentSections.length > 0 ? (
                  renderSectionList(paymentSections, "dossier-payments")
                ) : (
                  <p className="py-10 text-center text-sm text-muted rounded-2xl border border-dashed border-border">
                    No hay bloques de pagos todavía.
                  </p>
                )}
              </div>
            )}
          </div>
        </DragDropContext>
      )}

      {toDelete && (
        <ConfirmDialog
          title="Eliminar bloque"
          message={`Se elimina "${toDelete.title || "este bloque"}" con todo lo que tiene adentro.`}
          confirmLabel="Eliminar"
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
