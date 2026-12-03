import { useState } from "react";
import { Plus, Save, Tag, Trash2, X } from "lucide-react";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { errorMessage } from "../../../lib/errors";
import { deleteProject, saveProject } from "../api";
import {
  PROJECT_STAGES,
  type ProjectMilestone,
  type ProjectResource,
  type ProjectRow,
  type ProjectStatus,
} from "../types";

interface ProjectForm {
  name: string;
  client: string;
  status: ProjectStatus;
  description: string;
  tech_stack: string[];
  resources: ProjectResource[];
  milestones: ProjectMilestone[];
}

const emptyForm: ProjectForm = {
  name: "",
  client: "",
  status: "active",
  description: "",
  tech_stack: [],
  resources: [],
  milestones: [],
};

function toForm(project: ProjectRow): ProjectForm {
  return {
    name: project.name,
    client: project.client,
    status: project.status,
    description: project.description,
    tech_stack: [...project.tech_stack],
    resources: project.resources.map((r) => ({ ...r })),
    milestones: project.milestones.map((m) => ({ ...m })),
  };
}

interface ProjectModalProps {
  project: ProjectRow | null;
  nextSortOrder: number;
  onClose: () => void;
  onSaved: (project: ProjectRow) => void;
  onDeleted: (id: string) => void;
  canDelete?: boolean;
}

export default function ProjectModal({
  project,
  nextSortOrder,
  onClose,
  onSaved,
  onDeleted,
  canDelete = true,
}: ProjectModalProps) {
  const [form, setForm] = useState<ProjectForm>(
    project ? toForm(project) : emptyForm
  );
  const [techInput, setTechInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const addTech = () => {
    const value = techInput.trim();
    if (!value || form.tech_stack.includes(value)) {
      setTechInput("");
      return;
    }
    setForm({ ...form, tech_stack: [...form.tech_stack, value] });
    setTechInput("");
  };
  const removeTech = (tech: string) =>
    setForm({ ...form, tech_stack: form.tech_stack.filter((t) => t !== tech) });

  const handleSave = async () => {
    if (!form.name.trim()) {
      setError("Project name is required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = await saveProject(
        {
          name: form.name.trim(),
          client: form.client.trim(),
          status: form.status,
          description: form.description.trim(),
          tech_stack: form.tech_stack,
          milestones: form.milestones,
        },
        project?.id ?? null,
        nextSortOrder
      );
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err, "Error saving project"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!project) return;
    try {
      await deleteProject(project.id);
      onDeleted(project.id);
    } catch (err) {
      setError(errorMessage(err, "Delete failed"));
      setConfirmingDelete(false);
    }
  };

  const inputClass =
    "bg-background border border-border rounded-lg px-3 py-2 text-sm focus:border-primary outline-none w-full";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface border border-border rounded-2xl p-4 sm:p-5 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">
            {project ? "Edit project" : "New project"}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded text-muted hover:bg-surface-hover"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && <p className="text-sm text-red-400 mb-3">{error}</p>}

        <div className="space-y-4">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted">Project name *</label>
            <input
              autoFocus
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Acme Client Portal"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted">Client</label>
              <input
                type="text"
                value={form.client}
                onChange={(e) => setForm({ ...form, client: e.target.value })}
                placeholder="e.g. Acme Corp"
                className={inputClass}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted">Stage</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as ProjectStatus })
                }
                className={inputClass}
              >
                {PROJECT_STAGES.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted">Description</label>
            <textarea
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Scope, key deliverables, and client context..."
              className={`${inputClass} resize-y min-h-[92px]`}
            />
          </div>

          {/* Tech stack */}
          <div className="flex flex-col gap-2">
            <label className="text-xs text-muted">Tech stack</label>
            {form.tech_stack.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {form.tech_stack.map((tech) => (
                  <span
                    key={tech}
                    className="flex items-center gap-1 text-xs px-2.5 py-1 bg-surface-hover rounded-full text-muted"
                  >
                    {tech}
                    <button
                      onClick={() => removeTech(tech)}
                      className="hover:text-red-400"
                      aria-label={`Remove ${tech}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-muted shrink-0" />
              <input
                type="text"
                placeholder="e.g. React, Supabase (Enter to add)"
                value={techInput}
                onChange={(e) => setTechInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTech();
                  }
                }}
                className={inputClass}
              />
              <button
                onClick={addTech}
                className="p-2 rounded-lg text-primary hover:bg-surface-hover"
                title="Add tag"
                aria-label="Add tech tag"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between mt-6 pt-4 border-t border-border">
          {project && canDelete ? (
            <button
              onClick={() => setConfirmingDelete(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-red-400 hover:bg-surface-hover text-sm font-medium transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-surface-hover hover:bg-border text-foreground text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-medium transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : project ? "Update" : "Create"}
            </button>
          </div>
        </div>
      </div>

      {confirmingDelete && (
        <ConfirmDialog
          title="Delete project?"
          message={`"${project?.name}" will be permanently deleted.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}
    </div>
  );
}
