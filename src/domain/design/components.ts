import { cloneLayers, createId, selectedTree, type DesignComponent, type DesignDocument, type DesignLayer } from './document';
import { layerState } from './geometry';
import { layoutManagedAxes } from './layout';

type Instance = Extract<DesignComponent, { kind: 'instance' }>;
const properties = ['name', 'x', 'y', 'width', 'height', 'rotation', 'scaleX', 'scaleY', 'opacity', 'visible', 'locked',
  'fill', 'stroke', 'strokeWidth', 'cornerRadius', 'text', 'fontSize', 'fontWeight', 'fontFamily', 'lineHeight', 'letterSpacing', 'textSizing', 'textAlign', 'textRuns', 'textRunGap', 'image',
  'label', 'labelFontSize', 'labelFontWeight', 'labelFill', 'renderAtFitScale', 'motionEnabled', 'prototypeTargetId',
  'clip', 'autoLayout', 'layoutSizing', 'sizeLimits', 'layoutPosition', 'constraints', 'constraintReference'] as const satisfies readonly (keyof DesignLayer)[];
type Property = typeof properties[number];
const propertySet = new Set<string>(properties);
const numeric = new Set<Property>(['x', 'y', 'width', 'height', 'rotation', 'scaleX', 'scaleY', 'opacity', 'strokeWidth', 'cornerRadius', 'fontSize', 'lineHeight', 'letterSpacing', 'textRunGap', 'labelFontSize']);
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const copy = <T>(value: T): T => value === undefined ? value : JSON.parse(JSON.stringify(value)) as T;

function instance(layer: DesignLayer | undefined): Instance | undefined {
  const component = layer?.component;
  return component?.kind === 'instance' && typeof component.sourceId === 'string'
    && record(component.layerIds) && Object.values(component.layerIds).every(id => typeof id === 'string')
    && record(component.overrides) && Object.values(component.overrides).every(keys => Array.isArray(keys) && keys.every(key => typeof key === 'string'))
    ? component : undefined;
}

function finiteGeometry(layer: DesignLayer) {
  return ['x', 'y', 'width', 'height', 'rotation', 'scaleX', 'scaleY', 'opacity', 'strokeWidth', 'cornerRadius']
    .every(key => Number.isFinite(layer[key as keyof DesignLayer])) && layer.width >= 0 && layer.height >= 0
    && finiteValues(layer);
}

function finiteValues(value: unknown, parents = new Set<object>()): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (!value || typeof value !== 'object') return true;
  if (parents.has(value) || parents.size > 32) return false;
  const next = new Set(parents).add(value);
  return Object.values(value).every(item => finiteValues(item, next));
}

function ancestors(doc: DesignDocument, id: string) {
  const byId = new Map(doc.layers.map(layer => [layer.id, layer]));
  const chain: DesignLayer[] = [], seen = new Set<string>();
  let current = byId.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id); chain.push(current); current = byId.get(current.parentId ?? '');
  }
  return chain;
}

/** Outer instances own their complete tree. Nested instance metadata remains
 * independently usable after detaching the outer instance. */
function outerInstance(doc: DesignDocument, id: string) {
  return ancestors(doc, id).filter(layer => instance(layer)).at(-1);
}

function treeIsSafe(tree: DesignLayer[], rootId: string) {
  const byId = new Map(tree.map(layer => [layer.id, layer]));
  if (byId.size !== tree.length || !tree.every(finiteGeometry)) return false;
  for (const layer of tree) {
    const seen = new Set<string>();
    let current: DesignLayer | undefined = layer;
    while (current) {
      if (seen.has(current.id)) return false;
      seen.add(current.id);
      if (current.id === rootId) {
        if (current.parentId && byId.has(current.parentId)) return false;
        break;
      }
      current = byId.get(current.parentId ?? '');
    }
  }
  return true;
}

function removeComponent(layer: DesignLayer): DesignLayer {
  const { component: _component, ...rest } = layer;
  return rest;
}

function replaceLayer(doc: DesignDocument, next: DesignLayer): DesignDocument {
  return { ...doc, layers: doc.layers.map(layer => layer.id === next.id ? next : layer) };
}

/** Keep source IDs and geometry: making a component is only a metadata edit. */
export function makeComponent(doc: DesignDocument, id: string): DesignDocument {
  const layer = doc.layers.find(item => item.id === id);
  if (!layer || layer.component || outerInstance(doc, id) || layerState(doc, layer).locked
    || !treeIsSafe(selectedTree(doc, [id]), id)) return doc;
  return replaceLayer(doc, { ...layer, component: { kind: 'main' } });
}

