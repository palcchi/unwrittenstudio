import { aroundPivot, compose, identity, inverse, type Affine } from '../animation/affine';
import { createId, createLayer, selectedTree, type DesignDocument, type DesignLayer } from './document';
import { layerState, selectionRoots, transformPoint, worldMatrix } from './geometry';
import { defaultAutoLayout, getAutoLayout } from './layout';
import { sourceFrame } from './pages';
import { textScaleForLayer } from './text';

export type HierarchyResult = { document: DesignDocument; selectedIds: string[]; error?: string };
export type LayerDropPosition = 'before' | 'after' | 'inside';
const fail = (document: DesignDocument, ids: string[], error: string): HierarchyResult => ({ document, selectedIds: ids, error });
const success = (document: DesignDocument, selectedIds: string[]): HierarchyResult => ({ document, selectedIds });
const container = (layer: DesignLayer) => layer.type === 'frame' || layer.type === 'group';
const byId = (doc: DesignDocument, id: string | null) => doc.layers.find(layer => layer.id === id);

/** Older sample documents tie font sizes to their enclosing frame width.
 * Bake that display scale when hierarchy changes its frame context so wrapping
 * or moving artwork cannot silently resize its text, labels or paragraph gap. */
function preserveTextScale(previous: DesignDocument, next: DesignDocument, layoutContainer?: string): DesignDocument {
  const oldLayers = new Map(previous.layers.map(layer => [layer.id, layer]));
  const layoutChildren = layoutContainer ? new Set(selectedTree(next, [layoutContainer]).map(layer => layer.id)) : undefined;
  let changed = false;
  const layers = next.layers.map(layer => {
    const old = oldLayers.get(layer.id);
    if (!old?.renderAtFitScale || (!layoutChildren?.has(layer.id) && sourceFrame(previous, old.id)?.id === sourceFrame(next, layer.id)?.id)) return layer;
    const scale = textScaleForLayer(previous, old);
    changed = true;
    return { ...layer, renderAtFitScale: false,
      ...(layer.type === 'text' ? { fontSize: (layer.fontSize ?? 32) * scale, textRunGap: (layer.textRunGap ?? 16) * scale } : {}),
      ...(layer.textRuns ? { textRuns: layer.textRuns.map(run => ({ ...run, fontSize: run.fontSize * scale })) } : {}),
      ...(layer.label ? { labelFontSize: (layer.labelFontSize ?? 16) * scale } : {}),
      ...(layer.letterSpacing !== undefined ? { letterSpacing: layer.letterSpacing * scale } : {}),
    };
  });
  return changed ? { ...next, layers } : next;
}


function ancestry(doc: DesignDocument, layer: DesignLayer): DesignLayer[] | null {
  const result: DesignLayer[] = [], seen = new Set<string>();
  let current: DesignLayer | undefined = layer;
  while (current) {
    if (seen.has(current.id) || seen.size > 256) return null;
    seen.add(current.id); result.push(current);
    if (!current.parentId) break;
    current = byId(doc, current.parentId);
    if (!current) return null;
  }
  return result;
}
const pageOf = (doc: DesignDocument, layer: DesignLayer) => ancestry(doc, layer)?.at(-1)?.pageId ?? doc.pages[0]?.id;
function rootsFor(doc: DesignDocument, ids: string[]) {
  if (!ids.length || ids.some(id => !byId(doc, id))) return [];
  return selectionRoots(doc, ids);
}
function wrapError(doc: DesignDocument, ids: string[]) {
  const roots = rootsFor(doc, ids);
  if (!roots.length) return 'Select one or more layers first.';
  if (roots.some(layer => !ancestry(doc, layer))) return 'Repair the layer hierarchy before moving these layers.';
  if (roots.some(layer => ![layer.x, layer.y, layer.width, layer.height, layer.rotation, layer.scaleX, layer.scaleY].every(Number.isFinite) || layer.width < 0 || layer.height < 0)) return 'Repair the selected layer geometry before wrapping it.';
  if (roots.some(layer => layerState(doc, layer).locked)) return 'Unlock the selected layers before changing their hierarchy.';
  if (roots.some(layer => layer.parentId !== roots[0].parentId || pageOf(doc, layer) !== pageOf(doc, roots[0]))) return 'Select layers in the same container to wrap them together.';
  return undefined;
}
export const canWrapSelection = (doc: DesignDocument, ids: string[]) => !wrapError(doc, ids);
export const canUngroupSelection = (doc: DesignDocument, ids: string[]) => {
  const roots = rootsFor(doc, ids);
  return roots.length > 0 && roots.every(layer => layer.type === 'group' && !!ancestry(doc, layer) && !layerState(doc, layer).locked);
};

