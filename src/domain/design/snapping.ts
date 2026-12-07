import type { DesignDocument, DesignLayer } from './document';
import { layerState, parentDelta, transformPoint, worldBounds, worldMatrix, type Point } from './geometry';
import { pageLayers } from './pages';

export type SnapBounds = { x: number; y: number; width: number; height: number };
export type SnapTarget = { id: string; bounds: SnapBounds };
export type SnapGuide = { axis: 'x' | 'y'; position: number; from: number; to: number };
export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
const EPSILON = 1e-6;
const thresholdFor = (zoom: number) => 6 / Math.max(0.02, Number.isFinite(zoom) ? zoom : 1);

/** Moving descendants travel with their selected root. Neither they nor their
 * ancestors are stationary alignment targets for that gesture. */
export function snapTargets(doc: DesignDocument, pageId: string, movingIds: string[]): SnapTarget[] {
  const byId = new Map(doc.layers.map(layer => [layer.id, layer]));
  const excluded = new Set(movingIds);
  for (const layer of doc.layers) {
    let parent = byId.get(layer.parentId ?? '');
    const seen = new Set<string>();
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      if (movingIds.includes(parent.id)) { excluded.add(layer.id); break; }
      parent = byId.get(parent.parentId ?? '');
    }
  }
  for (const id of movingIds) {
    let parent = byId.get(byId.get(id)?.parentId ?? '');
    const seen = new Set<string>();
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id); excluded.add(parent.id);
      parent = byId.get(parent.parentId ?? '');
    }
  }
  return pageLayers(doc, pageId)
    .filter(layer => !excluded.has(layer.id) && layerState(doc, layer).visible)
    .map(layer => ({ id: layer.id, bounds: worldBounds(doc, layer) }));
}

export function unionBounds(bounds: SnapBounds[]): SnapBounds | null {
  if (!bounds.length) return null;
  const x = Math.min(...bounds.map(b => b.x)), y = Math.min(...bounds.map(b => b.y));
  return { x, y, width: Math.max(...bounds.map(b => b.x + b.width)) - x,
    height: Math.max(...bounds.map(b => b.y + b.height)) - y };
}

const anchors = (bounds: SnapBounds, axis: 'x' | 'y') => {
  const start = bounds[axis], size = axis === 'x' ? bounds.width : bounds.height;
  return [start, start + size / 2, start + size];
};
type Match = { correction: number; position: number; target: SnapTarget };

function nearest(values: number[], targets: SnapTarget[], axis: 'x' | 'y', threshold: number): Match | undefined {
  let best: Match | undefined;
  for (const target of targets) for (const position of anchors(target.bounds, axis)) for (const value of values) {
    const correction = position - value;
    if (Math.abs(correction) > threshold + EPSILON) continue;
    if (!best || Math.abs(correction) < Math.abs(best.correction) - EPSILON)
      best = { correction, position, target };
  }
  return best;
}

function guide(match: Match, axis: 'x' | 'y', moving: SnapBounds): SnapGuide {
  const perpendicular = axis === 'x' ? 'y' : 'x', size = axis === 'x' ? 'height' : 'width';
  return { axis, position: match.position,
    from: Math.min(moving[perpendicular], match.target.bounds[perpendicular]),
    to: Math.max(moving[perpendicular] + moving[size], match.target.bounds[perpendicular] + match.target.bounds[size]) };
}

/** One world-space correction for the whole selection preserves relative gaps,
 * including selections whose members have different rotated/scaled parents. */
export function snapMove(bounds: SnapBounds[], delta: Point, targets: SnapTarget[], zoom: number, enabled = true) {
  const source = unionBounds(bounds);
  if (!source || !enabled) return { delta, guides: [] as SnapGuide[] };
  const proposed = { ...source, x: source.x + delta.x, y: source.y + delta.y };
  const threshold = thresholdFor(zoom);
  const x = nearest(anchors(proposed, 'x'), targets, 'x', threshold);
  const y = nearest(anchors(proposed, 'y'), targets, 'y', threshold);
  const corrected = { x: delta.x + (x?.correction ?? 0), y: delta.y + (y?.correction ?? 0) };
  const final = { ...source, x: source.x + corrected.x, y: source.y + corrected.y };
  return { delta: corrected, guides: [x && guide(x, 'x', final), y && guide(y, 'y', final)].filter((item): item is SnapGuide => !!item) };
}