/** Copy/paste and duplication must remap metadata as well as visual parent IDs. */
export function cloneComponentLayers(layers: DesignLayer[], destination?: string): DesignLayer[] {
  const copies = cloneLayers(layers, destination);
  const ids = new Map(layers.map((layer, index) => [layer.id, copies[index].id]));
  return copies.map((layer, index) => {
    const source = instance(layers[index]);
    if (!source) return layer;
    return { ...layer, component: {
      ...source,
      sourceId: ids.get(source.sourceId) ?? source.sourceId,
      layerIds: Object.fromEntries(Object.entries(source.layerIds).map(([sourceId, id]) => [ids.get(sourceId) ?? sourceId, ids.get(id) ?? id])),
      overrides: Object.fromEntries(Object.entries(source.overrides).map(([id, keys]) => [ids.get(id) ?? id, [...keys]])),
    } };
  });
}

export type InstancePlacement = { parentId?: string | null; pageId?: string; x?: number; y?: number };

function wouldCycle(doc: DesignDocument, sourceId: string, parentId: string | null) {
  const containing = new Set(parentId ? ancestors(doc, parentId).filter(layer => layer.component?.kind === 'main').map(layer => layer.id) : []);
  const pending = [sourceId], seen = new Set<string>();
  while (pending.length) {
    const id = pending.pop()!;
    if (containing.has(id)) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const layer of selectedTree(doc, [id])) {
      const linked = instance(layer);
      if (linked) pending.push(linked.sourceId);
    }
  }
  return false;
}

export function insertComponentInstance(doc: DesignDocument, mainId: string, placement: InstancePlacement = {}): { doc: DesignDocument; instanceId?: string } {
  const main = doc.layers.find(layer => layer.id === mainId);
  if (!main || main.component?.kind !== 'main') return { doc };
  const tree = selectedTree(doc, [mainId]);
  const parentId = placement.parentId === undefined ? main.parentId : placement.parentId;
  const parent = doc.layers.find(layer => layer.id === parentId);
  if (!treeIsSafe(tree, mainId) || (parentId && (!parent || layerState(doc, parent).locked || outerInstance(doc, parentId)))
    || wouldCycle(doc, mainId, parentId) || [placement.x, placement.y].some(value => value !== undefined && !Number.isFinite(value))) return { doc };
  const id = createId('layer');
  const root: DesignLayer = { ...copy(main), id, parentId, pageId: placement.pageId ?? main.pageId,
    x: placement.x ?? main.x + (main.parentId ? 24 : main.width + 40), y: placement.y ?? main.y,
    locked: false, component: { kind: 'instance', sourceId: mainId, layerIds: { [mainId]: id }, overrides: {} } };
  const next = syncComponents({ ...doc, layers: [...doc.layers, root] });
  return { doc: next, instanceId: id };
}

/** Mark direct user edits before layout/synchronization. Derived reflow and main
 * updates never become overrides. Structure edits detach the affected boundary
 * to preserve the user's added/deleted artwork rather than silently undo it. */
export function markComponentOverrides(previous: DesignDocument, next: DesignDocument): DesignDocument {
  if (previous === next) return next;
  let result = next;
  const previousById = new Map(previous.layers.map(layer => [layer.id, layer]));
  const candidates = previous.layers.filter(layer => instance(layer)).sort((a, b) => ancestors(previous, a.id).length - ancestors(previous, b.id).length);
  for (const beforeRoot of candidates) {
    const before = instance(beforeRoot)!, root = result.layers.find(layer => layer.id === beforeRoot.id), current = instance(root);
    if (!root || !current || !same(before, current)) continue; // explicit reset/detach/insert command
    const beforeTree = selectedTree(previous, [root.id]), tree = selectedTree(result, [root.id]);
    const structureChanged = beforeTree.length !== tree.length || beforeTree.some((layer, index) => {
      const after = tree[index];
      return !after || layer.id !== after.id || layer.type !== after.type || (layer.id !== root.id && layer.parentId !== after.parentId);
    });
    if (structureChanged) { result = replaceLayer(result, removeComponent(root)); continue; }
    if (outerInstance(result, root.id)?.id !== root.id) continue;
    const overrides = new Map(Object.entries(current.overrides).map(([id, keys]) => [id, new Set(keys.filter(key => propertySet.has(key)))]));
    let edited = false;
    for (const layer of tree) {
      const old = previousById.get(layer.id);
      if (!old) continue;
      const managed = layoutManagedAxes(result, layer);
      for (const key of properties) {
        if (layer.id === root.id && (key === 'x' || key === 'y' || key === 'constraintReference')) continue;
        if (((key === 'x' || key === 'y') && managed.position) || (key === 'width' && managed.width) || (key === 'height' && managed.height)) continue;
        if (numeric.has(key) && layer[key] !== undefined && !Number.isFinite(layer[key])) continue;
        if (same(old[key], layer[key])) continue;
        const keys = overrides.get(layer.id) ?? new Set<string>();
        keys.add(key); overrides.set(layer.id, keys); edited = true;
      }
    }
    if (edited) result = replaceLayer(result, { ...root, component: { ...current,
      overrides: Object.fromEntries([...overrides].filter(([, keys]) => keys.size).map(([id, keys]) => [id, [...keys]])) } });
  }
  return result;
}

