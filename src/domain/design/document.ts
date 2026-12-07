import type { DesignPage } from './pages';
// Design domain: source of truth for visual assets. Motion never owns this data;
// it references layers by stable ID (see domain/motion/composition.ts).
export type LayerKind = 'frame' | 'rectangle' | 'ellipse' | 'line' | 'text' | 'image' | 'group';

export type AutoLayout = {
  direction: 'horizontal' | 'vertical';
  gap: number;
  padding: { top: number; right: number; bottom: number; left: number };
  align: 'start' | 'center' | 'end';
  justify?: 'start' | 'center' | 'end' | 'space-between';
  wrap?: boolean;
  lineGap?: number;
  width: 'fixed' | 'hug';
  height: 'fixed' | 'hug';
};
export type LayoutSizing = { width: 'fixed' | 'fill'; height: 'fixed' | 'fill' };
export type SizeLimits = { minWidth?: number; maxWidth?: number; minHeight?: number; maxHeight?: number };
export type ConstraintMode = 'start' | 'center' | 'end' | 'stretch';
export type LayerConstraints = { horizontal: ConstraintMode; vertical: ConstraintMode };
export type ConstraintReference = { parentWidth: number; parentHeight: number; x: number; y: number; width: number; height: number };
export type DesignComponent = { kind: 'main' } | { kind: 'instance'; sourceId: string; layerIds: Record<string, string>; overrides: Record<string, string[]> };

export type DesignLayer = {
  id: string; name: string; type: LayerKind;
  pageId?: string;
  parentId: string | null; // frame/group id, null = document root
  x: number; y: number; width: number; height: number;
  rotation: number; scaleX: number; scaleY: number; opacity: number;
  visible: boolean; locked: boolean;
  fill: string; stroke: string; strokeWidth: number; cornerRadius: number;
  text?: string; fontSize?: number; fontWeight?: string;
  fontFamily?: string; lineHeight?: number; letterSpacing?: number; textRunGap?: number;
  textSizing?: 'fixed' | 'auto-width' | 'auto-height';
  textAlign?: 'left' | 'center' | 'right';
  image?: { src: string; fit: 'cover' | 'contain'; positionX: number; positionY: number; naturalWidth: number; naturalHeight: number };
  textRuns?: { text: string; fontSize: number; fontWeight?: string; fill: string }[];
  label?: string; labelFontSize?: number; labelFontWeight?: string; labelFill?: string;
  renderAtFitScale?: boolean; motionEnabled?: boolean;
  prototypeTargetId?: string;
  clip?: boolean; // frames clip children
  autoLayout?: AutoLayout; // optional stack layout on frames/groups
  layoutSizing?: LayoutSizing; // child dimensions inside an auto-layout parent
  sizeLimits?: SizeLimits;
  layoutPosition?: 'flow' | 'absolute';
  constraints?: LayerConstraints;
  constraintReference?: ConstraintReference;
  component?: DesignComponent;
};

export type DesignDocument = {
  id: string; name: string; background: string;
  pages: DesignPage[];
  layers: DesignLayer[]; // ordered back-to-front; frames are layers too
  schemaVersion: 2;
};

