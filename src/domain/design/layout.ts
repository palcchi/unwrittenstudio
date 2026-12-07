import type { AutoLayout, DesignDocument, DesignLayer, LayoutSizing } from './document';
import { measureTextLayer, textAutoSizes, textScaleForLayer } from './text';

export type LayoutAxis = 'width' | 'height';
export const MIN_LAYOUT_SIZE = 4;
const MAX_LAYOUT_SIZE = 10_000_000;
const MAX_LAYOUT_SPACE = 1_000_000;
const DEPTH_LIMIT = 256;
const finite = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
const size = (value: number) => Math.min(MAX_LAYOUT_SIZE, Math.max(MIN_LAYOUT_SIZE, finite(value, MIN_LAYOUT_SIZE)));
const space = (value: number) => Math.min(MAX_LAYOUT_SPACE, Math.max(0, finite(value, 0)));
const sameLayout = (left?: AutoLayout, right?: AutoLayout) => left === right || JSON.stringify(left) === JSON.stringify(right);
const sameSizing = (left?: LayoutSizing, right?: LayoutSizing) => left === right || (left?.width === right?.width && left?.height === right?.height);

export function defaultAutoLayout(direction: AutoLayout['direction'] = 'vertical'): AutoLayout {
  return { direction, gap: 16, padding: { top: 16, right: 16, bottom: 16, left: 16 }, align: 'start', width: 'fixed', height: 'fixed' };
}

/** Unknown/legacy layers without layout metadata remain free-positioned. */
export function getAutoLayout(layer: DesignLayer | undefined): AutoLayout | undefined {
  if (!layer?.autoLayout || (layer.type !== 'frame' && layer.type !== 'group')) return undefined;
  const raw = layer.autoLayout;
  return {
    direction: raw.direction === 'horizontal' ? 'horizontal' : 'vertical', gap: space(raw.gap),
    padding: { top: space(raw.padding?.top), right: space(raw.padding?.right), bottom: space(raw.padding?.bottom), left: space(raw.padding?.left) },
    align: raw.align === 'center' || raw.align === 'end' ? raw.align : 'start',
    width: raw.width === 'hug' ? 'hug' : 'fixed', height: raw.height === 'hug' ? 'hug' : 'fixed',
  };
}

function parentAxisFixed(doc: DesignDocument, layer: DesignLayer, axis: LayoutAxis, seen = new Set<string>()): boolean {
  if (!layer.parentId || seen.has(layer.id) || seen.size > DEPTH_LIMIT) return false;
  const parent = doc.layers.find(item => item.id === layer.parentId), layout = getAutoLayout(parent);
  if (!parent || !layout) return false;
  if (layout[axis] === 'fixed') return true;
  return parent.layoutSizing?.[axis] === 'fill' && parentAxisFixed(doc, parent, axis, new Set(seen).add(layer.id));
}

export function canFillLayoutAxis(doc: DesignDocument, layer: DesignLayer, axis: LayoutAxis): boolean {
  return parentAxisFixed(doc, layer, axis);
}

export function layoutManagedAxes(doc: DesignDocument, layer: DesignLayer) {
  const layout = getAutoLayout(layer), parent = doc.layers.find(item => item.id === layer.parentId);
  const position = layer.visible && !!getAutoLayout(parent);
  return {
    position,
    width: (layer.type === 'text' && layer.textSizing === 'auto-width') || layout?.width === 'hug' || (position && layer.layoutSizing?.width === 'fill' && canFillLayoutAxis(doc, layer, 'width')),
    height: textAutoSizes(layer) || layout?.height === 'hug' || (position && layer.layoutSizing?.height === 'fill' && canFillLayoutAxis(doc, layer, 'height')),
  };
}

/** Reflow one-dimensional stacks in local coordinates. Measure nested Hug
 * containers bottom-up, then allocate Fill dimensions from fixed parents.
 * Geometry is the persisted source of truth consumed by Motion and export.
 * Text uses injected font metrics and wraps after Fill width allocation. No
 * transform flattening or schema migration occurs. */