function nestedMetadata(source: DesignLayer, tree: DesignLayer[], ids: Map<string, string>, overrides: Map<string, string[]>): DesignComponent | undefined {
  if (!source.component) return undefined;
  const linked = instance(source);
  const mapping = source.component.kind === 'main'
    ? new Map(selectedTree({ layers: tree } as DesignDocument, [source.id]).map(layer => [layer.id, ids.get(layer.id)!]))
    : linked ? new Map(Object.entries(linked.layerIds).flatMap(([sourceId, localId]) => ids.has(localId) ? [[sourceId, ids.get(localId)!]] : [])) : undefined;
  if (!mapping) return undefined;
  const inherited = new Map<string, Set<string>>();
  if (linked) for (const [localId, keys] of Object.entries(linked.overrides)) {
    const cloneId = ids.get(localId);
    if (cloneId) inherited.set(cloneId, new Set(keys.filter(key => propertySet.has(key))));
  }
  for (const localId of mapping.values()) {
    const keys = new Set([...(inherited.get(localId) ?? []), ...(overrides.get(localId) ?? [])]);
    if (keys.size) inherited.set(localId, keys);
  }
  return { kind: 'instance', sourceId: linked?.sourceId ?? source.id, layerIds: Object.fromEntries(mapping),
    overrides: Object.fromEntries([...inherited].map(([id, keys]) => [id, [...keys]])) };
}

function syncInstance(doc: DesignDocument, root: DesignLayer, source: DesignLayer, tree: DesignLayer[]): DesignDocument {
  const meta = instance(root)!;
  const oldTree = selectedTree(doc, [root.id]), owned = new Set(oldTree.map(layer => layer.id));
  const byId = new Map(doc.layers.map(layer => [layer.id, layer]));
  const ids = new Map(Object.entries(meta.layerIds)), used = new Set<string>();
  ids.set(source.id, root.id); used.add(root.id);
  for (const layer of tree) {
    if (layer.id === source.id) continue;
    let id = ids.get(layer.id);
    if (!id || used.has(id) || (byId.has(id) && !owned.has(id))) {
      do { id = createId('layer'); } while (byId.has(id) || used.has(id));
      ids.set(layer.id, id);
    }
    used.add(id);
  }
  const overrides = new Map(Object.entries(meta.overrides).filter(([id]) => used.has(id))
    .map(([id, keys]) => [id, keys.filter(key => propertySet.has(key))]));
  const ordered = [source, ...tree.filter(layer => layer.id !== source.id)];
  const copies = ordered.map(layer => {
    const id = ids.get(layer.id)!, existing = byId.get(id), isRoot = id === root.id;
    const next: DesignLayer = { ...copy(layer), id, parentId: isRoot ? root.parentId : ids.get(layer.parentId ?? '') ?? root.id };
    delete next.component;
    for (const key of overrides.get(id) ?? []) {
      if (existing && propertySet.has(key)) (next as unknown as Record<string, unknown>)[key] = copy(existing[key as Property]);
    }
    if (isRoot) {
      next.x = root.x; next.y = root.y; next.pageId = root.pageId;
      if (next.constraints && root.constraintReference && same(next.constraints, root.constraints)) next.constraintReference = copy(root.constraintReference);
      else delete next.constraintReference;
      next.component = { kind: 'instance', sourceId: source.id, layerIds: Object.fromEntries(ids), overrides: Object.fromEntries(overrides) };
    } else {
      delete next.pageId;
      next.component = nestedMetadata(layer, tree, ids, overrides);
      if (!next.component) delete next.component;
    }
    if (!overrides.get(id)?.includes('prototypeTargetId') && next.prototypeTargetId) next.prototypeTargetId = ids.get(next.prototypeTargetId) ?? next.prototypeTargetId;
    return existing && same(existing, next) ? existing : next;
  });
  const layers: DesignLayer[] = [];
  for (const layer of doc.layers) {
    if (layer.id === root.id) layers.push(...copies);
    else if (!owned.has(layer.id)) layers.push(layer);
  }
  return layers.length === doc.layers.length && layers.every((layer, index) => layer === doc.layers[index]) ? doc : { ...doc, layers };
}

