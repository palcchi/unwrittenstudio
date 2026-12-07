import { baseValue, evaluateMotionLayer } from '../animation/evaluate';
import type { DesignLayer } from '../design/document';
import { findProp, is3DProperty, upsertKeyframe, type AnimatableProperty, type BezierHandles, type Interpolation, type MotionLayer } from './composition';

export type PropertyState = 'static' | 'animated' | 'keyed';
export function propertyState(layer: MotionLayer, property: AnimatableProperty, time: number, fps: number): PropertyState {
  const keys = findProp(layer, property)?.keyframes ?? [];
  if (!keys.length) return 'static';
  return keys.some(key => Math.abs(key.time - time) < 0.5 / Math.max(1, fps)) ? 'keyed' : 'animated';
}

export function editMotionProperty(layer: MotionLayer, property: AnimatableProperty, time: number, value: number,
  options: { autoKey: boolean; frameRate: number; interpolation: Interpolation; bezier?: BezierHandles }): MotionLayer {
  if (layer.locked || layer.orphaned || !Number.isFinite(value)) return layer;
  const next = is3DProperty(property) ? { ...layer, is3D: true } : layer;
  const track = findProp(next, property);
  if (options.autoKey || track?.keyframes.length) {
    const existing = track?.keyframes.find(key => Math.abs(key.time - time) < 0.5 / Math.max(1, options.frameRate));
    return upsertKeyframe(next, property, time, value, existing?.interpolation ?? options.interpolation,
      options.frameRate, existing?.bezier ?? options.bezier);
  }
  return { ...next, baseValues: { ...next.baseValues, [property]: value } };
}

/** Turning a property static keeps the value visible at the playhead. The
 * operation is one undoable edit; it never writes back into the Design source. */
export function makePropertyStatic(layer: MotionLayer, source: DesignLayer | null, property: AnimatableProperty, time: number): MotionLayer {
  if (layer.locked || layer.orphaned) return layer;
  const value = evaluateMotionLayer(layer, source, time)[property];
  return { ...layer, baseValues: { ...layer.baseValues, [property]: value }, properties: layer.properties.filter(track => track.property !== property) };
}

export function restorePropertySource(layer: MotionLayer, property: AnimatableProperty): MotionLayer {
  if (layer.locked || layer.orphaned || layer.baseValues?.[property] === undefined) return layer;
  const baseValues = { ...layer.baseValues };
  delete baseValues[property];
  return { ...layer, baseValues };
}

export function motionBaseValue(layer: MotionLayer, source: DesignLayer | null, property: AnimatableProperty) {
  return baseValue(source, property, layer);
}
