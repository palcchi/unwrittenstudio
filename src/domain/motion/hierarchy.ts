import { compose, identity, inverse, type Affine } from '../animation/affine';
import { selectedTree, type DesignDocument, type DesignLayer } from '../design/document';
import { worldMatrix } from '../design/geometry';
import type { Project } from '../project/project';
import { compositionSources, type MotionLayer } from './composition';

const transformProperties = new Set(['x', 'y', 'rotation', 'scaleX', 'scaleY', 'z', 'rotationX', 'rotationY', 'anchorX', 'anchorY']);
const hasAnimation = (layer: MotionLayer) => layer.properties.some(track => track.keyframes.length > 0)
  || !!Object.keys(layer.baseValues ?? {}).length || layer.textOverride !== undefined || layer.fillOverride !== undefined || !!layer.parentId;
const hasTransformAnimation = (layer: MotionLayer) => !!layer.parentId || layer.properties.some(track => transformProperties.has(track.property) && track.keyframes.length > 0)
  || Object.keys(layer.baseValues ?? {}).some(key => transformProperties.has(key));
function parentInFrame(doc: DesignDocument, layer: DesignLayer, frameId: string): Affine | null {
  const frame = doc.layers.find(item => item.id === frameId);
  if (!frame) return null;
  const frameInverse = inverse(worldMatrix(doc, frame));
  if (!frameInverse) return null;
  const parent = doc.layers.find(item => item.id === layer.parentId);
  return compose(frameInverse, parent ? worldMatrix(doc, parent) : identity);
}

/** Independent eased X/Y tracks cannot be silently rotated or skewed into a
 * different coordinate system. Ordinary grouping/frame wrapping keeps that
 * basis and is rebased below; unsupported animated moves report a clear error. */
export function motionHierarchyError(project: Project, nextDesign: DesignDocument): string | undefined {
  if (project.design === nextDesign) return undefined;
  const oldSources = new Map(project.design.layers.map(layer => [layer.id, layer]));
  const nextSources = new Map(nextDesign.layers.map(layer => [layer.id, layer]));
  for (const comp of project.compositions) {
    // Deletion retains orphaned tracks through the existing sync contract.
    if (!nextSources.has(comp.sourceFrameId)) continue;
    const sources = new Set(compositionSources(nextDesign, comp.sourceFrameId).map(layer => layer.id));
    for (const motion of comp.layers) {
      if (motion.orphaned || !hasAnimation(motion)) continue;
      const before = oldSources.get(motion.sourceLayerId), after = nextSources.get(motion.sourceLayerId);
      if (before && !after && before.type === 'group' && selectedTree(project.design, [before.id]).some(layer => layer.id !== before.id && nextSources.has(layer.id))) {
        return `“${before.name}” has animation. Keep the group to preserve the motion of its children.`;
      }
      if (!before || !after) continue;
      if (!sources.has(after.id)) {
        // Hiding a track with motionEnabled is an intentional Motion command;
        // only actual ancestry changes need this transfer protection.
        const remainsDescendant = compositionSources({ ...nextDesign, layers: nextDesign.layers.map(layer => layer.id === after.id ? { ...layer, motionEnabled: true } : layer) }, comp.sourceFrameId).some(layer => layer.id === after.id);
        if (!remainsDescendant) return `“${after.name}” has animation in ${comp.name}. Keep it inside that frame to preserve its animation.`;
      }
      if (before.parentId === after.parentId || !hasTransformAnimation(motion)) continue;
      const oldParent = parentInFrame(project.design, before, comp.sourceFrameId), newParent = parentInFrame(nextDesign, after, comp.sourceFrameId);
      if (!oldParent || !newParent || oldParent.slice(0, 4).some((value, index) => Math.abs(value - newParent[index]) > 1e-7)) {
        return `“${after.name}” has animated transforms. Move it between containers with matching rotation and scale to preserve its motion.`;
      }
    }
  }
  return undefined;
}

/** A hierarchy command changes local coordinates but not the intended path.
 * Offset existing position keys/static overrides atomically with that command.
 * Keyframe identity, time and easing remain unchanged; normal Design position
 * edits keep their existing semantics because the parent ID has not changed. */
export function rebaseHierarchyMotion(previous: Project, next: Project): Project {
  if (previous.design === next.design) return next;
  const oldSources = new Map(previous.design.layers.map(layer => [layer.id, layer]));
  const newSources = new Map(next.design.layers.map(layer => [layer.id, layer]));
  let changed = false;
  const compositions = next.compositions.map(comp => {
    let compChanged = false;
    const layers = comp.layers.map(layer => {
      const old = oldSources.get(layer.sourceLayerId), current = newSources.get(layer.sourceLayerId);
      if (layer.orphaned || !old || !current || old.parentId === current.parentId) return layer;
      const delta = { x: current.x - old.x, y: current.y - old.y };
      if (!delta.x && !delta.y) return layer;
      const properties = layer.properties.map(track => {
        if ((track.property !== 'x' && track.property !== 'y') || !track.keyframes.length || !delta[track.property]) return track;
        compChanged = true;
        const offset = delta[track.property];
        return { ...track, keyframes: track.keyframes.map(key => ({ ...key, value: key.value + offset })) };
      });
      let baseValues = layer.baseValues;
      for (const axis of ['x', 'y'] as const) {
        if (baseValues?.[axis] !== undefined && delta[axis]) {
          compChanged = true;
          baseValues = { ...baseValues, [axis]: baseValues[axis]! + delta[axis] };
        }
      }
      return properties.some((track, index) => track !== layer.properties[index]) || baseValues !== layer.baseValues ? { ...layer, properties, ...(baseValues ? { baseValues } : {}) } : layer;
    });
    if (compChanged) { changed = true; return { ...comp, layers }; }
    return comp;
  });
  return changed ? { ...next, compositions } : next;
}
