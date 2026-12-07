import { aroundPivot, compose, identity, inverse, type Affine } from './affine';
// Deterministic, pure animation evaluation. Playback, scrubbing and (future)
// export all call evaluateCompositionAtTime so preview matches export.
import type { DesignLayer } from '../design/document';
import type { AnimatableProperty, Composition, Keyframe, MotionLayer } from '../motion/composition';

/** Cubic Bezier easing (CSS/AE temporal model): solve x(t)=x for the curve
 * parameter with Newton iterations + bisection fallback, then return y.
 * Deterministic and allocation-free; x handles clamp to [0,1]. */
export function cubicBezierY(x: number, x1: number, y1: number, x2: number, y2: number): number {
  const cx1 = Math.max(0, Math.min(1, x1));
  const cx2 = Math.max(0, Math.min(1, x2));
  const target = Math.max(0, Math.min(1, x));
  if (target === 0 || target === 1) return target;
  const sampleX = (t: number) => 3 * (1 - t) * (1 - t) * t * cx1 + 3 * (1 - t) * t * t * cx2 + t * t * t;
  const sampleY = (t: number) => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  let t = target;
  for (let i = 0; i < 8; i++) {
    const err = sampleX(t) - target;
    if (Math.abs(err) < 1e-6) return sampleY(t);
    const d = 3 * (1 - t) * (1 - t) * cx1 + 6 * (1 - t) * t * (cx2 - cx1) + 3 * t * t * (1 - cx2);
    if (Math.abs(d) < 1e-6) break;
    t -= err / d;
    t = Math.max(0, Math.min(1, t));
  }
  let lo = 0, hi = 1;
  t = target;
  for (let i = 0; i < 24; i++) {
    const v = sampleX(t);
    if (Math.abs(v - target) < 1e-6) break;
    if (v < target) lo = t; else hi = t;
    t = (lo + hi) / 2;
  }
  return sampleY(t);
}

const ease = (t: number, kf: Keyframe): number => {
  const k = kf.interpolation;
  if (k === 'hold') return 0;
  if (k === 'linear') return t;
  if (k === 'bezier' && kf.bezier) return cubicBezierY(t, kf.bezier.x1, kf.bezier.y1, kf.bezier.x2, kf.bezier.y2);
  if (k === 'ease-in') return t * t;
  if (k === 'ease-out') return 1 - (1 - t) * (1 - t);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease-in-out
};

export function evaluateProperty(keyframes: Keyframe[], base: number, time: number): number {
  if (!keyframes.length) return base;
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) return sorted[0].value;
  const last = sorted[sorted.length - 1];
  if (time >= last.time) return last.value;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i], b = sorted[i + 1];
    if (time >= a.time && time < b.time) {
      if (a.interpolation === 'hold') return a.value;
      const t = (time - a.time) / Math.max(0.0001, b.time - a.time);
      return a.value + (b.value - a.value) * ease(t, a);
    }
  }
  return base;
}

export type EvaluatedLayer = {
  motion: MotionLayer; source: DesignLayer | null;
  x: number; y: number; scaleX: number; scaleY: number; rotation: number; opacity: number;
  z: number; rotationX: number; rotationY: number; perspectiveScale: number;
  anchorX: number; anchorY: number;
};

/** Base value of a property comes from the Design source layer, except anchor
 * which Motion owns (stored on the MotionLayer until keyframed). */
export function baseValue(source: DesignLayer | null, p: AnimatableProperty, motion?: MotionLayer): number {
  const override = motion?.baseValues?.[p];
  if (override !== undefined && Number.isFinite(override)) return override;
  if (p === 'anchorX') return motion?.anchorX ?? 0;
  if (p === 'anchorY') return motion?.anchorY ?? 0;
  if (!source) return p === 'scaleX' || p === 'scaleY' || p === 'opacity' ? 1 : 0;
  switch (p) {
    case 'x': return source.x; case 'y': return source.y;
    case 'scaleX': return source.scaleX; case 'scaleY': return source.scaleY;
    case 'rotation': return source.rotation; case 'opacity': return source.opacity;
    default: return 0;
  }
}

