import { createId } from '../design/document';
import { is3DProperty, type AnimatableProperty, type Composition, type Keyframe } from '../motion/composition';

/** A transient editor selection. References use stable document IDs rather
 * than row indexes, so collapsing tracks never changes what is selected. */
export type KeyframeRef = { layerId: string; property: AnimatableProperty; keyframeId: string };
export type SelectedKeyframe = { ref: KeyframeRef; keyframe: Keyframe; sourceLayerId: string; locked: boolean };
export type KeyframeClipboard = {
  compositionId: string;
  span: number;
  entries: { layerId: string; sourceLayerId: string; property: AnimatableProperty; offset: number; keyframe: Keyframe }[];
};

export const keyframeRefKey = (ref: KeyframeRef) => `${ref.layerId}\u0000${ref.property}\u0000${ref.keyframeId}`;
const fpsOf = (comp: Composition) => Math.max(1, Math.round(comp.frameRate) || 30);
const cleanTime = (time: number) => Math.round(time * 1e10) / 1e10;
const sameTime = (a: number, b: number, tolerance = 1e-7) => Math.abs(a - b) <= tolerance;

export function listKeyframes(comp: Composition): SelectedKeyframe[] {
  return comp.layers.flatMap(layer => layer.properties.flatMap(property => property.keyframes.map(keyframe => ({
    ref: { layerId: layer.id, property: property.property, keyframeId: keyframe.id },
    keyframe,
    sourceLayerId: layer.sourceLayerId,
    locked: layer.locked,
  }))));
}

export function selectedKeyframes(comp: Composition, refs: KeyframeRef[], editableOnly = false): SelectedKeyframe[] {
  const byRef = new Map(listKeyframes(comp).map(entry => [keyframeRefKey(entry.ref), entry]));
  const seen = new Set<string>();
  return refs.flatMap(ref => {
    const key = keyframeRefKey(ref), entry = byRef.get(key);
    if (!entry || seen.has(key) || (editableOnly && entry.locked)) return [];
    seen.add(key);
    return [entry];
  });
}

/** Move a whole selection from one immutable gesture snapshot. Every selected
 * key receives the same delta. Collisions with unselected keys are resolved
 * once, after the moving set is removed, rather than by sequential moves. */
export function retimeKeyframes(comp: Composition, refs: KeyframeRef[], deltaSeconds: number, snap = true, anchor?: KeyframeRef): Composition {
  const entries = selectedKeyframes(comp, refs, true);
  if (!entries.length || !Number.isFinite(deltaSeconds)) return comp;
  const min = Math.min(...entries.map(entry => entry.keyframe.time));
  const max = Math.max(...entries.map(entry => entry.keyframe.time));
  const duration = Math.max(0, comp.duration);
  if (max - min > duration + 1e-7) return comp;
  const anchorTime = entries.find(entry => anchor && keyframeRefKey(entry.ref) === keyframeRefKey(anchor))?.keyframe.time ?? entries[0].keyframe.time;
  const fps = fpsOf(comp);
  const requested = snap ? Math.round((anchorTime + deltaSeconds) * fps) / fps - anchorTime : deltaSeconds;
  const delta = Math.max(-min, Math.min(duration - max, requested));
  if (sameTime(delta, 0)) return comp;
  const moved = new Map(entries.map(entry => [keyframeRefKey(entry.ref), { ...entry.keyframe, time: cleanTime(entry.keyframe.time + delta) }]));
  const tolerance = snap ? 0.5 / fps : 1e-7;
  return {
    ...comp,
    layers: comp.layers.map(layer => {
      if (layer.locked || !entries.some(entry => entry.ref.layerId === layer.id)) return layer;
      return { ...layer, properties: layer.properties.map(property => {
        const keys = entries.filter(entry => entry.ref.layerId === layer.id && entry.ref.property === property.property);
        if (!keys.length) return property;
        const movingIds = new Set(keys.map(entry => entry.keyframe.id));
        const next = keys.map(entry => moved.get(keyframeRefKey(entry.ref))!);
        const retained = property.keyframes.filter(keyframe => !movingIds.has(keyframe.id) && !next.some(key => sameTime(key.time, keyframe.time, tolerance)));
        return { ...property, keyframes: [...retained, ...next].sort((a, b) => a.time - b.time) };
      }) };
    }),
  };
}

export function deleteKeyframes(comp: Composition, refs: KeyframeRef[]): Composition {
  const deleting = new Set(selectedKeyframes(comp, refs, true).map(entry => keyframeRefKey(entry.ref)));
  if (!deleting.size) return comp;
  return { ...comp, layers: comp.layers.map(layer => {
    if (layer.locked) return layer;
    const properties = layer.properties.map(property => ({
      ...property,
      keyframes: property.keyframes.filter(keyframe => !deleting.has(keyframeRefKey({ layerId: layer.id, property: property.property, keyframeId: keyframe.id }))),
    })).filter(property => property.keyframes.length);
    return { ...layer, properties };
  }) };
}

