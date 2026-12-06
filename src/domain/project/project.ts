// Project aggregate: one project owns one Design document + many compositions.
// Synchronization contract (brief §4): renames/resizes/new layers propagate;
// deleted sources orphan their motion layer (keyframes preserved); edited
// source geometry only changes the *base* value, never animated overrides.
import { createDesignDocument, createId, framesOf, type DesignDocument } from '../design/document';
import { createComposition, type Composition } from '../motion/composition';

export type Project = {
  id: string; name: string; starred?: boolean; createdAt: number; updatedAt: number;
  design: DesignDocument; compositions: Composition[]; schemaVersion: 2;
};

export const touch = (p: Project): Project => ({ ...p, updatedAt: Date.now() });

export function createProject(name = 'Untitled project', demo = false): Project {
  const design = createDesignDocument(`${name} — Design`);
  if (!demo) design.layers = [];
  const comp = design.layers[0] ? createComposition(design, design.layers[0].id, 30, 10, demo) : null;
  const now = Date.now();
  return { id: createId('project'), name, createdAt: now, updatedAt: now, design, compositions: comp ? [comp] : [], schemaVersion: 2 };
}

export function compositionForFrame(p: Project, frameId: string) { return p.compositions.find((c) => c.sourceFrameId === frameId); }

export function ensureComposition(p: Project, frameId: string): Project {
  if (compositionForFrame(p, frameId)) return p;
  const comp = createComposition(p.design, frameId);
  return comp ? touch({ ...p, compositions: [...p.compositions, comp] }) : p;
}

/** Reconcile every composition with its source frame.
 * - Idempotent: returns the same `p` reference when nothing changed, so callers
 *   can `useMemo` on it and persist only when `synced !== project` (no feedback loops).
 * - Never drops keyframes: deleted sources only flip `orphaned` (layers and their
 *   compositions keep identity + animation data); a restored source with the same
 *   stable ID reconciles back to `orphaned: false` with keyframes intact.
 * - Source geometry/metadata (frame size, background, layer names) propagate;
 *   animated overrides are never overwritten — the evaluator reads base values
 *   live from the Design source, so geometry edits flow without touching keyframes.
 */
export function syncProject(p: Project): Project {
  let changed = false;
  const compositions = p.compositions.map((comp) => {
    const frame = p.design.layers.find((l) => l.id === comp.sourceFrameId);
    if (!frame) {
      // Frame deleted: keep the composition (identity + all keyframes) and mark
      // every still-linked layer orphaned. Restoring the frame reconciles below.
      let compChanged = false;
      const layers = comp.layers.map((ml) => {
        if (!ml.orphaned) { compChanged = true; return { ...ml, orphaned: true }; }
        return ml;
      });
      if (compChanged) changed = true;
      return compChanged ? { ...comp, layers } : comp;
    }
    const sourceLayers = p.design.layers.filter((l) => l.parentId === frame.id && l.motionEnabled !== false);
    const known = new Set(comp.layers.map((l) => l.sourceLayerId));
    const added = sourceLayers.filter((s) => !known.has(s.id)).map((s) => ({ id: createId('mlayer'), sourceLayerId: s.id, name: s.name, visible: s.visible, locked: false, orphaned: false, is3D: false, properties: [] as Composition['layers'][number]['properties'], parentId: null, anchorX: 0, anchorY: 0 }));
    if (added.length) changed = true;
    const reconciled = [...comp.layers.map((ml) => {
      const src = sourceLayers.find((s) => s.id === ml.sourceLayerId);
      if (src) {
        // Restored or renamed source: relink by stable ID, keep animation data.
        if (ml.orphaned || ml.name !== src.name) { changed = true; return { ...ml, name: src.name, orphaned: false }; }
        return ml;
      }
      if (!ml.orphaned) { changed = true; return { ...ml, orphaned: true }; }
      return ml;
    }), ...added];
    const bySource = new Map(reconciled.map(layer => [layer.sourceLayerId, layer]));
    const layers = [...sourceLayers.map(source => bySource.get(source.id)!), ...reconciled.filter(layer => layer.orphaned)];
    const orderChanged = layers.some((layer, index) => layer !== comp.layers[index]);
    if (orderChanged) changed = true;
    const metaChanged = comp.name !== frame.name || comp.width !== frame.width || comp.height !== frame.height || comp.background !== frame.fill;
    if (metaChanged) changed = true;
    return metaChanged || layers.length !== comp.layers.length || orderChanged
      ? { ...comp, name: frame.name, width: frame.width, height: frame.height, background: frame.fill, layers }
      : comp;
  });
  if (!changed) return p;
  return touch({ ...p, compositions });
}

export const frameSummaries = (p: Project) => framesOf(p.design).map((f) => ({ frame: f, composition: compositionForFrame(p, f.id) ?? null, childCount: p.design.layers.filter((l) => l.parentId === f.id).length }));

/** Compositions whose source frame no longer exists in Design (frame deleted).
 * These vanish from `frameSummaries` (which is frame-driven), so the Motion
 * browser lists them separately to stay reachable. NOT "all layers orphaned":
 * a live-frame comp with individually deleted layers still resolves via its
 * frame row, so it stays out of this list (no duplicates). Uses the same
 * resolution predicate as `syncProject`'s frame-deleted branch.
 * Pure derivation — no sync/persistence semantics changed.
 */
export const isOrphanComposition = (p: Project, c: Composition) =>
  !p.design.layers.some((l) => l.id === c.sourceFrameId);
export const orphanCompositions = (p: Project) => p.compositions.filter((c) => isOrphanComposition(p, c));
