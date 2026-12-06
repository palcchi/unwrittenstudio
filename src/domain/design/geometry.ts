import {
  aroundPivot,
  compose,
  identity,
  inverse,
  type Affine,
} from "../animation/affine";
import type { DesignDocument, DesignLayer } from "./document";

export type Point = { x: number; y: number };
export function transformPoint(m: Affine, p: Point): Point {
  return {
    x: m[0] * p.x + m[2] * p.y + m[4],
    y: m[1] * p.x + m[3] * p.y + m[5],
  };
}
export function worldMatrix(
  doc: DesignDocument,
  layer: DesignLayer,
  visited = new Set<string>(),
): Affine {
  if (visited.has(layer.id)) return identity;
  visited.add(layer.id);
  const local = aroundPivot(
    layer.x,
    layer.y,
    layer.rotation,
    layer.scaleX,
    layer.scaleY,
    layer.width / 2,
    layer.height / 2,
  );
  const parent = doc.layers.find((l) => l.id === layer.parentId);
  return parent ? compose(worldMatrix(doc, parent, visited), local) : local;
}
export function worldBounds(doc: DesignDocument, layer: DesignLayer) {
  const m = worldMatrix(doc, layer);
  const points = [
    { x: 0, y: 0 },
    { x: layer.width, y: 0 },
    { x: 0, y: layer.height },
    { x: layer.width, y: layer.height },
  ].map((p) => transformPoint(m, p));
  const x = Math.min(...points.map((p) => p.x)),
    y = Math.min(...points.map((p) => p.y));
  return {
    x,
    y,
    width: Math.max(...points.map((p) => p.x)) - x,
    height: Math.max(...points.map((p) => p.y)) - y,
  };
}
export function localPoint(
  doc: DesignDocument,
  layer: DesignLayer,
  point: Point,
): Point {
  const inv = inverse(worldMatrix(doc, layer));
  return inv ? transformPoint(inv, point) : point;
}
export function parentDelta(
  doc: DesignDocument,
  layer: DesignLayer,
  delta: Point,
): Point {
  const parent = doc.layers.find((l) => l.id === layer.parentId);
  const inv = parent && inverse(worldMatrix(doc, parent));
  return inv
    ? {
        x: inv[0] * delta.x + inv[2] * delta.y,
        y: inv[1] * delta.x + inv[3] * delta.y,
      }
    : delta;
}
/** Selected ancestors already carry their children when moved. */
export function selectionRoots(
  doc: DesignDocument,
  ids: string[],
): DesignLayer[] {
  return doc.layers.filter((l) => {
    if (!ids.includes(l.id)) return false;
    let parent = doc.layers.find((p) => p.id === l.parentId);
    const visited = new Set<string>([l.id]);
    while (parent) {
      if (ids.includes(parent.id) || visited.has(parent.id)) return false;
      visited.add(parent.id);
      parent = doc.layers.find((p) => p.id === parent!.parentId);
    }
    return true;
  });
}

/** Visibility and locks cascade through frame/group ancestors on the canvas. */
export function layerState(doc: DesignDocument, layer: DesignLayer) {
  let visible = true,
    locked = false;
  let current: DesignLayer | undefined = layer;
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    visible = visible && current.visible;
    locked = locked || current.locked;
    current = doc.layers.find((l) => l.id === current!.parentId);
  }
  return { visible, locked };
}
