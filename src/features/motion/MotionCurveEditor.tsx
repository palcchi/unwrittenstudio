import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { baseValue, evaluateProperty } from '../../domain/animation/evaluate';
import type { DesignLayer } from '../../domain/design/document';
import { BEZIER_PRESETS, findProp, type AnimatableProperty, type BezierHandles, type Interpolation, type Keyframe, type MotionLayer } from '../../domain/motion/composition';
import { formatTimecode } from '../../domain/timeline/time';
import { tokens as t } from '../../theme/tokens';
import { Icon } from '../../theme/icons';

export type CurvePatch = Partial<Pick<Keyframe, 'interpolation' | 'bezier'>>;
export type MotionCurveEditorProps = {
  layer: MotionLayer | null;
  property: AnimatableProperty;
  source: DesignLayer | null;
  duration: number;
  frameRate: number;
  time: number;
  selectedKeyframeId: string | null;
  onSelectKeyframe: (id: string, time: number) => void;
  onBeginEdit: () => void;
  onChangeKeyframe: (id: string, patch: CurvePatch) => void;
  onEndEdit: (cancel?: boolean) => void;
};

type Sample = { time: number; value: number };
type Range = { min: number; max: number };
const DEFAULT_HANDLES = BEZIER_PRESETS[3].handles;
const W = 256, VALUE_H = 144, CURVE_H = 180, PAD = 24;
const BLUE = t.color.accent;
const labels: Record<AnimatableProperty, string> = {
  x: 'Position X', y: 'Position Y', scaleX: 'Scale X', scaleY: 'Scale Y', rotation: 'Rotation',
  opacity: 'Opacity', anchorX: 'Anchor X', anchorY: 'Anchor Y', z: 'Position Z', rotationX: 'Rotation X', rotationY: 'Rotation Y',
};
const MODES: { value: Interpolation; label: string }[] = [
  { value: 'linear', label: 'Linear' }, { value: 'hold', label: 'Hold' },
  { value: 'ease-in', label: 'Ease in' }, { value: 'ease-out', label: 'Ease out' },
  { value: 'ease-in-out', label: 'Ease in out' }, { value: 'bezier', label: 'Custom Bezier' },
];
const fmt = (value: number) => Number(value.toFixed(3)).toString();
const finite = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
const unit = (value: number) => Math.max(0, Math.min(1, value));

/** A finite editing range keeps pointer/numeric input well defined while still
 * allowing substantial anticipation and overshoot. Existing data is not rewritten. */
export function constrainCurveHandle(key: keyof BezierHandles, value: number, fallback: number): number {
  const next = finite(value, fallback);
  return key.startsWith('x') ? unit(next) : Math.max(-10, Math.min(10, next));
}

/** Sample each segment, including exact hold discontinuities. The dots and
 * polyline deliberately share the same range, including Bezier overshoot. */
export function buildValueGraph(keyframes: Keyframe[], base: number, duration: number) {
  const end = Math.max(0.001, finite(duration, 1), ...keyframes.map(key => finite(key.time, 0)));
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  const samples: Sample[] = [{ time: 0, value: evaluateProperty(sorted, base, 0) }];
  for (let index = 0; index < sorted.length; index++) {
    const start = sorted[index], next = sorted[index + 1];
    if (start.time >= 0) samples.push({ time: start.time, value: start.value });
    if (!next) continue;
    if (start.interpolation === 'hold') {
      samples.push({ time: next.time, value: start.value });
      continue;
    }
    for (let step = 1; step < 64; step++) {
      const time = start.time + (next.time - start.time) * step / 64;
      samples.push({ time, value: evaluateProperty(sorted, base, time) });
    }
  }
  samples.push({ time: end, value: evaluateProperty(sorted, base, end) });
  const values = [...samples.map(sample => sample.value), ...sorted.map(key => key.value)].filter(Number.isFinite);
  const low = values.length ? Math.min(...values) : finite(base, 0), high = values.length ? Math.max(...values) : finite(base, 0);
  const padding = Math.max((high - low) * 0.08, Math.abs(high) * 0.005, 0.01);
  return { samples, range: { min: low - padding, max: high + padding }, duration: end };
}