let seq = 0;
export const createId = (p = 'id') => `${p}-${Date.now().toString(36)}-${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const FRAME_PRESETS = [
  { label: '1920 × 1080', width: 1920, height: 1080 },
  { label: '1080 × 1920', width: 1080, height: 1920 },
  { label: '1080 × 1080', width: 1080, height: 1080 },
  { label: '1440 × 900', width: 1440, height: 900 },
] as const;

export const framesOf = (d: DesignDocument) => d.layers.filter((l) => l.type === 'frame');
/** Children of a frame (or root when frameId null), in stacking order. */
export const childrenOf = (d: DesignDocument, frameId: string | null) => d.layers.filter((l) => l.parentId === frameId && l.type !== 'frame');
export const layerById = (d: DesignDocument, id: string) => d.layers.find((l) => l.id === id);

export function createLayer(type: LayerKind, n: number, parentId: string | null): DesignLayer {
  const base: DesignLayer = { id: createId('layer'), name: `${type[0].toUpperCase()}${type.slice(1)} ${n}`, type, parentId, x: 80 + n * 18, y: 80 + n * 16, width: 240, height: 160, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, visible: true, locked: false, fill: '#D9D9D9', stroke: '#000000', strokeWidth: 0, cornerRadius: 0 };
  if (type === 'frame') return { ...base, name: `Frame ${n}`, x: 60, y: 60, width: 960, height: 540, fill: '#FFFFFF', clip: true };
  if (type === 'ellipse') return { ...base, width: 160, height: 160, fill: '#D9D9D9' };
  if (type === 'line') return { ...base, width: 260, height: 4, fill: '#171717' };
  if (type === 'text') return { ...base, width: 420, height: 80, fill: '#171717', text: 'Your text', fontSize: 24, fontWeight: '400' };
  return base;
}

export function createDesignDocument(name = 'Untitled design'): DesignDocument {
  const page = { id: createId('page'), name: 'Page 1', background: '#FFFFFF' };
  const frame: DesignLayer = { ...createLayer('frame', 1, null), id: 'frame-main', pageId: page.id, name: 'Hero Frame', width: 1920, height: 1080, fill: '#E5E5E5' };
  const mk = (p: Partial<DesignLayer> & { id: string; name: string; type: LayerKind }): DesignLayer => ({ parentId: frame.id, x: 0, y: 0, width: 100, height: 100, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, visible: true, locked: false, fill: '#292830', stroke: '#292830', strokeWidth: 0, cornerRadius: 0, ...p });
  return { id: createId('doc'), name, background: '#FFFFFF', schemaVersion: 2, pages: [page], layers: [
    frame,
    mk({ id: 'layer-bg', name: 'Background', type: 'image', x: 0, y: 0, width: 1920, height: 1080, fill: '#E5E5E5' }),
    mk({ id: 'layer-caption', name: 'Caption', type: 'text', x: 0, y: 564, width: 1516, height: 50, fill: '#525252', text: 'A canvas for everything that comes next.', fontSize: 14, fontWeight: '400', textAlign: 'center', renderAtFitScale: true }),
    mk({ id: 'layer-accent', name: 'Accent Shape', type: 'rectangle', x: 618, y: 648, width: 280, height: 58, fill: '#FFFFFF', cornerRadius: 4, label: 'Explore the timeline', labelFontSize: 9, labelFontWeight: '600', labelFill: '#171717', renderAtFitScale: true, motionEnabled: false }),
    mk({ id: 'layer-headline', name: 'Headline', type: 'text', x: 0, y: 127, width: 1516, height: 386, fill: '#171717', text: 'Make ideas\nmove.', fontSize: 54, fontWeight: '800', textAlign: 'center', renderAtFitScale: true, textRuns: [
      { text: 'UNWRITTEN STUDIO', fontSize: 11, fontWeight: '500', fill: '#525252' },
      { text: 'Make ideas\nmove.', fontSize: 54, fontWeight: '600', fill: '#171717' },
    ] }),
  ] };
}

// Back-compat for any stale imports.
export type LayerBase = DesignLayer;
export const starterDocument: DesignDocument = createDesignDocument();

/** Include descendants in stacking order even when the parent was selected alone. */
export function selectedTree(doc: DesignDocument, ids: string[]): DesignLayer[] {
  const included = new Set(ids);
  const children = new Map<string, string[]>();
  for (const layer of doc.layers) {
    if (layer.parentId) {
      const siblings = children.get(layer.parentId) ?? [];
      siblings.push(layer.id);
      children.set(layer.parentId, siblings);
    }
  }
  const pending = [...ids];
  while (pending.length) {
    for (const child of children.get(pending.pop()!) ?? []) {
      if (included.has(child)) continue;
      included.add(child);
      pending.push(child);
    }
  }
  return doc.layers.filter(layer => included.has(layer.id));
}

export function cloneLayers(layers: DesignLayer[], destination?: string) {
  const ids = new Map(layers.map(layer => [layer.id, createId('layer')]));
  return layers.map(layer => {
    const parentCopy = layer.parentId && ids.get(layer.parentId);
    return { ...layer, id: ids.get(layer.id)!, name: parentCopy ? layer.name : layer.name + ' copy',
      parentId: parentCopy || (layer.type === 'frame' ? null : destination ?? layer.parentId),
      x: layer.x + (parentCopy ? 0 : 24), y: layer.y + (parentCopy ? 0 : 24),
      prototypeTargetId: ids.get(layer.prototypeTargetId ?? '') ?? layer.prototypeTargetId };
  });
}
