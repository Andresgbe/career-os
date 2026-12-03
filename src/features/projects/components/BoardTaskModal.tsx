import { useState } from "react";
import { Star, Trash2, X } from "lucide-react";
import {
  TASK_PRIORITY_META,
  type BoardTaskRow,
  type TaskPriority,
} from "../types";

interface BoardTaskModalProps {
  task: BoardTaskRow;
  onClose: () => void;
  onSave: (
    fields: Pick<
      BoardTaskRow,
      "title" | "tag" | "assignee" | "due" | "priority" | "is_pinned"
    >
  ) => void;
  onDelete: () => void;
}

const PRIORITIES: TaskPriority[] = ["high", "medium", "low"];

export default function BoardTaskModal({
  task,
  onClose,
  onSave,
  onDelete,
}: BoardTaskModalProps) {
  const [title, setTitle] = useState(task.title);
  const [tag, setTag] = useState(task.tag);
  const [assignee, setAssignee] = useState(task.assignee);
  const [due, setDue] = useState(task.due ?? "");
  const [priority, setPriority] = useState<TaskPriority>(task.priority ?? "medium");
  const [isPinned, setIsPinned] = useState(Boolean(task.is_pinned));
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const input =
    "w-full h-10 px-3 rounded-lg bg-background border border-border text-sm outline-none focus:border-primary";

  function save() {
    if (!title.trim()) return;
    onSave({
      title: title.trim(),
      tag: tag.trim(),
      assignee: assignee.trim(),
      due: due || null,
      priority,
      is_pinned: isPinned,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-surface border border-border"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="font-semibold">Task</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="p-5 space-y-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs text-muted">Title</span>
            <textarea
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm outline-none focus:border-primary resize-none"
            />
          </label>

          {/* Priority + Pin */}
          <div className="flex items-end gap-3 flex-wrap">
            <div className="flex-1 min-w-[180px] space-y-1.5">
              <span className="text-xs text-muted block">Priority</span>
              <div className="grid grid-cols-3 gap-1.5">
                {PRIORITIES.map((p) => {
                  const meta = TASK_PRIORITY_META[p];
                  const active = priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`flex items-center justify-center gap-1.5 h-9 rounded-lg border text-xs font-medium transition-colors ${
                        active
                          ? meta.pillClass
                          : "border-border text-muted hover:bg-surface-hover"
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: meta.dotColor }}
                      />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsPinned((v) => !v)}
              className={`flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors ${
                isPinned
                  ? "border-amber-400/40 bg-amber-400/10 text-amber-300"
                  : "border-border text-muted hover:bg-surface-hover"
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isPinned ? "fill-amber-400 text-amber-400" : ""}`} />
              {isPinned ? "Pinned" : "Pin"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-muted">Tag</span>
              <input
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Payments, Design..."
                className={input}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs text-muted">Assignee</span>
              <input
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                placeholder="Name"
                className={input}
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs text-muted">Due date</span>
            <input
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className={input}
            />
          </label>
        </div>

        <footer className="flex items-center gap-2 px-5 py-4 border-t border-border">
          {confirmingDelete ? (
            <>
              <span className="text-sm text-red-400 flex-1">Delete this task?</span>
              <button
                onClick={() => setConfirmingDelete(false)}
                className="px-3 py-2 rounded-lg text-sm text-muted hover:text-foreground"
              >
                No
              </button>
              <button
                onClick={onDelete}
                className="px-3 py-2 rounded-lg bg-red-500/15 text-red-400 text-sm font-medium hover:bg-red-500/25"
              >
                Delete
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setConfirmingDelete(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-muted hover:text-red-400 hover:bg-surface-hover"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
              <span className="flex-1" />
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-surface-hover text-sm font-medium hover:bg-border"
              >
                Cancel
              </button>
              <button
                onClick={save}
                disabled={!title.trim()}
                className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover disabled:opacity-50"
              >
                Save
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
