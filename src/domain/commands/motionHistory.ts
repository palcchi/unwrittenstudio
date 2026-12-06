// Bounded document history for the Motion workspace.
//
// Concept (borrowed from the Design workspace, not copied): every committed
// document mutation pushes the *previous* project snapshot onto `past` and
// clears `future`. Undo/redo only swap snapshots via `onChange` — they never
// touch selection, playback, zoom, or any other transient UI state, which
// lives outside the snapshots and is therefore never recorded.
//
// Bounds and dedup: `past`/`future` are capped at MOTION_HISTORY_LIMIT and a
// commit whose content (ignoring the `updatedAt` stamp) already matches the
// current snapshot is dropped, so no-op syncs and repeat writes add nothing.
import type { Project } from '../project/project';

export const MOTION_HISTORY_LIMIT = 50;

/** Content equality for history purposes. Ignores `updatedAt` so a bare
 * re-stamp (autosave touch, idempotent re-sync) never counts as an edit. */
export function isSameProject(a: Project, b: Project): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0 });
  } catch {
    return false;
  }
}

/** Append `current` to `past`, keeping at most `limit` entries. */
export function takePast<T>(past: T[], current: T, limit: number = MOTION_HISTORY_LIMIT): T[] {
  const cap = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : MOTION_HISTORY_LIMIT;
  const retained = Math.max(0, cap - 1);
  const previous = retained === 0 ? [] : past.slice(-retained);
  return [...previous, current];
}

/** Prepend `current` to `future`, keeping at most `limit` entries. */
export function takeFuture<T>(future: T[], current: T, limit: number = MOTION_HISTORY_LIMIT): T[] {
  const cap = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : MOTION_HISTORY_LIMIT;
  return [current, ...future].slice(0, cap);
}