export function applyAutoLayout(doc: DesignDocument): DesignDocument {
  if (!doc.layers.some(layer => getAutoLayout(layer) || textAutoSizes(layer))) return doc;
  const source = new Map(doc.layers.map(layer => [layer.id, layer]));
  const current = new Map(source);
  const children = new Map<string, string[]>();
  for (const layer of doc.layers) {
    if (!layer.parentId) continue;
    const list = children.get(layer.parentId) ?? [];
    list.push(layer.id); children.set(layer.parentId, list);
  }
  const measured = new Map<string, { width: number; height: number }>();
  const measuring = new Set<string>();
  const bad = new Set<string>();
  for (const layer of doc.layers) {
    const chain = new Set<string>();
    let node: DesignLayer | undefined = layer;
    while (node) {
      if (chain.has(node.id) || chain.size > DEPTH_LIMIT) { for (const id of chain) bad.add(id); break; }
      chain.add(node.id); node = source.get(node.parentId ?? '');
    }
  }
  function visibleChildren(id: string) {
    return (children.get(id) ?? []).filter(child => source.get(child)?.visible && !bad.has(child));
  }
  function patch(id: string, values: Partial<DesignLayer>) {
    const layer = current.get(id);
    if (layer) current.set(id, { ...layer, ...values });
  }
  function measure(id: string, depth = 0): { width: number; height: number } {
    const cached = measured.get(id);
    if (cached) return cached;
    const layer = source.get(id)!;
    const textSize = measureTextLayer(layer, textScaleForLayer(doc, layer));
    const result = { width: size(textSize.width), height: size(textSize.height) };
    if (bad.has(id) || measuring.has(id) || depth > DEPTH_LIMIT || !layer.visible) return result;
    measuring.add(id);
    const items = visibleChildren(id).map(child => measure(child, depth + 1));
    const layout = getAutoLayout(layer);
    if (layout) {
      const horizontal = layout.direction === 'horizontal', padding = layout.padding;
      const contentWidth = horizontal ? items.reduce((sum, child) => sum + child.width, 0) + layout.gap * Math.max(0, items.length - 1) : items.reduce((max, child) => Math.max(max, child.width), 0);
      const contentHeight = horizontal ? items.reduce((max, child) => Math.max(max, child.height), 0) : items.reduce((sum, child) => sum + child.height, 0) + layout.gap * Math.max(0, items.length - 1);
      if (layout.width === 'hug') result.width = size(contentWidth + padding.left + padding.right);
      if (layout.height === 'hug') result.height = size(contentHeight + padding.top + padding.bottom);
    }
    measuring.delete(id); measured.set(id, result); return result;
  }
  const arranging = new Set<string>();
  function arrange(id: string, forced: Partial<Record<LayoutAxis, number>> = {}, managed = false, depth = 0) {
    const layer = current.get(id)!;
    if (bad.has(id) || arranging.has(id) || depth > DEPTH_LIMIT || !layer.visible) return;
    arranging.add(id);
    const natural = measure(id), originalLayout = getAutoLayout(layer);
    const textSize = measureTextLayer(layer, textScaleForLayer(doc, layer), forced.width);
    let width = size(forced.width ?? natural.width), height = size(forced.height ?? (textAutoSizes(layer) ? textSize.height : natural.height));
    const layout = originalLayout ? {
      ...originalLayout,
      width: forced.width !== undefined ? 'fixed' as const : originalLayout.width,
      height: forced.height !== undefined ? 'fixed' as const : originalLayout.height,
    } : undefined;
    if (layout || managed || textAutoSizes(layer) || forced.width !== undefined || forced.height !== undefined) patch(id, { width, height, ...(layout && !sameLayout(layer.autoLayout, layout) ? { autoLayout: layout } : {}) });
    const ids = visibleChildren(id);
    if (!layout) {
      for (const child of ids) arrange(child, {}, false, depth + 1);
      arranging.delete(id); return;
    }
    const horizontal = layout.direction === 'horizontal';
    const main: LayoutAxis = horizontal ? 'width' : 'height', cross: LayoutAxis = horizontal ? 'height' : 'width';
    const padding = layout.padding;
    let innerWidth = Math.max(0, width - padding.left - padding.right), innerHeight = Math.max(0, height - padding.top - padding.bottom);
    const innerMain = horizontal ? innerWidth : innerHeight;
    const fill = new Map(ids.map(childId => {
      const child = current.get(childId)!;
      const sizing: LayoutSizing = {
        width: child.layoutSizing?.width === 'fill' && layout.width === 'fixed' ? 'fill' : 'fixed',
        height: child.layoutSizing?.height === 'fill' && layout.height === 'fixed' ? 'fill' : 'fixed',
      };
      // A Hug axis cannot depend on a child filling that same axis. Invalid
      // imported combinations resolve to the child's current fixed size.
      if (child.layoutSizing && !sameSizing(child.layoutSizing, sizing)) patch(childId, { layoutSizing: sizing });
      return [childId, sizing] as const;
    }));
    const filling = ids.filter(child => fill.get(child)![main] === 'fill');
    // Resolve the available width before measuring wrapped text height. This
    // also lets a nested Hug container report its final size to its parent.
    for (const childId of ids.filter(child => fill.get(child)![main] !== 'fill')) {
      const assigned: Partial<Record<LayoutAxis, number>> = {};
      if (fill.get(childId)![cross] === 'fill') assigned[cross] = horizontal ? innerHeight : innerWidth;
      arrange(childId, assigned, true, depth + 1);
    }
    const fixedMain = ids.filter(child => fill.get(child)![main] !== 'fill').reduce((sum, child) => sum + current.get(child)![main], 0);
    const share = size((innerMain - layout.gap * Math.max(0, ids.length - 1) - fixedMain) / Math.max(1, filling.length));
    for (const childId of filling) {
      const sizing = fill.get(childId)!;
      const assigned: Partial<Record<LayoutAxis, number>> = {};
      if (sizing[main] === 'fill') assigned[main] = share;
      if (sizing[cross] === 'fill') assigned[cross] = horizontal ? innerHeight : innerWidth;
      arrange(childId, assigned, true, depth + 1);
    }
    // Wrapped text may be taller than its original saved box. Update Hug from
    // the arranged children in this same transaction, then align and position.
    const arranged = ids.map(childId => current.get(childId)!);
    const gap = layout.gap * Math.max(0, arranged.length - 1);
    if (layout.width === 'hug') width = size(padding.left + padding.right + (horizontal
      ? arranged.reduce((sum, child) => sum + child.width, 0) + gap
      : arranged.reduce((max, child) => Math.max(max, child.width), 0)));
    if (layout.height === 'hug') height = size(padding.top + padding.bottom + (horizontal
      ? arranged.reduce((max, child) => Math.max(max, child.height), 0)
      : arranged.reduce((sum, child) => sum + child.height, 0) + gap));
    patch(id, { width, height });
    innerWidth = Math.max(0, width - padding.left - padding.right);
    innerHeight = Math.max(0, height - padding.top - padding.bottom);
    let cursor = horizontal ? padding.left : padding.top;
    for (const childId of ids) {
      const child = current.get(childId)!;
      const spare = (horizontal ? innerHeight : innerWidth) - child[cross];
      const offset = layout.align === 'center' ? spare / 2 : layout.align === 'end' ? spare : 0;
      const crossPosition = (horizontal ? padding.top : padding.left) + offset;
      patch(childId, horizontal ? { x: finite(cursor, 0), y: finite(crossPosition, 0) } : { x: finite(crossPosition, 0), y: finite(cursor, 0) });
      cursor += child[main] + layout.gap;
    }
    arranging.delete(id);
  }
  for (const layer of doc.layers) if (!layer.parentId || !source.has(layer.parentId)) arrange(layer.id);
  let changed = false;
  const layers = doc.layers.map(layer => {
    const next = current.get(layer.id)!;
    if (layer.x === next.x && layer.y === next.y && layer.width === next.width && layer.height === next.height && sameLayout(layer.autoLayout, next.autoLayout) && sameSizing(layer.layoutSizing, next.layoutSizing)) return layer;
    changed = true; return next;
  });
  return changed ? { ...doc, layers } : doc;
}
