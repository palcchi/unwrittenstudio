import { isSameProject, takeFuture, takePast } from './motionHistory';
import { syncProject, type Project } from '../project/project';
import { applyAutoLayout } from '../design/layout';
import { markComponentOverrides, syncComponents } from '../design/components';
import type { DesignDocument } from '../design/document';
import { motionHierarchyError, rebaseHierarchyMotion } from '../motion/hierarchy';
import { captureConstraintEdits } from '../design/constraints';

export type EditPhase = 'commit' | 'preview' | 'system';
export type ProjectEdit = Project | ((current: Project) => Project);
export type HistoryEntry = { past: Project[]; future: Project[]; pending?: Project };
export type EditorState = { projects: Project[]; histories: Record<string, HistoryEntry> };
const emptyHistory = (): HistoryEntry => ({ past: [], future: [] });

/** The UI preflight and actual transaction must validate the same propagated
 * hierarchy, including affected component instances and derived layout. */
export function normalizeDesignEdit(previous: DesignDocument, next: DesignDocument): DesignDocument {
  if (previous === next) return next;
  const anchored = captureConstraintEdits(previous, next);
  return applyAutoLayout(syncComponents(applyAutoLayout(markComponentOverrides(previous, anchored))));
}

/** One project history across Design and Motion. Gesture previews replace the
 * live document; only the starting snapshot enters history on release. UI
 * selection, camera, and playhead never enter these snapshots. */
export function createProjectEditorStore(projects: Project[]) {
  let state: EditorState = { projects, histories: {} };
  const listeners = new Set<() => void>();
  const publish = (next: EditorState) => {
    if (next === state) return;
    state = next;
    listeners.forEach(listener => listener());
  };
  const get = (id: string) => state.projects.find(project => project.id === id);
  const replace = (project: Project, history: HistoryEntry) => publish({
    projects: state.projects.map(item => item.id === project.id ? project : item),
    histories: { ...state.histories, [project.id]: history },
  });
  const end = (id: string, cancel = false) => {
    const current = get(id), history = state.histories[id];
    if (!current || !history?.pending) return;
    const { pending, ...previous } = history;
    if (cancel) replace(pending, previous);
    else replace(current, isSameProject(pending, current) ? previous : {
      past: takePast(previous.past, pending), future: [],
    });
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    setProjects(update: Project[] | ((previous: Project[]) => Project[])) {
      const next = typeof update === 'function' ? update(state.projects) : update;
      if (next === state.projects) return;
      // Import/replacement from the project browser must not leave stale undo
      // snapshots capable of restoring a different imported document.
      const histories = Object.fromEntries(Object.entries(state.histories).filter(([id]) => {
        const before = get(id), after = next.find(project => project.id === id);
        return before && after && isSameProject(before, after);
      }));
      publish({ projects: next, histories });
    },
    change(id: string, update: ProjectEdit, phase: EditPhase = 'commit') {
      const current = get(id);
      if (!current) return;
      const edited = typeof update === 'function' ? update(current) : update;
      // Detect explicit instance edits before layout/source propagation changes
      // geometry. Both derived passes belong to the same undoable user action.
      const design = normalizeDesignEdit(current.design, edited.design);
      if (motionHierarchyError(current, design)) return;
      const next = syncProject(rebaseHierarchyMotion(current, design === edited.design ? edited : { ...edited, design }));
      let history = state.histories[id] ?? emptyHistory();
      if (phase === 'system') {
        if (!isSameProject(current, next)) replace(next, history);
        return;
      }
      if (phase === 'preview') {
        if (isSameProject(current, next)) return;
        history = { ...history, pending: history.pending ?? current };
        replace({ ...next, updatedAt: Date.now() }, history);
        return;
      }
      const baseline = history.pending ?? current;
      const { pending: _pending, ...settled } = history;
      if (isSameProject(baseline, next)) {
        if (history.pending) replace(next, settled);
        return;
      }
      replace({ ...next, updatedAt: Date.now() }, { past: takePast(history.past, baseline), future: [] });
    },
    begin(id: string) {
      const current = get(id), history = state.histories[id] ?? emptyHistory();
      if (current && !history.pending) replace(current, { ...history, pending: current });
    },
    end,
    undo(id: string) {
      end(id);
      const current = get(id), history = state.histories[id];
      const previous = history?.past.at(-1);
      if (!current || !history || !previous) return;
      replace(previous, { past: history.past.slice(0, -1), future: takeFuture(history.future, current) });
    },
    redo(id: string) {
      end(id);
      const current = get(id), history = state.histories[id];
      const next = history?.future[0];
      if (!current || !history || !next) return;
      replace(next, { past: takePast(history.past, current), future: history.future.slice(1) });
    },
  };
}

export type ProjectHistoryControls = {
  canUndo: boolean; canRedo: boolean;
  begin: () => void; end: (cancel?: boolean) => void;
  undo: () => void; redo: () => void;
};
