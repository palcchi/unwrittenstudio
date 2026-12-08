// Motion domain. A Composition references a Design frame; its layers reference
// source layers by ID. Design owns source geometry/fill/text; Motion owns the
// animated overrides below. Sync (project.ts) reconciles without losing keyframes.
import { createId, selectedTree, type DesignDocument } from '../design/document';
import { frameToSeconds, secondsToFrame } from '../timeline/time';

export type Interpolation = 'linear' | 'hold' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'bezier';
export type AnimatableProperty = 'x' | 'y' | 'scaleX' | 'scaleY' | 'rotation' | 'opacity' | 'z' | 'rotationX' | 'rotationY' | 'anchorX' | 'anchorY';

/** Temporal Bezier handles for the segment STARTING at a keyframe (AE model:
 * easing describes how you leave the keyframe). Control points in normalized
 * segment space; x is clamped to [0,1], y may overshoot for anticipation. */
export type BezierHandles = { x1: number; y1: number; x2: number; y2: number };
export const BEZIER_PRESETS: { name: string; handles: BezierHandles }[] = [
  { name: 'Ease', handles: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 } },
  { name: 'Ease In', handles: { x1: 0.42, y1: 0, x2: 1, y2: 1 } },
  { name: 'Ease Out', handles: { x1: 0, y1: 0, x2: 0.58, y2: 1 } },
  { name: 'Ease In Out', handles: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 } },
  { name: 'Back Out', handles: { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 } },
];

export type Keyframe = { id: string; time: number; value: number; interpolation: Interpolation; bezier?: BezierHandles };
export type AnimatedProperty = { property: AnimatableProperty; keyframes: Keyframe[] };

export type Transform3D = { z: number; rotationX: number; rotationY: number; anchorZ: number };
export type Camera = { x: number; y: number; z: number; rotationX: number; rotationY: number; rotationZ: number; fov: number };
export type Light = { id: string; name: string; kind: 'point' | 'ambient'; x: number; y: number; z: number; intensity: number; color: string };

export type MotionEffects = { blur?: number; brightness?: number; shadow?: { x: number; y: number; blur: number; opacity: number; color: string } };

export type MotionLayer = {
  id: string; sourceLayerId: string; name: string; // name mirrors source (renames propagate on sync)
  visible: boolean; locked: boolean; orphaned: boolean; // orphaned = source deleted; keyframes kept
  is3D: boolean; // Classic 3D switch
  properties: AnimatedProperty[];
  /** Static Motion values. Missing entries stay linked to the Design source. */
  baseValues?: Partial<Record<AnimatableProperty, number>>;
  textOverride?: string;
  fillOverride?: string;
  effects?: MotionEffects;
  parentId?: string | null; // MotionLayer id of the parent (AE parenting, position inheritance)
  anchorX?: number; anchorY?: number; // anchor point in source-layer pixels; keyframable via anchorX/anchorY
};

export type Composition = {
  id: string; name: string; sourceFrameId: string;
  width: number; height: number; frameRate: number; duration: number; // seconds
  background: string; layers: MotionLayer[]; // back-to-front
  camera: Camera; lights: Light[]; classic3D: boolean;
  schemaVersion: 2;
};

export const defaultCamera = (): Camera => ({ x: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotationZ: 0, fov: 50 });
export const ANIMATABLE: AnimatableProperty[] = ['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity', 'anchorX', 'anchorY', 'z', 'rotationX', 'rotationY'];
export const is3DProperty = (p: AnimatableProperty) => p === 'z' || p === 'rotationX' || p === 'rotationY';

/** A frame composition can animate all of its descendants. Nested frames keep
 * their own independent compositions, while an outer composition retains its
 * existing stable links when artwork is grouped or wrapped in a new frame. */
export function compositionSources(doc: DesignDocument, frameId: string) {
  return selectedTree(doc, [frameId]).filter(layer => layer.id !== frameId && layer.motionEnabled !== false);
}

