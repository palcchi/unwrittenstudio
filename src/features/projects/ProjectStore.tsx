import { createContext, useContext, useEffect, useState, useSyncExternalStore, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import type { Project } from '../../domain/project/project';
import { lastSaveWasDurable, loadProjects, saveProjects, subscribeSaveStatus } from '../../storage/persistence';

type Store = { projects: Project[]; setProjects: Dispatch<SetStateAction<Project[]>>; durable: boolean };
const Context = createContext<Store | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState(loadProjects);
  const durable = useSyncExternalStore(subscribeSaveStatus, lastSaveWasDurable, () => false);
  useEffect(() => { saveProjects(projects); }, [projects]);
  return <Context.Provider value={{ projects, setProjects, durable }}>{children}</Context.Provider>;
}

export function useProjects() {
  const store = useContext(Context);
  if (!store) throw new Error('ProjectProvider is missing');
  return store;
}