export function patchKeyframes(comp: Composition, refs: KeyframeRef[], patch: Partial<Pick<Keyframe, 'value' | 'interpolation' | 'bezier'>>): Composition {
  const editing = new Set(selectedKeyframes(comp, refs, true).map(entry => keyframeRefKey(entry.ref)));
  if (!editing.size) return comp;
  return { ...comp, layers: comp.layers.map(layer => layer.locked ? layer : ({
    ...layer,
    properties: layer.properties.map(property => ({ ...property, keyframes: property.keyframes.map(keyframe =>
      editing.has(keyframeRefKey({ layerId: layer.id, property: property.property, keyframeId: keyframe.id })) ? { ...keyframe, ...patch } : keyframe),
    })),
  })) };
}

export function copyKeyframes(comp: Composition, refs: KeyframeRef[]): KeyframeClipboard | null {
  const entries = selectedKeyframes(comp, refs);
  if (!entries.length) return null;
  const start = Math.min(...entries.map(entry => entry.keyframe.time));
  return {
    compositionId: comp.id,
    span: Math.max(...entries.map(entry => entry.keyframe.time)) - start,
    entries: entries.map(entry => ({
      layerId: entry.ref.layerId, sourceLayerId: entry.sourceLayerId, property: entry.ref.property,
      offset: cleanTime(entry.keyframe.time - start),
      keyframe: { ...entry.keyframe, ...(entry.keyframe.bezier ? { bezier: { ...entry.keyframe.bezier } } : {}) },
    })),
  };
}

/** Paste a single source layer onto the selected destination layer. A selection
 * spanning multiple layers keeps its original destinations where they exist.
 * Missing/locked destinations are skipped instead of creating hidden layers. */
export function pasteKeyframes(comp: Composition, clipboard: KeyframeClipboard | null, time: number,
  targetLayerId?: string | null, targetProperty?: AnimatableProperty, snap = true): { composition: Composition; selected: KeyframeRef[]; reason?: string } {
  if (!clipboard?.entries.length) return { composition: comp, selected: [] };
  if (clipboard.span > comp.duration + 1e-7) return { composition: comp, selected: [], reason: 'The copied keys are longer than this frame.' };
  const sourceLayers = new Set(clipboard.entries.map(entry => entry.layerId));
  const sourceProperties = new Set(clipboard.entries.map(entry => entry.property));
  const remapLayer = sourceLayers.size === 1 && targetLayerId;
  const remapProperty = sourceProperties.size === 1 && targetProperty;
  const fps = fpsOf(comp);
  const requested = Number.isFinite(time) ? time : 0;
  const start = Math.max(0, Math.min(comp.duration - clipboard.span, snap ? Math.round(requested * fps) / fps : requested));
  const entries = clipboard.entries.flatMap(entry => {
    const layer = remapLayer ? comp.layers.find(layer => layer.id === targetLayerId)
      : comp.layers.find(layer => layer.id === entry.layerId) ?? comp.layers.find(layer => layer.sourceLayerId === entry.sourceLayerId);
    if (!layer || layer.locked) return [];
    const property = remapProperty || entry.property;
    const keyframe: Keyframe = { ...entry.keyframe, id: createId('kf'), time: cleanTime(start + entry.offset), ...(entry.keyframe.bezier ? { bezier: { ...entry.keyframe.bezier } } : {}) };
    return [{ ref: { layerId: layer.id, property, keyframeId: keyframe.id }, keyframe }];
  });
  if (!entries.length) return { composition: comp, selected: [], reason: 'Select an unlocked destination layer.' };
  const tolerance = snap ? 0.5 / fps : 1e-7;
  const composition = { ...comp, classic3D: comp.classic3D || entries.some(entry => is3DProperty(entry.ref.property)), layers: comp.layers.map(layer => {
    const adding = entries.filter(entry => entry.ref.layerId === layer.id);
    if (!adding.length) return layer;
    const properties = [...new Set([...layer.properties.map(property => property.property), ...adding.map(entry => entry.ref.property)])];
    return { ...layer, is3D: layer.is3D || adding.some(entry => is3DProperty(entry.ref.property)), properties: properties.map(property => {
      const existing = layer.properties.find(track => track.property === property);
      const keys = adding.filter(entry => entry.ref.property === property).map(entry => entry.keyframe);
      if (!keys.length) return existing!;
      return { property, keyframes: [...(existing?.keyframes.filter(keyframe => !keys.some(key => sameTime(key.time, keyframe.time, tolerance))) ?? []), ...keys].sort((a, b) => a.time - b.time) };
    }) };
  }) };
  return { composition, selected: entries.map(entry => entry.ref) };
}
