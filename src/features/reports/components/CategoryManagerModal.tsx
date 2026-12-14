import { useState } from "react";
import { Check, FolderKanban, Pencil, Plus, Trash2, X } from "lucide-react";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { errorMessage } from "../../../lib/errors";
import { addCategory, deleteCategory, updateCategory } from "../api";
import { REPORT_COLORS, type ReportCategoryRow } from "../types";

interface CategoryManagerModalProps {
  categories: ReportCategoryRow[];
  onChange: (categories: ReportCategoryRow[]) => void;
  onClose: () => void;
}

export default function CategoryManagerModal({
  categories,
  onChange,
  onClose,
}: CategoryManagerModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(
    REPORT_COLORS[categories.length % REPORT_COLORS.length]
  );
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [toDelete, setToDelete] = useState<ReportCategoryRow | null>(null);
  const [error, setError] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || adding) return;
    setAdding(true);
    setError("");
    try {
      const created = await addCategory({
        name: trimmed,
        description: description.trim(),
        color,
        sort_order: categories.length,
      });
      onChange([...categories, created]);
      setName("");
      setDescription("");
      setColor(REPORT_COLORS[(categories.length + 1) % REPORT_COLORS.length]);
    } catch (err) {
      setError(errorMessage(err, "Could not create category"));
    } finally {
      setAdding(false);
    }
  }

  async function saveEdit(cat: ReportCategoryRow) {
    const nextName = draftName.trim();
    setEditingId(null);
    if (!nextName) return;
    const prev = categories;
    const patch = { name: nextName, description: draftDesc.trim() };
    onChange(categories.map((c) => (c.id === cat.id ? { ...c, ...patch } : c)));
    try {
      await updateCategory(cat.id, patch);
    } catch (err) {
      onChange(prev);
      setError(errorMessage(err, "Could not update category"));
    }
  }

  async function changeColor(cat: ReportCategoryRow, nextColor: string) {
    const prev = categories;
    onChange(categories.map((c) => (c.id === cat.id ? { ...c, color: nextColor } : c)));
    try {
      await updateCategory(cat.id, { color: nextColor });
    } catch (err) {
      onChange(prev);
      setError(errorMessage(err, "Could not update color"));
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    const target = toDelete;
    setToDelete(null);
    const prev = categories;
    onChange(categories.filter((c) => c.id !== target.id));
    try {
      await deleteCategory(target.id);
    } catch (err) {
      onChange(prev);
      setError(errorMessage(err, "Could not delete category"));
    }
  }

  const inputClass =
    "w-full bg-background border border-border rounded-lg px-3 py-2 text-sm outline-none focus:border-primary";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-border"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="font-semibold flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-primary" />
            Categories & Environments
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-5">
          {error && <p className="text-sm text-red-400">{error}</p>}

          {/* Create new category/environment */}
          <form
            onSubmit={handleCreate}
            className="bg-background border border-border rounded-xl p-3.5 space-y-3"
          >
            <p className="text-xs font-semibold text-muted uppercase tracking-wider">
              New Category / Environment
            </p>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                aria-label="Category color"
                className="w-8 h-8 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
              />
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name (e.g. Social Media, Ads, Finance...)"
                className={inputClass}
              />
            </div>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description (optional)"
              className={inputClass}
            />
            <button
              type="submit"
              disabled={!name.trim() || adding}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {adding ? "Creating..." : "Add Category"}
            </button>
          </form>

          {/* Existing categories */}
          {categories.length === 0 ? (
            <p className="text-sm text-muted text-center py-4">
              No categories yet. Create one above.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {categories.map((cat) => (
                <li key={cat.id} className="py-2.5 flex items-start gap-2.5">
                  <input
                    type="color"
                    value={cat.color}
                    onChange={(e) => changeColor(cat, e.target.value)}
                    aria-label={`Color for ${cat.name}`}
                    className="w-4 h-4 mt-1 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                  />

                  {editingId === cat.id ? (
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <input
                        autoFocus
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEdit(cat);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        className="w-full bg-background border border-primary rounded px-2.5 py-1 text-sm outline-none"
                      />
                      <input
                        value={draftDesc}
                        onChange={(e) => setDraftDesc(e.target.value)}
                        placeholder="Description"
                        className="w-full bg-background border border-border rounded px-2.5 py-1 text-xs outline-none"
                      />
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => saveEdit(cat)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-400 text-xs font-medium"
                        >
                          <Check className="w-3 h-3" />
                          Save
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1 rounded text-xs text-muted hover:text-foreground"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{cat.name}</p>
                      {cat.description && (
                        <p className="text-xs text-muted truncate">{cat.description}</p>
                      )}
                    </div>
                  )}

                  {editingId !== cat.id && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        onClick={() => {
                          setEditingId(cat.id);
                          setDraftName(cat.name);
                          setDraftDesc(cat.description);
                        }}
                        className="p-1.5 rounded text-muted hover:text-primary hover:bg-surface-hover"
                        aria-label={`Edit ${cat.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setToDelete(cat)}
                        className="p-1.5 rounded text-muted hover:text-red-400 hover:bg-surface-hover"
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {toDelete && (
        <ConfirmDialog
          title="Delete category"
          message={`Delete "${toDelete.name}"? Existing reports stay intact under "Uncategorized".`}
          confirmLabel="Delete"
          onCancel={() => setToDelete(null)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}