function handlesOf(keyframe: Keyframe): BezierHandles {
  const handles = keyframe.bezier ?? DEFAULT_HANDLES;
  return {
    x1: unit(finite(handles.x1, DEFAULT_HANDLES.x1)), y1: finite(handles.y1, DEFAULT_HANDLES.y1),
    x2: unit(finite(handles.x2, DEFAULT_HANDLES.x2)), y2: finite(handles.y2, DEFAULT_HANDLES.y2),
  };
}
function curveRange(handles: BezierHandles): Range {
  const min = Math.min(0, handles.y1, handles.y2), max = Math.max(1, handles.y1, handles.y2);
  const pad = Math.max(0.15, (max - min) * 0.12);
  return { min: min - pad, max: max + pad };
}
const plotY = (value: number, range: Range, height: number) => height - PAD - (value - range.min) / (range.max - range.min) * (height - PAD * 2);
const plotX = (time: number, duration = 1) => PAD + time / duration * (W - PAD * 2);

type HandleGesture = {
  kind: 'pointer' | 'keyboard';
  handle: 1 | 2;
  keyframeId: string;
  handles: BezierHandles;
  range: Range;
  pointerId?: number;
  rect?: DOMRect;
};

export function MotionCurveEditor(props: MotionCurveEditorProps) {
  const { layer, property, source, duration, frameRate, time, selectedKeyframeId } = props;
  const keyframes = useMemo(() => [...(layer ? findProp(layer, property)?.keyframes ?? [] : [])].sort((a, b) => a.time - b.time), [layer, property]);
  const valueGraph = useMemo(() => buildValueGraph(keyframes, baseValue(source, property, layer ?? undefined), duration), [keyframes, source, property, layer, duration]);
  const selectedIndex = keyframes.findIndex(key => key.id === selectedKeyframeId);
  const start = keyframes[selectedIndex], end = keyframes[selectedIndex + 1];
  const handles = start ? handlesOf(start) : DEFAULT_HANDLES;
  const [frozenRange, setFrozenRange] = useState<Range | null>(null);
  const range = frozenRange ?? curveRange(handles);
  const curveSvg = useRef<SVGSVGElement>(null);
  const gesture = useRef<HandleGesture | null>(null);
  const handlers = useRef(props);
  useEffect(() => { handlers.current = props; });
  useEffect(() => () => { if (gesture.current) handlers.current.onEndEdit(true); }, []);

  function finish(cancel = false) {
    const previous = gesture.current;
    if (!previous) return;
    gesture.current = null;
    setFrozenRange(null);
    if (previous.pointerId !== undefined && curveSvg.current?.hasPointerCapture(previous.pointerId)) curveSvg.current.releasePointerCapture(previous.pointerId);
    props.onEndEdit(cancel);
  }
  function changeHandles(next: BezierHandles) {
    const active = gesture.current;
    if (!active) return;
    active.handles = next;
    props.onChangeKeyframe(active.keyframeId, { interpolation: 'bezier', bezier: next });
  }
  function beginHandle(event: PointerEvent<SVGCircleElement>, handle: 1 | 2) {
    if (!start || !end || layer?.locked || event.button !== 0 || !curveSvg.current) return;
    event.preventDefault(); event.stopPropagation(); event.currentTarget.focus();
    const fixed = curveRange(handles);
    gesture.current = { kind: 'pointer', handle, keyframeId: start.id, handles, range: fixed, pointerId: event.pointerId, rect: curveSvg.current.getBoundingClientRect() };
    setFrozenRange(fixed);
    curveSvg.current.setPointerCapture(event.pointerId);
    props.onBeginEdit();
  }
  function moveHandle(event: PointerEvent<SVGSVGElement>) {
    const active = gesture.current;
    if (!active || active.kind !== 'pointer' || !active.rect || active.pointerId !== event.pointerId) return;
    const x = ((event.clientX - active.rect.left) / Math.max(1, active.rect.width) * W - PAD) / (W - PAD * 2);
    const y = active.range.min + (CURVE_H - PAD - (event.clientY - active.rect.top) / Math.max(1, active.rect.height) * CURVE_H) / (CURVE_H - PAD * 2) * (active.range.max - active.range.min);
    const xKey = active.handle === 1 ? 'x1' : 'x2', yKey = active.handle === 1 ? 'y1' : 'y2';
    changeHandles({ ...active.handles, [xKey]: constrainCurveHandle(xKey, x, active.handles[xKey]), [yKey]: constrainCurveHandle(yKey, y, active.handles[yKey]) });
  }
  function keyHandle(event: KeyboardEvent<SVGCircleElement>, handle: 1 | 2) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(true); return; }
    if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || !start || !end || layer?.locked) return;
    event.preventDefault(); event.stopPropagation();
    if (!gesture.current) {
      const fixed = curveRange(handles);
      gesture.current = { kind: 'keyboard', handle, keyframeId: start.id, handles, range: fixed };
      setFrozenRange(fixed); props.onBeginEdit();
    }
    const active = gesture.current;
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    const key: keyof BezierHandles = horizontal ? (handle === 1 ? 'x1' : 'x2') : (handle === 1 ? 'y1' : 'y2');
    const sign = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1;
    changeHandles({ ...active.handles, [key]: constrainCurveHandle(key, active.handles[key] + sign * (event.shiftKey ? 0.1 : 0.01), active.handles[key]) });
  }
  function applyPatch(patch: CurvePatch) {
    if (!start || !end || layer?.locked) return;
    props.onBeginEdit(); props.onChangeKeyframe(start.id, patch); props.onEndEdit();
  }

  if (!layer) return <p style={styles.note}>Select a layer</p>;
  if (!keyframes.length) return <p style={styles.note}>Add two keyframes to edit easing.</p>;
  const curveKeys: Keyframe[] = start ? [{ ...start, time: 0, value: 0 }, { ...start, id: 'end', time: 1, value: 1 }] : [];
  const curve = buildValueGraph(curveKeys, 0, 1).samples;
  const custom = start?.interpolation === 'bezier';
  const preset = BEZIER_PRESETS.find(item => (Object.keys(handles) as (keyof BezierHandles)[]).every(key => Math.abs(item.handles[key] - handles[key]) < 0.0001))?.name ?? '';
  return <section aria-label={`Animation curve for ${property}`} style={styles.root}>
    <div style={styles.heading}><span>{labels[property]}</span><span style={styles.metadata}>{keyframes.length} keys</span>
      <span tabIndex={0} role="note" aria-label="Curve editing help" title={layer.locked ? 'Unlock this layer to edit its curve.' : custom ? 'Drag handles or use arrow keys. Y can overshoot the start and end values.' : 'Choose Custom Bezier to adjust the curve with handles.'} style={styles.help}><Icon name="info" size={14} color={t.color.textMuted} /></span>
    </div>
    <svg aria-label={`Value graph for ${property}`} role="group" viewBox={`0 0 ${W} ${VALUE_H}`} style={styles.graph}>
      {[0, 0.5, 1].map(fraction => <line key={fraction} x1={PAD} x2={W - PAD} y1={PAD + fraction * (VALUE_H - PAD * 2)} y2={PAD + fraction * (VALUE_H - PAD * 2)} stroke={t.color.divider} />)}
      <polyline data-curve="value" points={valueGraph.samples.map(sample => `${plotX(sample.time, valueGraph.duration)},${plotY(sample.value, valueGraph.range, VALUE_H)}`).join(' ')} fill="none" stroke={t.color.textSecondary} strokeWidth={1.5} />
      <line x1={plotX(Math.max(0, Math.min(valueGraph.duration, time)), valueGraph.duration)} x2={plotX(Math.max(0, Math.min(valueGraph.duration, time)), valueGraph.duration)} y1={PAD} y2={VALUE_H - PAD} stroke={BLUE} strokeDasharray="3 2" />
      {keyframes.map(key => <g key={key.id}>
        <circle cx={plotX(key.time, valueGraph.duration)} cy={plotY(key.value, valueGraph.range, VALUE_H)} r={key.id === selectedKeyframeId ? 4.5 : 3.5} fill={key.id === selectedKeyframeId ? BLUE : t.color.textSecondary} pointerEvents="none" />
        <circle role="button" tabIndex={0} aria-label={`Curve keyframe at ${formatTimecode(key.time, frameRate)}`} aria-pressed={key.id === selectedKeyframeId} data-keyframe-id={key.id} cx={plotX(key.time, valueGraph.duration)} cy={plotY(key.value, valueGraph.range, VALUE_H)} r={10} fill="transparent" style={{ cursor: 'pointer', outlineColor: BLUE }}
          onClick={() => props.onSelectKeyframe(key.id, key.time)}
          onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); props.onSelectKeyframe(key.id, key.time); } }} />
      </g>)}
      <text x={PAD} y={VALUE_H - 5} style={styles.axis}>0s</text><text x={W - PAD} y={VALUE_H - 5} textAnchor="end" style={styles.axis}>{fmt(valueGraph.duration)}s</text>
      <text x={PAD} y={13} style={styles.axis}>{fmt(valueGraph.range.max)}</text>
    </svg>
    {!start ? <p style={styles.note}>Select a keyframe</p> : !end ? <div style={styles.emptySegment}>
      <span style={styles.note} title="The incoming transition belongs to the previous keyframe.">Last keyframe</span>
      {selectedIndex > 0 && <button type="button" className="editor-button is-icon" aria-label="Edit previous transition" title="Edit previous transition" onClick={() => props.onSelectKeyframe(keyframes[selectedIndex - 1].id, keyframes[selectedIndex - 1].time)}><Icon name="chevL" size={18} color="currentColor" /></button>}
    </div> : <>
      <div style={styles.segmentTitle}>Transition <span style={styles.metadata}>{formatTimecode(start.time, frameRate)} → {formatTimecode(end.time, frameRate)}</span></div>
      <label style={styles.label}>Easing
        <select aria-label="Segment easing" value={start.interpolation} disabled={layer.locked} style={styles.select}
          onChange={event => applyPatch({ interpolation: event.target.value as Interpolation, ...(event.target.value === 'bezier' ? { bezier: handles } : {}) })}>
          {MODES.map(mode => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
        </select>
      </label>
      {custom && <label style={styles.label}>Curve preset
        <select aria-label="Curve preset" value={preset} disabled={layer.locked} style={styles.select} onChange={event => { const item = BEZIER_PRESETS.find(preset => preset.name === event.target.value); if (item) applyPatch({ interpolation: 'bezier', bezier: item.handles }); }}>
          <option value="">Custom</option>{BEZIER_PRESETS.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}
        </select>
      </label>}
      <svg ref={curveSvg} aria-label="Segment easing graph" role="group" viewBox={`0 0 ${W} ${CURVE_H}`} style={{ ...styles.graph, touchAction: 'none' }}
        onPointerMove={moveHandle} onPointerUp={() => finish()} onPointerCancel={() => finish(true)} onLostPointerCapture={() => finish(true)}
        onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(true); } }}>
        {[0, 0.5, 1].map(value => <g key={value}><line x1={plotX(value)} x2={plotX(value)} y1={PAD} y2={CURVE_H - PAD} stroke={t.color.divider} /><line x1={PAD} x2={W - PAD} y1={plotY(value, range, CURVE_H)} y2={plotY(value, range, CURVE_H)} stroke={t.color.divider} /></g>)}
        <line x1={plotX(0)} x2={plotX(1)} y1={plotY(0, range, CURVE_H)} y2={plotY(1, range, CURVE_H)} stroke="#C5CBD4" strokeDasharray="3 3" />
        {custom && <g stroke={BLUE} strokeWidth={1} opacity={0.7}>
          <line x1={plotX(0)} y1={plotY(0, range, CURVE_H)} x2={plotX(handles.x1)} y2={plotY(handles.y1, range, CURVE_H)} />
          <line x1={plotX(1)} y1={plotY(1, range, CURVE_H)} x2={plotX(handles.x2)} y2={plotY(handles.y2, range, CURVE_H)} />
        </g>}
        <polyline data-curve="easing" points={curve.map(sample => `${plotX(sample.time)},${plotY(sample.value, range, CURVE_H)}`).join(' ')} fill="none" stroke={t.color.textSecondary} strokeWidth={2} />
        <circle cx={plotX(0)} cy={plotY(0, range, CURVE_H)} r={3} fill={t.color.textSecondary} /><circle cx={plotX(1)} cy={plotY(1, range, CURVE_H)} r={3} fill={t.color.textSecondary} />
        {custom && ([1, 2] as const).map(handle => {
          const x = handle === 1 ? handles.x1 : handles.x2, y = handle === 1 ? handles.y1 : handles.y2;
          return <circle key={handle} role="button" tabIndex={layer.locked ? -1 : 0} aria-label={handle === 1 ? 'Start easing handle' : 'End easing handle'} aria-disabled={layer.locked} aria-description={`Time ${fmt(x)}, value ${fmt(y)}. Arrow keys adjust; Shift makes larger steps; Escape cancels.`}
            data-handle={handle} data-x={x} data-y={y} cx={plotX(x)} cy={plotY(y, range, CURVE_H)} r={7} fill="#fff" stroke={BLUE} strokeWidth={2} style={{ cursor: layer.locked ? 'default' : 'grab', outlineColor: BLUE }}
            onPointerDown={event => beginHandle(event, handle)} onKeyDown={event => keyHandle(event, handle)}
            onKeyUp={event => { if (event.key.startsWith('Arrow') && gesture.current?.kind === 'keyboard') { event.stopPropagation(); finish(); } }}
            onBlur={() => { if (gesture.current?.kind === 'keyboard') finish(); }} />;
        })}
        <text x={PAD} y={CURVE_H - 5} style={styles.axis}>Start</text><text x={W - PAD} y={CURVE_H - 5} textAnchor="end" style={styles.axis}>End</text>
      </svg>
      {custom && <div style={styles.fields}>{(['x1', 'y1', 'x2', 'y2'] as const).map(key => <CurveNumber key={`${start.id}-${key}`} label={key} value={handles[key]} disabled={layer.locked}
        begin={props.onBeginEdit} end={props.onEndEdit} change={value => props.onChangeKeyframe(start.id, { interpolation: 'bezier', bezier: { ...handles, [key]: constrainCurveHandle(key, value, handles[key]) } })} />)}</div>}
    </>}
  </section>;
}