/** A layer supports translation, rotation and signed scale, but not shear.
 * Refuse an unrepresentable transform instead of subtly moving the artwork. */
function geometryFromMatrix(layer: DesignLayer, matrix: Affine): Partial<DesignLayer> | null {
  const [a, b, c, d, tx, ty] = matrix;
  if (!matrix.every(Number.isFinite)) return null;
  const magnitude = Math.hypot(a, b), second = Math.hypot(c, d);
  const sx = layer.scaleX < 0 ? -magnitude : magnitude;
  if (magnitude < 1e-10 || second < 1e-10) return null;
  if (Math.abs(a * c + b * d) > 1e-7 * magnitude * second) return null;
  const sy = (a * d - b * c) / sx;
  const angle = Math.atan2(b / sx, a / sx) * 180 / Math.PI;
  const rotation = angle + Math.round((layer.rotation - angle) / 360) * 360;
  const px = layer.width / 2, py = layer.height / 2;
  return { x: tx - px + a * px + c * py, y: ty - py + b * px + d * py, rotation, scaleX: sx, scaleY: sy };
}
function localBounds(layer: DesignLayer) {
  const m = aroundPivot(layer.x, layer.y, layer.rotation, layer.scaleX, layer.scaleY, layer.width / 2, layer.height / 2);
  const points = [{ x: 0, y: 0 }, { x: layer.width, y: 0 }, { x: 0, y: layer.height }, { x: layer.width, y: layer.height }].map(p => transformPoint(m, p));
  const x = Math.min(...points.map(p => p.x)), y = Math.min(...points.map(p => p.y));
  return { x, y, width: Math.max(...points.map(p => p.x)) - x, height: Math.max(...points.map(p => p.y)) - y };
}

/** Keep each subtree together and insert it at a sibling index, back to front.
 * `index` is measured after removing the moved roots from the destination. */
function insertTrees(doc: DesignDocument, movingIds: string[], parentId: string | null, index: number, additions: DesignLayer[] = []) {
  const moving = new Set(selectedTree(doc, movingIds).map(layer => layer.id));
  const trees = movingIds.flatMap(id => selectedTree(doc, [id]));
  const remaining = doc.layers.filter(layer => !moving.has(layer.id));
  const siblings = remaining.filter(layer => layer.parentId === parentId);
  const at = Math.max(0, Math.min(siblings.length, Number.isFinite(index) ? Math.trunc(index) : siblings.length));
  let insertion: number;
  if (at < siblings.length) insertion = remaining.findIndex(layer => layer.id === siblings[at].id);
  else if (siblings.length) {
    const lastTree = new Set(selectedTree({ ...doc, layers: remaining }, [siblings.at(-1)!.id]).map(layer => layer.id));
    insertion = remaining.reduce((end, layer, i) => lastTree.has(layer.id) ? i + 1 : end, 0);
  } else insertion = parentId ? remaining.findIndex(layer => layer.id === parentId) + 1 : remaining.length;
  return [...remaining.slice(0, insertion), ...additions, ...trees, ...remaining.slice(insertion)];
}