/** Resize about the opposite handle in the layer's own axes. The pointer delta
 * is converted through the parent, then the layer rotation/scale exactly once. */
export function resizeLayer(doc: DesignDocument, layer: DesignLayer, handle: ResizeHandle, delta: Point): DesignLayer {
  const { x: dx, y: dy } = parentDelta(doc, layer, delta);
  const angle = layer.rotation * Math.PI / 180;
  const lx = (dx * Math.cos(angle) + dy * Math.sin(angle)) / (layer.scaleX || 1);
  const ly = (-dx * Math.sin(angle) + dy * Math.cos(angle)) / (layer.scaleY || 1);
  const width = Math.max(4, layer.width + (handle.includes('e') ? lx : handle.includes('w') ? -lx : 0));
  const height = Math.max(4, layer.height + (handle.includes('s') ? ly : handle.includes('n') ? -ly : 0));
  const cx = (width - layer.width) / 2 * (handle.includes('w') ? -1 : 1) * layer.scaleX;
  const cy = (height - layer.height) / 2 * (handle.includes('n') ? -1 : 1) * layer.scaleY;
  return { ...layer, width, height,
    x: layer.x + layer.width / 2 + cx * Math.cos(angle) - cy * Math.sin(angle) - width / 2,
    y: layer.y + layer.height / 2 + cx * Math.sin(angle) + cy * Math.cos(angle) - height / 2 };
}

function handlePoint(doc: DesignDocument, layer: DesignLayer, handle: ResizeHandle): Point {
  return transformPoint(worldMatrix(doc, layer), {
    x: handle.includes('w') ? 0 : handle.includes('e') ? layer.width : layer.width / 2,
    y: handle.includes('n') ? 0 : handle.includes('s') ? layer.height : layer.height / 2,
  });
}

export function snapResize(doc: DesignDocument, layer: DesignLayer, handle: ResizeHandle, delta: Point, targets: SnapTarget[], zoom: number, enabled = true) {
  let resized = resizeLayer(doc, layer, handle, delta);
  if (!enabled) return { layer: resized, guides: [] as SnapGuide[] };
  const proposedDoc = { ...doc, layers: doc.layers.map(item => item.id === layer.id ? resized : item) };
  const point = handlePoint(proposedDoc, resized, handle), threshold = thresholdFor(zoom);
  let x = nearest([point.x], targets, 'x', threshold), y = nearest([point.y], targets, 'y', threshold);
  let correction = { x: x?.correction ?? 0, y: y?.correction ?? 0 };
  if (handle.length === 1) {
    // Side handles have only one degree of freedom. Follow their world-space
    // resize axis rather than moving the opposite edge or changing both sizes.
    const matrix = worldMatrix(doc, layer), horizontal = handle === 'e' || handle === 'w';
    const direction = horizontal ? { x: matrix[0], y: matrix[1] } : { x: matrix[2], y: matrix[3] };
    const length = Math.hypot(direction.x, direction.y);
    const xTravel = x && Math.abs(direction.x) > EPSILON ? x.correction / direction.x : Infinity;
    const yTravel = y && Math.abs(direction.y) > EPSILON ? y.correction / direction.y : Infinity;
    const useX = Math.abs(xTravel) <= Math.abs(yTravel);
    const travel = useX ? xTravel : yTravel;
    if (!Number.isFinite(travel) || Math.abs(travel) * length > threshold + EPSILON) {
      x = undefined; y = undefined; correction = { x: 0, y: 0 };
    } else {
      if (useX) y = undefined; else x = undefined;
      correction = { x: direction.x * travel, y: direction.y * travel };
    }
  }
  resized = resizeLayer(doc, layer, handle, { x: delta.x + correction.x, y: delta.y + correction.y });
  const finalDoc = { ...doc, layers: doc.layers.map(item => item.id === layer.id ? resized : item) };
  const finalPoint = handlePoint(finalDoc, resized, handle), bounds = worldBounds(finalDoc, resized);
  // Minimum dimensions can prevent a suggested snap. Only draw achieved guides.
  const guides = [x && Math.abs(finalPoint.x - x.position) < EPSILON ? guide(x, 'x', bounds) : undefined,
    y && Math.abs(finalPoint.y - y.position) < EPSILON ? guide(y, 'y', bounds) : undefined]
    .filter((item): item is SnapGuide => !!item);
  return { layer: resized, guides };
}