function CurveNumber({ label, value, disabled, begin, change, end }: { label: keyof BezierHandles; value: number; disabled: boolean; begin: () => void; change: (value: number) => void; end: (cancel?: boolean) => void }) {
  const [draft, setDraft] = useState(fmt(value));
  const [focused, setFocused] = useState(false);
  const active = useRef(false);
  const original = useRef(value);
  return <label style={styles.numberLabel}>{label.toUpperCase()}
    <input aria-label={`Bezier ${label}`} type="number" step="0.01" min={label.startsWith('x') ? 0 : -10} max={label.startsWith('x') ? 1 : 10} disabled={disabled} value={focused ? draft : fmt(value)} style={styles.number}
      onFocus={() => { original.current = value; setDraft(fmt(value)); setFocused(true); active.current = true; begin(); }}
      onChange={event => { const raw = event.target.value; setDraft(raw); if (raw.trim() && Number.isFinite(Number(raw))) change(Number(raw)); }}
      onBlur={() => { setFocused(false); if (active.current) { active.current = false; end(); } }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
        if (event.key === 'Escape') { event.preventDefault(); if (active.current) { active.current = false; end(true); } setDraft(fmt(original.current)); event.currentTarget.blur(); }
      }} />
  </label>;
}

const styles: Record<string, CSSProperties> = {
  root: { minWidth: 0, marginTop: 16, font: '13px Inter, sans-serif', color: t.color.text },
  heading: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontWeight: 600 },
  metadata: { fontSize: 11, fontWeight: 400, fontVariantNumeric: 'tabular-nums', color: t.color.textMuted, marginLeft: 'auto', whiteSpace: 'nowrap' },
  help: { display: 'flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 24, borderRadius: 4, outlineColor: BLUE, cursor: 'help' },
  note: { fontSize: 12, fontWeight: 400, lineHeight: 1.5, color: t.color.textMuted, margin: '8px 0' },
  graph: { display: 'block', width: '100%', height: 'auto', background: t.color.field, border: `1px solid ${t.color.dividerSoft}`, borderRadius: 10, boxSizing: 'border-box', overflow: 'visible' },
  axis: { font: '9px Inter, sans-serif', fill: t.color.textMuted },
  segmentTitle: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 16, fontWeight: 600 },
  label: { display: 'flex', flexDirection: 'column', gap: 8, color: t.color.textSecondary, fontSize: 12, margin: '12px 0' },
  select: { width: '100%', minHeight: 36, border: '1px solid transparent', borderRadius: 8, background: t.color.field, padding: '0 10px', font: '13px Inter, sans-serif', color: t.color.text, outlineColor: BLUE },
  fields: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 },
  numberLabel: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, background: t.color.field, borderRadius: 8, color: t.color.textSecondary, fontSize: 11, padding: '0 10px', minHeight: 36 },
  number: { width: '100%', minWidth: 0, border: 0, background: 'transparent', color: t.color.text, font: '13px Inter, sans-serif', fontVariantNumeric: 'tabular-nums', padding: '6px 0', outlineColor: BLUE },
  emptySegment: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 4 },
};
