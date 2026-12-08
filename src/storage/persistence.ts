import { normalizePages } from '../domain/design/pages';
import type { Project } from '../domain/project/project';
import { createProject } from '../domain/project/project';
import { isUsableImage } from '../domain/design/images';
import { FONT_OPTIONS } from '../domain/design/text';
import { isValidMotionEffects } from '../domain/motion/effects';

const KEY = 'unwritten.projects.v2';
type Envelope = { version: 2; projects: Project[] };

let memory: Project[] | null = null;
let migrationBackup: string | null = null;
let lastSaveOk = false;
const listeners = new Set<() => void>();
export function subscribeSaveStatus(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function readRaw(): string | null {
  try { return (globalThis as any).localStorage?.getItem(KEY) ?? null; } catch { return null; }
}
function writeKey(key: string, v: string): boolean {
  try {
    const ls = (globalThis as any).localStorage;
    if (!ls) return false;
    ls.setItem(key, v);
    return ls.getItem(key) === v;
  } catch { return false; }
}

type RecordValue = Record<string, unknown>;
const record = (value: unknown): value is RecordValue => typeof value === 'object' && value !== null && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const positive = (value: unknown) => finite(value) && value > 0;
const named = (value: RecordValue) => typeof value.id === 'string' && typeof value.name === 'string';

function usableAutoLayout(value: unknown) {
  if (!record(value) || !record(value.padding)) return false;
  const padding = value.padding;
  return ['horizontal', 'vertical'].includes(String(value.direction))
    && finite(value.gap) && value.gap >= 0
    && ['top', 'right', 'bottom', 'left'].every(key => finite(padding[key]) && padding[key] >= 0)
    && ['start', 'center', 'end'].includes(String(value.align))
    && (value.justify === undefined || ['start', 'center', 'end', 'space-between'].includes(String(value.justify)))
    && (value.wrap === undefined || typeof value.wrap === 'boolean')
    && (value.lineGap === undefined || (finite(value.lineGap) && value.lineGap >= 0 && value.lineGap <= 1_000_000))
    && ['fixed', 'hug'].includes(String(value.width)) && ['fixed', 'hug'].includes(String(value.height));
}
function usableSizeLimits(value: unknown) {
  if (!record(value)) return false;
  if (!['minWidth', 'maxWidth', 'minHeight', 'maxHeight'].every(key => value[key] === undefined
    || (finite(value[key]) && value[key] >= 4 && value[key] <= 10_000_000))) return false;
  return (value.minWidth === undefined || value.maxWidth === undefined || Number(value.minWidth) <= Number(value.maxWidth))
    && (value.minHeight === undefined || value.maxHeight === undefined || Number(value.minHeight) <= Number(value.maxHeight));
}
function usableConstraints(value: unknown) {
  return record(value) && ['start', 'center', 'end', 'stretch'].includes(String(value.horizontal))
    && ['start', 'center', 'end', 'stretch'].includes(String(value.vertical));
}
function usableConstraintReference(value: unknown) {
  return record(value) && ['parentWidth', 'parentHeight', 'x', 'y', 'width', 'height'].every(key => finite(value[key]))
    && Number(value.parentWidth) >= 0 && Number(value.parentHeight) >= 0 && Number(value.width) >= 0 && Number(value.height) >= 0;
}
function usableComponent(value: unknown) {
  if (!record(value)) return false;
  if (value.kind === 'main') return true;
  return value.kind === 'instance' && typeof value.sourceId === 'string'
    && record(value.layerIds) && Object.values(value.layerIds).every(id => typeof id === 'string')
    && record(value.overrides) && Object.values(value.overrides).every(keys => Array.isArray(keys) && keys.every(key => typeof key === 'string'));
}

function usableLayer(value: unknown) {
  if (!record(value) || !named(value) || typeof value.type !== 'string') return false;
  return ['x', 'y', 'width', 'height', 'opacity', 'rotation', 'scaleX', 'scaleY', 'strokeWidth', 'cornerRadius'].every(k => finite(value[k]))
    && (value.type !== 'frame' || (positive(value.width) && positive(value.height)))
    && ['fill', 'stroke'].every(k => typeof value[k] === 'string')
    && (value.autoLayout === undefined || usableAutoLayout(value.autoLayout))
    && (value.layoutSizing === undefined || (record(value.layoutSizing)
      && ['fixed', 'fill'].includes(String(value.layoutSizing.width)) && ['fixed', 'fill'].includes(String(value.layoutSizing.height))))
    && (value.sizeLimits === undefined || usableSizeLimits(value.sizeLimits))
    && (value.layoutPosition === undefined || ['flow', 'absolute'].includes(String(value.layoutPosition)))
    && (value.constraints === undefined || usableConstraints(value.constraints))
    && (value.constraintReference === undefined || usableConstraintReference(value.constraintReference))
    && (value.component === undefined || usableComponent(value.component))
    && (value.image === undefined || (value.type === 'image' && isUsableImage(value.image)))
    && (value.fontFamily === undefined || FONT_OPTIONS.some(font => font.value === value.fontFamily))
    && (value.lineHeight === undefined || (finite(value.lineHeight) && value.lineHeight >= 0.5 && value.lineHeight <= 4))
    && (value.letterSpacing === undefined || (finite(value.letterSpacing) && value.letterSpacing >= -100 && value.letterSpacing <= 1000))
    && (value.textRunGap === undefined || (finite(value.textRunGap) && value.textRunGap >= 0 && value.textRunGap <= 1_000_000))
    && (value.textSizing === undefined || ['fixed', 'auto-width', 'auto-height'].includes(String(value.textSizing)))
    && (value.text == null || typeof value.text === 'string')
    && (value.textRuns == null || (Array.isArray(value.textRuns) && value.textRuns.every(run =>
      record(run) && typeof run.text === 'string' && typeof run.fill === 'string' && finite(run.fontSize))));
}

function usableComposition(value: unknown) {
  if (!record(value) || !named(value) || typeof value.sourceFrameId !== 'string') return false;
  return ['width', 'height', 'duration', 'frameRate'].every(k => positive(value[k]))
    && typeof value.background === 'string' && record(value.camera) && finite(value.camera.fov)
    && Array.isArray(value.lights) && value.lights.every(light => record(light) && named(light))
    && Array.isArray(value.layers) && value.layers.every(layer => record(layer) && named(layer)
      && typeof layer.sourceLayerId === 'string' && Array.isArray(layer.properties)
      && isValidMotionEffects(layer.effects)
      && (layer.baseValues === undefined || (record(layer.baseValues) && Object.entries(layer.baseValues).every(([key, value]) =>
        ['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity', 'z', 'rotationX', 'rotationY', 'anchorX', 'anchorY'].includes(key) && finite(value))))
      && layer.properties.every(track => record(track) && typeof track.property === 'string'
        && Array.isArray(track.keyframes) && track.keyframes.every(key => record(key)
          && typeof key.id === 'string' && finite(key.time) && finite(key.value))));
}

export function isUsableProject(value: unknown): value is Project {
  return record(value) && named(value) && record(value.design) && named(value.design)
    && (value.design.pages === undefined || (Array.isArray(value.design.pages) && value.design.pages.length > 0 && value.design.pages.every(page => record(page) && named(page) && typeof page.background === 'string')))
    && Array.isArray(value.design.layers) && value.design.layers.every(usableLayer)
    && Array.isArray(value.compositions) && value.compositions.every(usableComposition);
}

export function sanitizeProjects(list: unknown): Project[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: Project[] = [];
  for (const item of list) {
    if (!isUsableProject(item) || seen.has(item.id)) continue; // stable, unique IDs
    seen.add(item.id);
    out.push({ ...item, design: normalizePages(item.design), schemaVersion: 2, createdAt: item.createdAt ?? item.updatedAt ?? Date.now(), updatedAt: item.updatedAt ?? Date.now() });
  }
  return out;
}

export function loadProjects(): Project[] {
  if (memory) return memory;
  const raw = readRaw();
  if (raw == null) {
    // First launch: nothing saved yet. Seed a starter so the canvas isn't empty.
    memory = [createProject('Motion study · Example', true)];
    return memory;
  }
  try {
    const env = JSON.parse(raw) as Envelope;
    // An empty array is a valid persisted state (user deleted every project):
    // return it as-is instead of recreating a starter/demo project.
    if (env.version === 2 && Array.isArray(env.projects)) {
      if (env.projects.some(p => isUsableProject(p) && !p.design.pages?.length)) migrationBackup = raw;
      memory = sanitizeProjects(env.projects); return memory;
    }
  } catch { /* corrupted save → empty below, never silently insert demo content */ }
  // Corrupt or wrong-version save: stay safe and empty rather than inventing content.
  memory = [];
  return memory;
}

export function saveProjects(projects: Project[]): { durable: boolean } {
  memory = projects;
  const backedUp = !migrationBackup || writeKey(KEY + '.before-pages', migrationBackup);
  if (backedUp) migrationBackup = null;
  const durable = backedUp && writeKey(KEY, JSON.stringify({ version: 2, projects } satisfies Envelope));
  if (lastSaveOk !== durable) {
    lastSaveOk = durable;
    for (const listener of listeners) listener();
  }
  return { durable };
}
export const lastSaveWasDurable = () => lastSaveOk;
