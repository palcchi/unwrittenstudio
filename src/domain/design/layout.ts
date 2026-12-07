import type { AutoLayout, DesignDocument, DesignLayer, LayoutSizing } from './document';
import { constrainLayerToParent, constraintsApply } from './constraints';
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

/** Minimum wins if malformed imported limits contradict one another. */
export function layoutSizeLimits(layer: DesignLayer, axis: LayoutAxis) {
  const low = layer.sizeLimits?.[axis === 'width' ? 'minWidth' : 'minHeight'];
  const high = layer.sizeLimits?.[axis === 'width' ? 'maxWidth' : 'maxHeight'];
  const min = low === undefined ? MIN_LAYOUT_SIZE : size(low);
  const max = high === undefined ? MAX_LAYOUT_SIZE : Math.max(min, size(high));
  return { min, max };
}
export function clampLayoutSize(layer: DesignLayer, axis: LayoutAxis, value: number) {
  const limits = layoutSizeLimits(layer, axis);
  return Math.min(limits.max, Math.max(limits.min, size(value)));
}

export function defaultAutoLayout(direction: AutoLayout['direction'] = 'vertical'): AutoLayout {
  return { direction, gap: 16, padding: { top: 16, right: 16, bottom: 16, left: 16 }, align: 'start', width: 'fixed', height: 'fixed' };
}

/** Optional metadata keeps older free-positioned documents unchanged. */
export function getAutoLayout(layer: DesignLayer | undefined): AutoLayout | undefined {
  if (!layer?.autoLayout || (layer.type !== 'frame' && layer.type !== 'group')) return undefined;
  const raw = layer.autoLayout;
  const direction = raw.direction === 'horizontal' ? 'horizontal' : 'vertical';
  const layout: AutoLayout = {
    direction, gap: space(raw.gap),
    padding: { top: space(raw.padding?.top), right: space(raw.padding?.right), bottom: space(raw.padding?.bottom), left: space(raw.padding?.left) },
    align: raw.align === 'center' || raw.align === 'end' ? raw.align : 'start',
    width: raw.width === 'hug' ? 'hug' : 'fixed', height: raw.height === 'hug' ? 'hug' : 'fixed',
    ...(raw.justify !== undefined ? { justify: ['center', 'end', 'space-between'].includes(raw.justify) ? raw.justify : 'start' as const } : {}),
    ...(raw.wrap !== undefined ? { wrap: raw.wrap === true } : {}),
    ...(raw.lineGap !== undefined ? { lineGap: space(raw.lineGap) } : {}),
  };
  // Wrapping needs a definite line length; Hug remains available across lines.
  if (layout.wrap) layout[direction === 'horizontal' ? 'width' : 'height'] = 'fixed';
  return layout;
}

function parentAxisFixed(doc: DesignDocument, layer: DesignLayer, axis: LayoutAxis, seen = new Set<string>()): boolean {
  if (!layer.parentId || layer.layoutPosition === 'absolute' || seen.has(layer.id) || seen.size > DEPTH_LIMIT) return false;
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
  const position = layer.visible && layer.layoutPosition !== 'absolute' && !!getAutoLayout(parent);
  return {
    position,
    width: (layer.type === 'text' && layer.textSizing === 'auto-width') || layout?.width === 'hug' || (position && layer.layoutSizing?.width === 'fill' && canFillLayoutAxis(doc, layer, 'width')),
    height: textAutoSizes(layer) || layout?.height === 'hug' || (position && layer.layoutSizing?.height === 'fill' && canFillLayoutAxis(doc, layer, 'height')),
  };
}

type Dimensions = { width: number; height: number };
type Forced = Partial<Record<LayoutAxis, number>>;
type BoundedItem = { id: string; min: number; max: number };

/** Equal Fill shares with bound freezing. Overflow retains every minimum;
 * a capped item returns its unused share to the remaining children. */
function distribute(items: BoundedItem[], available: number): Map<string, number> {
  const result = new Map<string, number>();
  let pending = [...items], remaining = finite(available, 0);
  while (pending.length) {
    const share = remaining / pending.length;
    const frozen = pending.filter(item => share < item.min || share > item.max);
    if (!frozen.length) {
      for (const item of pending) result.set(item.id, Math.max(item.min, Math.min(item.max, share)));
      break;
    }
    // Resolve minimum violations first: their extra space may bring a formerly
    // maximum-violating share back inside its range.
    const below = frozen.filter(item => share < item.min);
    const batch = below.length ? below : frozen;
    const ids = new Set(batch.map(item => item.id));
    for (const item of batch) {
      const value = share < item.min ? item.min : item.max;
      result.set(item.id, value); remaining -= value;
    }
    pending = pending.filter(item => !ids.has(item.id));
  }
  return result;
}

