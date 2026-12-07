import type { ConstraintMode, DesignDocument, DesignLayer } from './document';

type Reference = NonNullable<DesignLayer['constraintReference']>;
const MIN_SIZE = 4;
const MAX_SIZE = 10_000_000;
const modes = new Set<ConstraintMode>(['start', 'center', 'end', 'stretch']);
const finite = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
const geometry = ['x', 'y', 'width', 'height'] as const;

function validReference(value: DesignLayer['constraintReference']): value is Reference {
  return !!value && ['parentWidth', 'parentHeight', ...geometry].every(key => Number.isFinite(value[key as keyof Reference]))
    && value.parentWidth >= 0 && value.parentHeight >= 0 && value.width >= 0 && value.height >= 0;
}

function reference(layer: DesignLayer, parent: DesignLayer): Reference {
  return {
    parentWidth: Math.max(0, finite(parent.width, 0)), parentHeight: Math.max(0, finite(parent.height, 0)),
    x: finite(layer.x, 0), y: finite(layer.y, 0), width: Math.max(0, finite(layer.width, MIN_SIZE)), height: Math.max(0, finite(layer.height, MIN_SIZE)),
  };
}

function sameReference(left: DesignLayer['constraintReference'], right: DesignLayer['constraintReference']) {
  return left === right || (!!left && !!right && ['parentWidth', 'parentHeight', ...geometry].every(key => left[key as keyof Reference] === right[key as keyof Reference]));
}

/** Constraints use the parent's local box. Rotation and scale remain independent
 * transforms. A flow child follows Auto Layout instead; an absolute child can
 * pin to that same frame without participating in its measurements. */
export function constraintsApply(layer: DesignLayer, parent: DesignLayer | undefined): parent is DesignLayer {
  return !!parent && layer.parentId === parent.id && (parent.type === 'frame' || parent.type === 'group')
    && !!layer.constraints && modes.has(layer.constraints.horizontal) && modes.has(layer.constraints.vertical)
    && (!parent.autoLayout || layer.layoutPosition === 'absolute');
}

/** Capture anchor distances only at the explicit editing boundary. Derived
 * layout, text measurement and component synchronization must never recapture
 * them: that would gradually change margins or copy the source's computed box
 * into an instance with different dimensions. */
export function captureConstraintEdits(previous: DesignDocument, next: DesignDocument): DesignDocument {
  const before = new Map(previous.layers.map(layer => [layer.id, layer]));
  const after = new Map(next.layers.map(layer => [layer.id, layer]));
  let changed = false;
  const layers = next.layers.map(layer => {
    if (!layer.constraints) {
      if (!layer.constraintReference) return layer;
      const { constraintReference: _reference, ...rest } = layer;
      changed = true; return rest;
    }
    const parent = after.get(layer.parentId ?? '');
    if (!constraintsApply(layer, parent)) return layer;
    const old = before.get(layer.id), oldParent = before.get(old?.parentId ?? '');
    const reparented = !!old && old.parentId !== layer.parentId;
    const activated = !old || !constraintsApply(old, oldParent) || old.layoutPosition !== layer.layoutPosition;
    const changedMode = !!old && (old.constraints?.horizontal !== layer.constraints.horizontal || old.constraints?.vertical !== layer.constraints.vertical);
    const manualGeometry = !!old && geometry.some(key => old[key] !== layer[key]);
    // Resetting/swapping a component can explicitly bring a source reference
    // along with its geometry. That reference is authoritative for descendants.
    const suppliedReference = !!old && validReference(layer.constraintReference)
      && !sameReference(old.constraintReference, layer.constraintReference);
    let nextReference = layer.constraintReference;
    if (reparented || activated || (!suppliedReference && (changedMode || manualGeometry))) nextReference = reference(layer, parent);
    else if (!validReference(nextReference)) {
      // Optional metadata from an older/imported document acquires anchors from
      // the old parent before a first parent-only resize can change its margins.
      nextReference = old && oldParent && constraintsApply(old, oldParent) ? reference(old, oldParent) : reference(layer, parent);
    }
    if (sameReference(layer.constraintReference, nextReference)) return layer;
    changed = true; return { ...layer, constraintReference: nextReference };
  });
  return changed ? { ...next, layers } : next;
}

function boundedSize(layer: DesignLayer, axis: 'width' | 'height', value: number) {
  const limits = layer.sizeLimits;
  const minimum = axis === 'width' ? limits?.minWidth : limits?.minHeight;
  const maximum = axis === 'width' ? limits?.maxWidth : limits?.maxHeight;
  const min = Math.min(MAX_SIZE, Math.max(MIN_SIZE, finite(minimum ?? MIN_SIZE, MIN_SIZE)));
  const max = Math.max(min, Math.min(MAX_SIZE, finite(maximum ?? MAX_SIZE, MAX_SIZE)));
  return Math.max(min, Math.min(max, finite(value, MIN_SIZE)));
}

function axis(mode: ConstraintMode, originalPosition: number, originalSize: number, originalParent: number, parentSize: number, currentSize: number) {
  const trailing = originalParent - originalPosition - originalSize;
  if (mode === 'end') return parentSize - trailing - currentSize;
  if (mode === 'center') return parentSize / 2 + originalPosition + originalSize / 2 - originalParent / 2 - currentSize / 2;
  return originalPosition;
}

/** Resolve against final parent dimensions. Call before measuring a child to
 * allocate stretch width, and again after measuring to anchor a right/centered
 * text or Hug container at its final size. No previous document is needed. */
export function constrainLayerToParent(layer: DesignLayer, parent: DesignLayer | undefined): DesignLayer {
  if (!constraintsApply(layer, parent)) return layer;
  const ref = validReference(layer.constraintReference) ? layer.constraintReference : reference(layer, parent);
  const horizontal = layer.constraints!.horizontal, vertical = layer.constraints!.vertical;
  const parentWidth = Math.max(0, finite(parent.width, ref.parentWidth)), parentHeight = Math.max(0, finite(parent.height, ref.parentHeight));
  const width = horizontal === 'stretch' ? boundedSize(layer, 'width', ref.width + parentWidth - ref.parentWidth) : layer.width;
  const height = vertical === 'stretch' ? boundedSize(layer, 'height', ref.height + parentHeight - ref.parentHeight) : layer.height;
  // When min/max limits prevent preserving both edges, the leading edge wins.
  const x = axis(horizontal, ref.x, ref.width, ref.parentWidth, parentWidth, width);
  const y = axis(vertical, ref.y, ref.height, ref.parentHeight, parentHeight, height);
  if (x === layer.x && y === layer.y && width === layer.width && height === layer.height && sameReference(layer.constraintReference, ref)) return layer;
  return { ...layer, x, y, width, height, constraintReference: ref };
}