/** Reconcile by stable source IDs. Missing mains detach without removing any
 * artwork. Deleted source children disappear only from Design; this helper
 * never owns or deletes a project's Motion compositions/keyframes. */
export function syncComponents(doc: DesignDocument): DesignDocument {
  let result = doc;
  const done = new Set<string>();
  const visit = (id: string, visiting = new Set<string>()) => {
    const root = result.layers.find(layer => layer.id === id), meta = instance(root);
    if (!root || !meta || done.has(id) || outerInstance(result, id)?.id !== id) return;
    const main = result.layers.find(layer => layer.id === meta.sourceId);
    if (!main || main.component?.kind !== 'main' || visiting.has(id) || visiting.size > 128) {
      result = replaceLayer(result, removeComponent(root)); done.add(id); return;
    }
    const mapped = new Set(Object.values(meta.layerIds));
    if (selectedTree(result, [id]).some(layer => !mapped.has(layer.id))) {
      // An imported or externally duplicated instance with an incomplete map
      // must keep its saved artwork rather than drop unmatched child layers.
      result = replaceLayer(result, removeComponent(root)); done.add(id); return;
    }
    let tree = selectedTree(result, [main.id]);
    if (tree.some(layer => layer.id === id) || !treeIsSafe(tree, main.id)) {
      result = replaceLayer(result, removeComponent(root)); done.add(id); return;
    }
    const nextVisiting = new Set(visiting).add(id);
    for (const layer of tree) if (instance(layer)) visit(layer.id, nextVisiting);
    const current = result.layers.find(layer => layer.id === id);
    if (!instance(current)) return;
    tree = selectedTree(result, [main.id]);
    result = syncInstance(result, current!, result.layers.find(layer => layer.id === main.id)!, tree);
    done.add(id);
  };
  // Invalid optional metadata must not block editing a saved artwork.
  for (const layer of result.layers) if (layer.component && layer.component.kind !== 'main' && !instance(layer)) result = replaceLayer(result, removeComponent(layer));
  while (true) {
    const pending = result.layers.find(layer => instance(layer) && !done.has(layer.id) && outerInstance(result, layer.id)?.id === layer.id);
    if (!pending) break;
    visit(pending.id);
  }
  return result;
}

/** Reset the selected outer boundary; its canvas placement remains local. */
export function resetComponentOverrides(doc: DesignDocument, instanceId: string): DesignDocument {
  const root = outerInstance(doc, instanceId), meta = instance(root);
  if (!root || !meta || layerState(doc, root).locked) return doc;
  return syncComponents(replaceLayer(doc, { ...root, component: { ...meta, overrides: {} } }));
}

/** Nested instances keep their own, already remapped link and overrides. */
export function detachComponentInstance(doc: DesignDocument, instanceId: string): DesignDocument {
  const root = outerInstance(doc, instanceId);
  if (!root || layerState(doc, root).locked) return doc;
  return replaceLayer(doc, removeComponent(root));
}

export type ComponentContext = { kind: 'main'; root: DesignLayer; instances: number }
  | { kind: 'instance'; root: DesignLayer; main?: DesignLayer; overriddenLayers: number }
  | { kind: 'ordinary'; root: DesignLayer };

export function componentContext(doc: DesignDocument, selectedId: string): ComponentContext | undefined {
  const layer = doc.layers.find(item => item.id === selectedId);
  if (!layer) return undefined;
  const root = outerInstance(doc, selectedId), meta = instance(root);
  if (root && meta) return { kind: 'instance', root, main: doc.layers.find(item => item.id === meta.sourceId && item.component?.kind === 'main'),
    overriddenLayers: Object.values(meta.overrides).filter(keys => keys.length > 0).length };
  if (layer.component?.kind === 'main') return { kind: 'main', root: layer,
    instances: doc.layers.filter(item => instance(item)?.sourceId === layer.id).length };
  return { kind: 'ordinary', root: layer };
}