export function evaluateMotionLayer(motion: MotionLayer, source: DesignLayer | null, time: number, cameraFov = 50): EvaluatedLayer {
  const v = (p: AnimatableProperty) => { const a = motion.properties.find((pr) => pr.property === p); return evaluateProperty(a?.keyframes ?? [], baseValue(source, p, motion), time); };
  const z = motion.is3D ? v('z') : 0;
  const perspective = 800 + cameraFov * 8;
  return { motion, source, x: v('x'), y: v('y'), scaleX: v('scaleX'), scaleY: v('scaleY'), rotation: v('rotation'), opacity: v('opacity'), z, rotationX: motion.is3D ? v('rotationX') : 0, rotationY: motion.is3D ? v('rotationY') : 0, perspectiveScale: perspective / Math.max(120, perspective - z), anchorX: v('anchorX'), anchorY: v('anchorY') };
}

/** Render position after anchor compensation: the anchor is the point that
 * stays fixed under scale/rotation, so shifting by -anchor*(scale-1) keeps
 * the anchored point at (x, y). At scale 1 this is identity. */
export const anchoredPosition = (e: EvaluatedLayer) => ({
  x: e.x - e.anchorX * (e.scaleX * e.perspectiveScale - 1),
  y: e.y - e.anchorY * (e.scaleY * e.perspectiveScale - 1),
});

export function canParent(layers: MotionLayer[], child: string, candidate: string): boolean {
  const byId = new Map(layers.map(layer => [layer.id, layer]));
  const seen = new Set([child]);
  let current = byId.get(candidate);
  while (current) {
    if (seen.has(current.id)) return false;
    seen.add(current.id);
    current = byId.get(current.parentId ?? '');
  }
  return true;
}

export function evaluateCompositionAtTime(comp: Composition, sources: Map<string, DesignLayer>, time: number) {
  const evaluated = comp.layers.map(layer => evaluateMotionLayer(layer, sources.get(layer.sourceLayerId) ?? null, time, comp.camera.fov));
  const byId = new Map(evaluated.map(e => [e.motion.id, e]));
  const deltas = new Map<string, Affine>();
  const worlds = new Map<string, Affine>();
  const visiting = new Set<string>();

  function resolve(e: EvaluatedLayer): Affine {
    const id = e.motion.id;
    const cached = deltas.get(id);
    if (cached) return cached;
    visiting.add(id);
    const parent = byId.get(e.motion.parentId ?? '');
    const inherited = parent && !visiting.has(parent.motion.id) ? resolve(parent) : identity;
    const src = e.source;
    const cx = (src?.width ?? 0) / 2, cy = (src?.height ?? 0) / 2;
    const local = aroundPivot(e.x, e.y, e.rotation, e.scaleX * e.perspectiveScale, e.scaleY * e.perspectiveScale, cx + e.anchorX, cy + e.anchorY);
    const world = compose(inherited, local);
    const rest = aroundPivot(src?.x ?? 0, src?.y ?? 0, src?.rotation ?? 0, src?.scaleX ?? 1, src?.scaleY ?? 1, cx + (e.motion.anchorX ?? 0), cy + (e.motion.anchorY ?? 0));
    const restInverse = inverse(rest);
    const delta = restInverse ? compose(world, restInverse) : compose(inherited, [1,0,0,1,e.x-(src?.x ?? 0),e.y-(src?.y ?? 0)]);
    visiting.delete(id);
    deltas.set(id, delta);
    worlds.set(id, world);
    return delta;
  }
  return evaluated.filter(e => e.motion.visible && !e.motion.orphaned && e.source?.visible).map(e => {
    resolve(e);
    return { ...e, matrix: worlds.get(e.motion.id)! };
  }).sort((a,b) => a.z-b.z);
}
