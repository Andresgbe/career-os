import { errorMessage } from "../../lib/errors";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { MODULES } from "../../lib/modules";
import { usePermissions } from "../../hooks/usePermissions";
import {
  getColumns,
  addColumn,
  getModulePositions,
  addModulePosition,
} from "./api";
import type { ColumnRow, ModulePositionRow } from "./types";

const DEFAULT_COLUMN_NAME = "Módulos";
const DISABLED_MODULES_KEY = "nexus:disabled-modules";
const DEFAULT_HIDDEN_MODULES = ["pipeline"];
const DEFAULT_HIDDEN_INIT_KEY = "nexus:default-hidden-pipeline-v1";

function readDisabledModules(): string[] {
  try {
    const raw = localStorage.getItem(DISABLED_MODULES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const current = Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
    if (!localStorage.getItem(DEFAULT_HIDDEN_INIT_KEY)) {
      const merged = Array.from(new Set([...current, ...DEFAULT_HIDDEN_MODULES]));
      localStorage.setItem(DISABLED_MODULES_KEY, JSON.stringify(merged));
      localStorage.setItem(DEFAULT_HIDDEN_INIT_KEY, "1");
      return merged;
    }
    return current;
  } catch {
    return DEFAULT_HIDDEN_MODULES;
  }
}

interface BoardContextValue {
  columns: ColumnRow[];
  positions: ModulePositionRow[];
  disabledModules: string[];
  isModuleDisabled: (moduleId: string) => boolean;
  disableModule: (moduleId: string) => void;
  enableModule: (moduleId: string) => void;
  loading: boolean;
  loadError: string;
  setColumns: Dispatch<SetStateAction<ColumnRow[]>>;
  setPositions: Dispatch<SetStateAction<ModulePositionRow[]>>;
}

const BoardContext = createContext<BoardContextValue | null>(null);

// Single source of truth for the dashboard's module board (columns + which
// module sits in which column), shared between ModuleBoard (the draggable
// board itself) and ModuleNavGroups (the grouped topbar/drawer nav) so a
// rename, add, delete, or drag in one place is instantly reflected in the
// other — they're reading and writing the same React state, not two
// independent fetches.
export function BoardProvider({ children }: { children: ReactNode }) {
  const { canView, isAdmin, loading: permissionsLoading } = usePermissions();
  const [columns, setColumns] = useState<ColumnRow[]>([]);
  const [positions, setPositions] = useState<ModulePositionRow[]>([]);
  const [disabledModules, setDisabledModules] = useState<string[]>(readDisabledModules);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  function persistDisabled(next: string[]) {
    try {
      localStorage.setItem(DISABLED_MODULES_KEY, JSON.stringify(next));
    } catch {
      // private mode
    }
  }

  const isModuleDisabled = (moduleId: string) => disabledModules.includes(moduleId);

  const disableModule = (moduleId: string) => {
    setDisabledModules((prev) => {
      if (prev.includes(moduleId)) return prev;
      const next = [...prev, moduleId];
      persistDisabled(next);
      return next;
    });
  };

  const enableModule = (moduleId: string) => {
    setDisabledModules((prev) => {
      if (!prev.includes(moduleId)) return prev;
      const next = prev.filter((id) => id !== moduleId);
      persistDisabled(next);
      return next;
    });
  };
  // El sembrado inserta filas. En StrictMode el efecto corre dos veces, y
  // dos pasadas sobre un tablero vacío chocan contra la clave única
  // (user_id, module_id). Se siembra una sola vez por montaje.
  const seeded = useRef(false);

  useEffect(() => {
    if (permissionsLoading) return;
    // El tablero es del administrador: un invitado no tiene board, ni
    // columnas que crear. Se queda vacío y la nav le muestra una lista
    // plana de lo que le asignaron.
    if (!isAdmin) return;
    if (seeded.current) return;
    seeded.current = true;

    // Sembrar el tablero con módulos que la cuenta no puede abrir le
    // dejaría tarjetas muertas en el dashboard.
    const allowed = MODULES.filter((m) => canView(m.id));

    Promise.all([getColumns(), getModulePositions()])
      .then(async ([cols, poss]) => {
        let nextColumns = cols;
        let nextPositions = poss;

        if (nextColumns.length === 0) {
          const col = await addColumn(DEFAULT_COLUMN_NAME, 0);
          nextColumns = [col];
          nextPositions = await Promise.all(
            allowed.map((m, i) => addModulePosition(m.id, col.id, i))
          );
        } else {
          const missing = allowed.filter(
            (m) => !nextPositions.some((p) => p.module_id === m.id)
          );
          if (missing.length > 0) {
            const firstCol = nextColumns[0];
            const base = nextPositions.filter((p) => p.column_id === firstCol.id).length;
            const added = await Promise.all(
              missing.map((m, i) => addModulePosition(m.id, firstCol.id, base + i))
            );
            nextPositions = [...nextPositions, ...added];
          }
        }

        setColumns(nextColumns);
        setPositions(nextPositions);
      })
      .catch((err) => setLoadError(errorMessage(err, "Error loading board")))
      .finally(() => setLoading(false));
  }, [permissionsLoading, isAdmin, canView]);

  return (
    <BoardContext.Provider
      value={{
        columns,
        positions,
        disabledModules,
        isModuleDisabled,
        disableModule,
        enableModule,
        // Un invitado no carga tablero, así que nunca está esperando por uno
        loading: isAdmin ? loading : false,
        loadError,
        setColumns,
        setPositions,
      }}
    >
      {children}
    </BoardContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useBoardContext(): BoardContextValue {
  const ctx = useContext(BoardContext);
  if (!ctx) throw new Error("useBoardContext must be used within BoardProvider");
  return ctx;
}