function wrap(doc: DesignDocument, ids: string[], kind: 'group' | 'frame', auto = false): HierarchyResult {
  const error = wrapError(doc, ids);
  if (error) return fail(doc, ids, error);
  const roots = rootsFor(doc, ids), rootIds = new Set(roots.map(layer => layer.id));
  const bounds = roots.map(localBounds), x = Math.min(...bounds.map(b => b.x)), y = Math.min(...bounds.map(b => b.y));
  const width = Math.max(4, Math.max(...bounds.map(b => b.x + b.width)) - x), height = Math.max(4, Math.max(...bounds.map(b => b.y + b.height)) - y);
  const parentId = roots[0].parentId;
  const siblings = doc.layers.filter(layer => layer.parentId === parentId);
  const front = Math.max(...roots.map(layer => siblings.findIndex(sibling => sibling.id === layer.id)));
  const index = siblings.slice(0, front).filter(layer => !rootIds.has(layer.id)).length;
  const name = auto ? 'Auto layout' : kind === 'group' ? 'Group' : 'Frame';
  const created: DesignLayer = { ...createLayer(kind, 1, parentId), id: createId('layer'), name: `${name} ${doc.layers.filter(layer => layer.type === kind).length + 1}`,
    pageId: pageOf(doc, roots[0]), x, y, width, height, fill: 'transparent', clip: false,
    ...(getAutoLayout(byId(doc, parentId)) && roots.every(layer => layer.layoutPosition === 'absolute') ? { layoutPosition: 'absolute' as const } : {}) };
  let ordered = roots;
  if (auto) {
    const direction = roots.length === 1 || width >= height ? 'horizontal' : 'vertical';
    ordered = [...roots].sort((a, b) => direction === 'horizontal' ? a.x - b.x || a.y - b.y : a.y - b.y || a.x - b.x);
    created.autoLayout = { ...defaultAutoLayout(direction), width: 'hug', height: 'hug', align: 'center' };
  }
  const treeDoc = { ...doc, layers: insertTrees(doc, ordered.map(layer => layer.id), parentId, index, [created]) };
  return success(preserveTextScale(doc, { ...treeDoc, layers: treeDoc.layers.map(layer => rootIds.has(layer.id)
    ? { ...layer, parentId: created.id, x: layer.x - x, y: layer.y - y, layoutSizing: undefined, layoutPosition: undefined }
    : layer) }, auto ? created.id : undefined), [created.id]);
}
export const groupSelection = (doc: DesignDocument, ids: string[]) => wrap(doc, ids, 'group');
export const frameSelection = (doc: DesignDocument, ids: string[]) => wrap(doc, ids, 'frame');

export function addAutoLayoutToSelection(doc: DesignDocument, ids: string[]): HierarchyResult {
  const error = wrapError(doc, ids);
  if (error) return fail(doc, ids, error);
  const roots = rootsFor(doc, ids);
  if (roots.length === 1 && container(roots[0])) {
    const layer = roots[0];
    if (getAutoLayout(layer)) return success(doc, [layer.id]);
    return success(preserveTextScale(doc, { ...doc, layers: doc.layers.map(item => item.id === layer.id ? { ...item, autoLayout: defaultAutoLayout() } : item) }, layer.id), [layer.id]);
  }
  return wrap(doc, ids, 'frame', true);
}

export function moveSelection(doc: DesignDocument, ids: string[], parentId: string | null, index?: number): HierarchyResult {
  const roots = rootsFor(doc, ids);
  if (!roots.length) return fail(doc, ids, 'Select one or more layers first.');
  if (roots.some(layer => !ancestry(doc, layer))) return fail(doc, ids, 'Repair the layer hierarchy before moving these layers.');
  if (roots.some(layer => layerState(doc, layer).locked)) return fail(doc, ids, 'Unlock the selected layers before moving them.');
  const parent = byId(doc, parentId);
  if (parentId && (!parent || !container(parent))) return fail(doc, ids, 'Choose a frame or group as the destination.');
  if (parent && (!ancestry(doc, parent) || layerState(doc, parent).locked)) return fail(doc, ids, 'Unlock the destination container before moving layers into it.');
  const subtree = new Set(selectedTree(doc, roots.map(layer => layer.id)).map(layer => layer.id));
  if (parentId && subtree.has(parentId)) return fail(doc, ids, 'A layer cannot contain itself or its parent.');
  const page = parent ? pageOf(doc, parent) : pageOf(doc, roots[0]);
  if (roots.some(layer => pageOf(doc, layer) !== page)) return fail(doc, ids, 'Move layers within the same page.');
  const parentInverse = parent ? inverse(worldMatrix(doc, parent)) : identity;
  if (!parentInverse) return fail(doc, ids, 'This container has a zero scale. Restore its scale before moving layers.');
  const patches = new Map<string, Partial<DesignLayer>>();
  for (const root of roots) {
    if (root.parentId === parentId) continue;
    const geometry = geometryFromMatrix(root, compose(parentInverse, worldMatrix(doc, root)));
    if (!geometry) return fail(doc, ids, 'These transformed containers would distort the layer. Use containers with matching rotation and scale.');
    patches.set(root.id, { ...geometry, parentId, pageId: page, layoutSizing: undefined,
      ...(root.parentId !== parentId ? { layoutPosition: undefined } : {}) });
  }
  const rootIds = roots.map(layer => layer.id), picked = new Set(rootIds);
  const destinationCount = doc.layers.filter(layer => layer.parentId === parentId && !picked.has(layer.id)).length;
  const layers = insertTrees(doc, rootIds, parentId, index ?? destinationCount).map(layer => patches.has(layer.id) ? { ...layer, ...patches.get(layer.id) } : layer);
  if (layers.every((layer, i) => layer === doc.layers[i])) return success(doc, rootIds);
  return success(preserveTextScale(doc, { ...doc, layers }), rootIds);
}