export function createComposition(doc: DesignDocument, frameId: string, frameRate = 30, duration = 10, demo = false): Composition | null {
  const frame = doc.layers.find((l) => l.id === frameId && l.type === 'frame');
  if (!frame) return null;
  const kf = (time: number, value: number): Keyframe => ({ id: createId('kf'), time, value, interpolation: 'ease-in-out' });
  const layers: MotionLayer[] = compositionSources(doc, frameId)
    .map((l) => {
      const keyframes = (values: number[]) => [23, 149, 275].map((frame, i) => kf(frameToSeconds(frame, frameRate), values[i]));
      const properties: AnimatedProperty[] = !demo ? [] : l.name === 'Headline'
        ? [
            { property: 'x', keyframes: keyframes([l.x, l.x + 30, l.x]) },
            { property: 'opacity', keyframes: keyframes([1, 1, 1]) },
          ]
        : l.name === 'Caption'
          ? [{ property: 'x', keyframes: keyframes([l.x, l.x + 18, l.x]) }]
          : l.name === 'Background'
            ? [{ property: 'opacity', keyframes: keyframes([1, 1, 1]) }]
            : [];
      return {
        id: createId('mlayer'), sourceLayerId: l.id, name: l.name, visible: l.visible,
        locked: false, orphaned: false, is3D: false, properties, parentId: null, anchorX: 0, anchorY: 0,
      };
    });
  return { id: createId('comp'), name: frame.name, sourceFrameId: frameId, width: frame.width, height: frame.height, frameRate, duration, background: frame.fill, layers, camera: defaultCamera(), lights: [{ id: createId('light'), name: 'Ambient 1', kind: 'ambient', x: 0, y: 0, z: 0, intensity: 1, color: '#FFFFFF' }], classic3D: false, schemaVersion: 2 };
}

export const findProp = (l: MotionLayer, p: AnimatableProperty) => l.properties.find((a) => a.property === p);

export function upsertKeyframe(l: MotionLayer, property: AnimatableProperty, time: number, value: number, interpolation: Interpolation = 'ease-in-out', frameRate = 30, bezier?: BezierHandles): MotionLayer {
  const t = frameToSeconds(secondsToFrame(time, frameRate), frameRate);
  const prop = findProp(l, property);
  const existing = prop?.keyframes.find(k => Math.abs(k.time - t) <= 0.5 / Math.max(1, frameRate));
  const kf: Keyframe = { id: existing?.id ?? createId('kf'), time: t, value, interpolation, ...(interpolation === 'bezier' && bezier ? { bezier } : {}) };
  if (!prop) return { ...l, properties: [...l.properties, { property, keyframes: [kf] }] };
  const keyframes = [...prop.keyframes.filter((k) => Math.abs(k.time - t) > 0.5 / Math.max(1, frameRate)), kf].sort((a, b) => a.time - b.time);
  return { ...l, properties: l.properties.map((a) => (a.property === property ? { ...a, keyframes } : a)) };
}

export function deleteKeyframe(l: MotionLayer, property: AnimatableProperty, keyframeId: string): MotionLayer {
  return { ...l, properties: l.properties.map((a) => (a.property === property ? { ...a, keyframes: a.keyframes.filter((k) => k.id !== keyframeId) } : a)).filter((a) => a.keyframes.length > 0) };
}

/** Patch one keyframe in place (value and/or interpolation). Identity and
 * ordering are preserved; an empty property track is left untouched. */
export function updateKeyframe(l: MotionLayer, property: AnimatableProperty, keyframeId: string, patch: Partial<Pick<Keyframe, 'value' | 'interpolation' | 'bezier'>>): MotionLayer {
  return {
    ...l,
    properties: l.properties.map((a) =>
      a.property === property
        ? { ...a, keyframes: a.keyframes.map((k) => (k.id === keyframeId ? { ...k, ...patch } : k)) }
        : a,
    ),
  };
}

/** Move one keyframe to a new time (frame-snapped). If another keyframe of the
 * same property already sits on the target frame it is replaced, matching the
 * upsert rule, so two keyframes never share a frame. Result stays sorted. */
export function retimeKeyframe(l: MotionLayer, property: AnimatableProperty, keyframeId: string, newTime: number, frameRate = 30): MotionLayer {
  const t = frameToSeconds(secondsToFrame(newTime, frameRate), frameRate);
  return {
    ...l,
    properties: l.properties.map((a) => {
      if (a.property !== property) return a;
      const moving = a.keyframes.find((k) => k.id === keyframeId);
      if (!moving) return a;
      const rest = a.keyframes.filter((k) => k.id !== keyframeId && Math.abs(k.time - t) > 0.5 / Math.max(1, frameRate));
      return { ...a, keyframes: [...rest, { ...moving, time: t }].sort((x, y) => x.time - y.time) };
    }),
  };
}

export const findKeyframe = (l: MotionLayer, property: AnimatableProperty, keyframeId: string) =>
  findProp(l, property)?.keyframes.find((k) => k.id === keyframeId) ?? null;
