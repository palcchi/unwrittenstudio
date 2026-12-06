// Local-first persistence. Versioned envelope; migrate() is the single place
// old saves are upgraded. Web uses localStorage; native keeps an in-memory
// copy until AsyncStorage/SQLite lands (documented limitation, not fake save).
import type { Project } from '../domain/project/project';
import { createProject } from '../domain/project/project';

const KEY = 'unwritten.projects.v2';
type Envelope = { version: 2; projects: Project[] };

let memory: Project[] | null = null;
let lastSaveOk = true;
function readRaw(): string | null {
  try { return (globalThis as any).localStorage?.getItem(KEY) ?? null; } catch { return null; }
}
function writeRaw(v: string): boolean {
  try {
    const ls = (globalThis as any).localStorage;
    if (!ls) return false; // native: in-memory only, reported honestly by callers
    ls.setItem(KEY, v);
    return ls.getItem(KEY) === v;
  } catch { return false; }
}

/** Minimal structural guard so a hand-edited or partially written save can
 * never crash the shell: entries without a usable design document are dropped,
 * missing collections are repaired instead of throwing during render. */
export function isUsableProject(p: unknown): p is Project {
  if (!p || typeof p !== 'object') return false;
  const c = p as Partial<Project>;
  return typeof c.id === 'string' && typeof c.name === 'string'
    && !!c.design && Array.isArray((c.design as Project['design']).layers)
    && Array.isArray(c.compositions);
}

export function sanitizeProjects(list: unknown): Project[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: Project[] = [];
  for (const item of list) {
    if (!isUsableProject(item) || seen.has(item.id)) continue; // stable, unique IDs
    seen.add(item.id);
    out.push({ ...item, schemaVersion: 2, createdAt: item.createdAt ?? item.updatedAt ?? Date.now(), updatedAt: item.updatedAt ?? Date.now() });
  }
  return out;
}

export function loadProjects(): Project[] {
  if (memory) return memory;
  const raw = readRaw();
  if (raw == null) {
    // First launch: nothing saved yet. Seed a starter so the canvas isn't empty.
    memory = [createProject('Untitled project')];
    return memory;
  }
  try {
    const env = JSON.parse(raw) as Envelope;
    // An empty array is a valid persisted state (user deleted every project):
    // return it as-is instead of recreating a starter/demo project.
    if (env.version === 2 && Array.isArray(env.projects)) { memory = sanitizeProjects(env.projects); return memory; }
  } catch { /* corrupted save → empty below, never silently insert demo content */ }
  // Corrupt or wrong-version save: stay safe and empty rather than inventing content.
  memory = [];
  return memory;
}

/** Persist and report whether the durable (web localStorage) write landed.
 * On native the in-memory copy always succeeds but nothing is durable across
 * restarts yet, so `durable` stays false and the UI must say "Local draft". */
export function saveProjects(projects: Project[]): { durable: boolean } {
  memory = projects;
  lastSaveOk = writeRaw(JSON.stringify({ version: 2, projects } satisfies Envelope));
  return { durable: lastSaveOk };
}
export const lastSaveWasDurable = () => lastSaveOk;