/** Before/after follow the sidebar's front-to-back visual order. */
export function dropSelection(doc: DesignDocument, ids: string[], targetId: string, position: LayerDropPosition): HierarchyResult {
  const target = byId(doc, targetId);
  if (!target) return fail(doc, ids, 'The destination layer no longer exists.');
  if (position === 'inside') return moveSelection(doc, ids, target.id);
  const moving = new Set(rootsFor(doc, ids).map(layer => layer.id));
  if (moving.has(target.id)) return success(doc, [...moving]);
  const siblings = doc.layers.filter(layer => layer.parentId === target.parentId && !moving.has(layer.id));
  const index = siblings.findIndex(layer => layer.id === target.id);
  return moveSelection(doc, ids, target.parentId, index + (position === 'before' ? 1 : 0));
}

export function ungroupSelection(doc: DesignDocument, ids: string[]): HierarchyResult {
  if (!canUngroupSelection(doc, ids)) return fail(doc, ids, 'Select unlocked groups to ungroup.');
  const roots = rootsFor(doc, ids), groups = new Set(roots.map(layer => layer.id));
  const patches = new Map<string, Partial<DesignLayer>>();
  const selectedIds: string[] = [];
  for (const group of roots) {
    const parent = byId(doc, group.parentId), parentInverse = parent ? inverse(worldMatrix(doc, parent)) : identity;
    if (!parentInverse) return fail(doc, ids, 'This container has a zero scale. Restore its scale before ungrouping.');
    for (const child of doc.layers.filter(layer => layer.parentId === group.id)) {
      const geometry = geometryFromMatrix(child, compose(parentInverse, worldMatrix(doc, child)));
      if (!geometry) return fail(doc, ids, 'This transformed group would distort its children. Restore matching rotation and scale before ungrouping.');
      patches.set(child.id, { ...geometry, parentId: group.parentId, pageId: pageOf(doc, group), layoutSizing: undefined,
        layoutPosition: group.layoutPosition === 'absolute' && getAutoLayout(parent) ? 'absolute' : undefined,
        visible: group.visible && child.visible, opacity: group.opacity * child.opacity,
        prototypeTargetId: child.prototypeTargetId ?? group.prototypeTargetId });
      selectedIds.push(child.id);
    }
  }
  // Replace each group's stacking slot with its complete child trees. This is
  // also correct for imported documents that stored descendants non-contiguously.
  const childTrees = new Map(roots.map(group => [group.id, selectedTree(doc, [group.id]).filter(layer => layer.id !== group.id)]));
  const nested = new Set([...childTrees.values()].flat().map(layer => layer.id));
  const layers = doc.layers.flatMap(layer => groups.has(layer.id) ? childTrees.get(layer.id)! : nested.has(layer.id) ? [] : [layer])
    .map(layer => ({ ...layer, ...patches.get(layer.id), ...(groups.has(layer.prototypeTargetId ?? '') ? { prototypeTargetId: undefined } : {}) }));
  return success(preserveTextScale(doc, { ...doc, layers }), selectedIds);
}