function pack(ids: string[], basis: (id: string) => number, available: number, gap: number, wrap: boolean) {
  const lines: string[][] = [];
  let line: string[] = [], used = 0;
  for (const id of ids) {
    const amount = basis(id);
    if (wrap && line.length && used + gap + amount > available + 0.000001) { lines.push(line); line = []; used = 0; }
    used += (line.length ? gap : 0) + amount; line.push(id);
  }
  if (line.length) lines.push(line);
  return lines;
}

/** Persist local geometry once, shared by Design, Motion, prototype and export.
 * Intrinsic measurement resolves Hug; arrangement then allocates bounded Fill,
 * wraps flow children and anchors free/absolute children to final parent sizes. */
export function applyAutoLayout(doc: DesignDocument): DesignDocument {
  if (!doc.layers.some(layer => getAutoLayout(layer) || textAutoSizes(layer) || layer.sizeLimits || layer.constraints)) return doc;
  const source = new Map(doc.layers.map(layer => [layer.id, layer]));
  const current = new Map(source);
  const children = new Map<string, string[]>();
  for (const layer of doc.layers) {
    if (!layer.parentId) continue;
    const list = children.get(layer.parentId) ?? [];
    list.push(layer.id); children.set(layer.parentId, list);
  }
  const measured = new Map<string, Dimensions>();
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
  const allChildren = (id: string) => (children.get(id) ?? []).filter(child => !bad.has(child));
  const flowChildren = (id: string) => allChildren(id).filter(child => {
    const item = source.get(child)!;
    return item.visible && item.layoutPosition !== 'absolute';
  });
  function patch(id: string, values: Partial<DesignLayer>) {
    const layer = current.get(id);
    if (layer) current.set(id, { ...layer, ...values });
  }
  function measure(id: string, depth = 0): Dimensions {
    const cached = measured.get(id);
    if (cached) return cached;
    const layer = source.get(id)!;
    const textSize = measureTextLayer(layer, textScaleForLayer(doc, layer));
    const width = clampLayoutSize(layer, 'width', textSize.width);
    const textHeight = textAutoSizes(layer) ? measureTextLayer(layer, textScaleForLayer(doc, layer), width).height : textSize.height;
    const result = { width, height: clampLayoutSize(layer, 'height', textHeight) };
    if (bad.has(id) || measuring.has(id) || depth > DEPTH_LIMIT || !layer.visible) return result;
    measuring.add(id);
    const ids = flowChildren(id), layout = getAutoLayout(layer);
    const items = new Map(ids.map(child => [child, measure(child, depth + 1)]));
    if (layout) {
      const horizontal = layout.direction === 'horizontal', main = horizontal ? 'width' : 'height', cross = horizontal ? 'height' : 'width';
      const p = layout.padding, mainPadding = horizontal ? p.left + p.right : p.top + p.bottom;
      const crossPadding = horizontal ? p.top + p.bottom : p.left + p.right;
      const lines = pack(ids, child => layout.wrap && source.get(child)!.layoutSizing?.[main] === 'fill'
        ? layoutSizeLimits(source.get(child)!, main).min : items.get(child)![main], Math.max(0, result[main] - mainPadding), layout.gap, !!layout.wrap);
      const mainSize = Math.max(0, ...lines.map(line => line.reduce((sum, child) => sum + items.get(child)![main], 0) + layout.gap * Math.max(0, line.length - 1)));
      const crossSize = lines.reduce((sum, line) => sum + Math.max(0, ...line.map(child => items.get(child)![cross])), 0) + (layout.lineGap ?? layout.gap) * Math.max(0, lines.length - 1);
      if (layout[main] === 'hug') result[main] = clampLayoutSize(layer, main, mainSize + mainPadding);
      if (layout[cross] === 'hug') result[cross] = clampLayoutSize(layer, cross, crossSize + crossPadding);
    }
    measuring.delete(id); measured.set(id, result); return result;
  }
  const arranging = new Set<string>();
  function arrangeFreeChild(id: string, parent: DesignLayer, depth: number) {
    const child = current.get(id)!;
    const applies = constraintsApply(child, parent);
    const before = applies ? constrainLayerToParent(child, parent) : child;
    current.set(id, before);
    const forced: Forced = {};
    if (applies && child.constraints?.horizontal === 'stretch') forced.width = before.width;
    if (applies && child.constraints?.vertical === 'stretch') forced.height = before.height;
    arrange(id, forced, false, depth);
    if (applies) current.set(id, constrainLayerToParent(current.get(id)!, parent));
  }
  function arrange(id: string, forced: Forced = {}, managed = false, depth = 0) {
    const layer = current.get(id)!;
    if (bad.has(id) || arranging.has(id) || depth > DEPTH_LIMIT) return;
    arranging.add(id);
    if (!layer.visible) {
      if (layer.sizeLimits || forced.width !== undefined || forced.height !== undefined) patch(id, {
        width: clampLayoutSize(layer, 'width', forced.width ?? layer.width), height: clampLayoutSize(layer, 'height', forced.height ?? layer.height),
      });
      // Hidden content leaves no flow space, but anchored descendants retain
      // their relationship to a resized hidden container.
      for (const child of allChildren(id)) if (constraintsApply(current.get(child)!, current.get(id)!)) arrangeFreeChild(child, current.get(id)!, depth + 1);
      arranging.delete(id); return;
    }
    const natural = measure(id), originalLayout = getAutoLayout(layer);
    let width = clampLayoutSize(layer, 'width', forced.width ?? natural.width);
    const textHeight = textAutoSizes(layer) ? measureTextLayer(layer, textScaleForLayer(doc, layer), width).height : natural.height;
    let height = clampLayoutSize(layer, 'height', forced.height ?? textHeight);
    const layout = originalLayout ? {
      ...originalLayout,
      width: forced.width !== undefined ? 'fixed' as const : originalLayout.width,
      height: forced.height !== undefined ? 'fixed' as const : originalLayout.height,
    } : undefined;
    if (layout || managed || textAutoSizes(layer) || layer.sizeLimits || forced.width !== undefined || forced.height !== undefined) patch(id, {
      width, height, ...(layout && !sameLayout(layer.autoLayout, layout) ? { autoLayout: layout } : {}),
    });
    if (!layout) {
      for (const child of allChildren(id)) arrangeFreeChild(child, current.get(id)!, depth + 1);
      arranging.delete(id); return;
    }
    const ids = flowChildren(id), horizontal = layout.direction === 'horizontal';
    const main: LayoutAxis = horizontal ? 'width' : 'height', cross: LayoutAxis = horizontal ? 'height' : 'width';
    const p = layout.padding, mainStart = horizontal ? p.left : p.top, crossStart = horizontal ? p.top : p.left;
    const mainPadding = horizontal ? p.left + p.right : p.top + p.bottom, crossPadding = horizontal ? p.top + p.bottom : p.left + p.right;
    const dimensions = () => ({ width, height });
    const innerMain = Math.max(0, dimensions()[main] - mainPadding), innerCross = Math.max(0, dimensions()[cross] - crossPadding);
    const fill = new Map(ids.map(childId => {
      const child = current.get(childId)!;
      const sizing: LayoutSizing = {
        width: child.layoutSizing?.width === 'fill' && layout.width === 'fixed' ? 'fill' : 'fixed',
        height: child.layoutSizing?.height === 'fill' && layout.height === 'fixed' ? 'fill' : 'fixed',
      };
      if (child.layoutSizing && !sameSizing(child.layoutSizing, sizing)) patch(childId, { layoutSizing: sizing });
      return [childId, sizing] as const;
    }));
    // Resolve width-dependent heights before line packing. A wrapped Fill's
    // minimum is its line-breaking basis, never its previously allocated size.
    for (const child of ids) {
      const assigned: Forced = {};
      if (fill.get(child)![cross] === 'fill') assigned[cross] = innerCross;
      if (fill.get(child)![main] === 'fill') assigned[main] = layoutSizeLimits(current.get(child)!, main).min;
      arrange(child, assigned, true, depth + 1);
    }
    const basis = (child: string) => fill.get(child)![main] === 'fill' ? layoutSizeLimits(current.get(child)!, main).min : current.get(child)![main];
    let lines = pack(ids, basis, innerMain, layout.gap, !!layout.wrap);
    let lineCross: number[] = [];
    // Cross-axis Fill in a wrapping frame can alter text height and therefore
    // vertical line breaks. Repack from deterministic initial sizing above;
    // the bounded loop also protects pathological imported nested layouts.
    for (let pass = 0; pass < Math.min(64, Math.max(2, ids.length + 1)); pass++) {
      for (const line of lines) {
        const flexible = line.filter(child => fill.get(child)![main] === 'fill');
        const fixed = line.filter(child => fill.get(child)![main] !== 'fill').reduce((sum, child) => sum + current.get(child)![main], 0);
        const shares = distribute(flexible.map(child => ({ id: child, ...layoutSizeLimits(current.get(child)!, main) })), innerMain - fixed - layout.gap * Math.max(0, line.length - 1));
        for (const child of line) {
          const assigned: Forced = {};
          if (shares.has(child)) assigned[main] = shares.get(child)!;
          // A single unwrapped line occupies the entire cross axis.
          if (!layout.wrap && fill.get(child)![cross] === 'fill') assigned[cross] = innerCross;
          else if (layout.wrap && fill.get(child)![cross] === 'fill' && lineCross.length) assigned[cross] = lineCross[lines.indexOf(line)];
          arrange(child, assigned, true, depth + 1);
        }
      }
      lineCross = lines.map(line => Math.max(0, ...line.map(child => current.get(child)![cross])));
      if (layout.wrap && layout[cross] === 'fixed') {
        const fillLines: BoundedItem[] = [], fixedLines: number[] = [];
        lines.forEach((line, index) => {
          if (line.some(child => fill.get(child)![cross] === 'fill')) {
            const min = Math.max(0, ...line.map(child => fill.get(child)![cross] === 'fill'
              ? layoutSizeLimits(current.get(child)!, cross).min : current.get(child)![cross]));
            fillLines.push({ id: String(index), min, max: MAX_LAYOUT_SIZE });
          } else fixedLines.push(index);
        });
        const available = innerCross - (layout.lineGap ?? layout.gap) * Math.max(0, lines.length - 1) - fixedLines.reduce((sum, index) => sum + lineCross[index], 0);
        const shares = distribute(fillLines, available);
        for (const [index, amount] of shares) lineCross[Number(index)] = amount;
        for (const [index, line] of lines.entries()) for (const child of line) if (fill.get(child)![cross] === 'fill') {
          const assigned: Forced = { [cross]: lineCross[index] };
          if (fill.get(child)![main] === 'fill') assigned[main] = current.get(child)![main];
          arrange(child, assigned, true, depth + 1);
        }
        lineCross = lines.map((line, index) => Math.max(lineCross[index], ...line.map(child => current.get(child)![cross])));
      }
      const nextLines = pack(ids, basis, innerMain, layout.gap, !!layout.wrap);
      if (JSON.stringify(nextLines) === JSON.stringify(lines)) break;
      lines = nextLines; lineCross = [];
    }
    const actualMain = Math.max(0, ...lines.map(line => line.reduce((sum, child) => sum + current.get(child)![main], 0) + layout.gap * Math.max(0, line.length - 1)));
    lineCross = lines.map((line, index) => Math.max(lineCross[index] ?? 0, ...line.map(child => current.get(child)![cross])));
    const actualCross = lineCross.reduce((sum, amount) => sum + amount, 0) + (layout.lineGap ?? layout.gap) * Math.max(0, lines.length - 1);
    if (layout[main] === 'hug') {
      const value = clampLayoutSize(layer, main, actualMain + mainPadding);
      if (main === 'width') width = value; else height = value;
    }
    if (layout[cross] === 'hug') {
      const value = clampLayoutSize(layer, cross, actualCross + crossPadding);
      if (cross === 'width') width = value; else height = value;
    }
    patch(id, { width, height });
    const finalMain = Math.max(0, dimensions()[main] - mainPadding), finalCross = Math.max(0, dimensions()[cross] - crossPadding);
    let crossCursor = crossStart;
    for (const [index, line] of lines.entries()) {
      const used = line.reduce((sum, child) => sum + current.get(child)![main], 0) + layout.gap * Math.max(0, line.length - 1);
      const spare = Math.max(0, finalMain - used);
      const justify = layout.justify ?? 'start';
      const step = layout.gap + (justify === 'space-between' && line.length > 1 ? spare / (line.length - 1) : 0);
      let cursor = mainStart + (justify === 'center' ? spare / 2 : justify === 'end' ? spare : 0);
      const crossSize = layout.wrap ? lineCross[index] : finalCross;
      for (const childId of line) {
        const child = current.get(childId)!;
        const remaining = crossSize - child[cross];
        const offset = layout.align === 'center' ? remaining / 2 : layout.align === 'end' ? remaining : 0;
        const crossPosition = crossCursor + offset;
        patch(childId, horizontal ? { x: finite(cursor, 0), y: finite(crossPosition, 0) } : { x: finite(crossPosition, 0), y: finite(cursor, 0) });
        cursor += child[main] + step;
      }
      crossCursor += lineCross[index] + (layout.lineGap ?? layout.gap);
    }
    const flow = new Set(ids);
    for (const child of allChildren(id)) if (!flow.has(child)) arrangeFreeChild(child, current.get(id)!, depth + 1);
    arranging.delete(id);
  }
  for (const layer of doc.layers) if (!layer.parentId || !source.has(layer.parentId)) arrange(layer.id);
  let changed = false;
  const layers = doc.layers.map(layer => {
    const next = current.get(layer.id)!;
    if (layer.x === next.x && layer.y === next.y && layer.width === next.width && layer.height === next.height && sameLayout(layer.autoLayout, next.autoLayout) && sameSizing(layer.layoutSizing, next.layoutSizing) && JSON.stringify(layer.constraintReference) === JSON.stringify(next.constraintReference)) return layer;
    changed = true; return next;
  });
  return changed ? { ...doc, layers } : doc;
}
