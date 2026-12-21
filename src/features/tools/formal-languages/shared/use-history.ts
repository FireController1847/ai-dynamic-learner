import { computed, ref, watch, type ComputedRef } from 'vue';

export const MAX_HISTORY = 3;

export interface GraphHistory {
  canUndo: ComputedRef<boolean>;
  canRedo: ComputedRef<boolean>;
  undo: () => void;
  redo: () => void;
  reset: () => void;
}

/**
 * Tracks up to 3 undoable/redoable snapshots of a graph model.
 * Callers supply `serialize` (excluding transient fields like test word)
 * and `apply` to restore a parsed snapshot in place.
 */
export function useGraphHistory<T>(
  serialize: () => string,
  apply: (snapshot: T) => void,
  sourceKey?: () => unknown,
): GraphHistory {
  const undoStack = ref<string[]>([]);
  const redoStack = ref<string[]>([]);
  let lastSnapshot = serialize();
  let applying = false;

  function pushUndo(snapshot: string) {
    const next = [...undoStack.value, snapshot];
    undoStack.value = next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
  }

  function reset() {
    undoStack.value = [];
    redoStack.value = [];
    lastSnapshot = serialize();
  }

  function undo() {
    if (!undoStack.value.length) return;
    const current = lastSnapshot;
    const target = undoStack.value[undoStack.value.length - 1]!;
    undoStack.value = undoStack.value.slice(0, -1);
    const nextRedo = [...redoStack.value, current];
    redoStack.value = nextRedo.length > MAX_HISTORY ? nextRedo.slice(nextRedo.length - MAX_HISTORY) : nextRedo;
    applying = true;
    try {
      apply(JSON.parse(target) as T);
      lastSnapshot = target;
    } finally {
      applying = false;
    }
  }

  function redo() {
    if (!redoStack.value.length) return;
    const current = lastSnapshot;
    const target = redoStack.value[redoStack.value.length - 1]!;
    redoStack.value = redoStack.value.slice(0, -1);
    pushUndo(current);
    applying = true;
    try {
      apply(JSON.parse(target) as T);
      lastSnapshot = target;
    } finally {
      applying = false;
    }
  }

  if (sourceKey) {
    watch(sourceKey, () => {
      reset();
    }, { flush: 'sync' });
  }

  watch(serialize, next => {
    if (applying || next === lastSnapshot) return;
    pushUndo(lastSnapshot);
    redoStack.value = [];
    lastSnapshot = next;
  }, { flush: 'sync' });

  return {
    canUndo: computed(() => undoStack.value.length > 0),
    canRedo: computed(() => redoStack.value.length > 0),
    undo,
    redo,
    reset,
  };
}
