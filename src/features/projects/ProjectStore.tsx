import { createContext, useContext, useEffect, useState, useSyncExternalStore, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import type { Project } from '../../domain/project/project';
import { lastSaveWasDurable, loadProjects, saveProjects, subscribeSaveStatus } from '../../storage/persistence';
import { createProjectEditorStore, type EditPhase, type ProjectEdit, type ProjectHistoryControls, type HistoryEntry } from '../../domain/commands/projectHistory';

type Store = { projects: Project[]; setProjects: Dispatch<SetStateAction<Project[]>>; durable: boolean;
  histories: Record<string, HistoryEntry>; editor: ReturnType<typeof createProjectEditorStore> };
const Context = createContext<Store | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [editor] = useState(() => createProjectEditorStore(loadProjects()));
  const { projects, histories } = useSyncExternalStore(editor.subscribe, editor.getSnapshot, editor.getSnapshot);
  const durable = useSyncExternalStore(subscribeSaveStatus, lastSaveWasDurable, () => false);
  useEffect(() => { saveProjects(projects); }, [projects]);
  return <Context.Provider value={{ projects, setProjects: editor.setProjects, durable, histories, editor }}>{children}</Context.Provider>;
}

export function useProjectEditor(id: string | undefined) {
  const { editor, histories } = useProjects();
  const entry = id ? histories[id] : undefined;
  const history: ProjectHistoryControls = {
    canUndo: !!entry?.past.length, canRedo: !!entry?.future.length,
    begin: () => { if (id) editor.begin(id); },
    end: cancel => { if (id) editor.end(id, cancel); },
    undo: () => { if (id) editor.undo(id); },
    redo: () => { if (id) editor.redo(id); },
  };
  return { history, change: (update: ProjectEdit, phase: EditPhase = 'commit') => { if (id) editor.change(id, update, phase); } };
}

export function useProjects() {
  const store = useContext(Context);
  if (!store) throw new Error('ProjectProvider is missing');
  return store;
}
