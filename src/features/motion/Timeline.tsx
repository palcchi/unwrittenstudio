import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { evaluateMotionLayer } from '../../domain/animation/evaluate';
import type { DesignLayer } from '../../domain/design/document';
import type { AnimatableProperty, Composition, Keyframe, MotionLayer } from '../../domain/motion/composition';
import { copyKeyframes, deleteKeyframes, keyframeRefKey, listKeyframes, pasteKeyframes, patchKeyframes, retimeKeyframes, selectedKeyframes, type KeyframeClipboard, type KeyframeRef } from '../../domain/timeline/keyframes';
import { formatTimecode } from '../../domain/timeline/time';
import { Icon } from '../../theme/icons';
import { tokens as t } from '../../theme/tokens';

type Props = {
  composition: Composition;
  time: number;
  selected: KeyframeRef[];
  selectedLayerId: string | null;
  selectedProp: AnimatableProperty;
  onSelection: (refs: KeyframeRef[]) => void;
  onLayerSelect: (layerId: string, property?: AnimatableProperty) => void;
  onTimeChange: (time: number) => void;
  onEdit: (next: Composition, phase: 'preview' | 'commit' | 'cancel') => void;
  snap: boolean;
  zoom: number;
  sources?: Map<string, DesignLayer>;
};

type Row = { layer: MotionLayer; property?: AnimatableProperty; keys: { ref: KeyframeRef; keyframe: Keyframe }[] };
type Point = { x: number; y: number };
type Gesture =
  | { type: 'scrub' }
  | { type: 'keys'; base: Composition; refs: KeyframeRef[]; anchor: KeyframeRef; startX: number; startTime: number; latest: Composition; previewed: boolean }
  | { type: 'marquee'; start: Point; seed: KeyframeRef[]; additive: boolean; row: Row; moved: boolean };

// Internal clipboard survives switching the active frame, without changing the
// user's system clipboard or adding temporary values to project backups.
let clipboard: KeyframeClipboard | null = null;
const rowHeight = 28, rulerHeight = 32, inset = 12;
const blue = t.color.accent;
const propertyLabel = (property: AnimatableProperty) => ({
  x: 'Position X', y: 'Position Y', scaleX: 'Scale X', scaleY: 'Scale Y', rotation: 'Rotation', opacity: 'Opacity',
  anchorX: 'Anchor X', anchorY: 'Anchor Y', z: 'Position Z', rotationX: 'Rotation X', rotationY: 'Rotation Y',
})[property];
const button: CSSProperties = { border: 0, background: 'transparent', color: 'inherit', font: 'inherit', padding: 0, cursor: 'pointer' };
const formatValue = (property: AnimatableProperty, value: number) => property === 'opacity' || property === 'scaleX' || property === 'scaleY'
  ? `${Math.round(value * 100)}%` : `${Math.round(value * 100) / 100}${property.startsWith('rotation') ? '°' : ''}`;

/** A shared scroll surface keeps property labels, rows, ruler, and playhead in
 * agreement. Document edits are previewed from the pointer-down snapshot and
 * committed once, so one complete drag is one undoable action. */
export function Timeline(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const current = useRef(props);
  useLayoutEffect(() => { current.current = props; });
  const gesture = useRef<Gesture | null>(null);
  const [width, setWidth] = useState(800);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [marquee, setMarquee] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [snapGuide, setSnapGuide] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const { composition: comp, selected, selectedLayerId, selectedProp, time, sources } = props;
  const labelWidth = width < 600 ? 138 : 220;
  const pixelsPerSecond = Math.max(12, 76 * props.zoom);
  const contentWidth = Math.max(240, Math.ceil(comp.duration * pixelsPerSecond) + inset * 2);
  const selectedIds = new Set(selected.map(keyframeRefKey));
  const rows = useMemo<Row[]>(() => [...comp.layers].reverse().flatMap(layer => {
    const keys = layer.properties.flatMap(track => track.keyframes.map(keyframe => ({
      ref: { layerId: layer.id, property: track.property, keyframeId: keyframe.id }, keyframe,
    })));
    const header: Row = { layer, keys: collapsed.has(layer.id) ? keys : [] };
    return [header, ...(collapsed.has(layer.id) ? [] : layer.properties.map(track => ({
      layer, property: track.property, keys: keys.filter(entry => entry.ref.property === track.property),
    })))];
  }), [comp.layers, collapsed]);
  const rowsRef = useRef(rows);
  useLayoutEffect(() => { rowsRef.current = rows; });

  useEffect(() => {
    if (!root.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const cancel = () => {
      const active = gesture.current;
      gesture.current = null;
      if (active?.type === 'keys' && active.previewed) current.current.onEdit(active.base, 'cancel');
      setMarquee(null); setSnapGuide(null);
    };
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      const active = gesture.current;
      gesture.current = null;
      if (active?.type === 'keys' && active.previewed) current.current.onEdit(active.base, 'cancel');
    };
  }, []);

  const point = (event: { clientX: number; clientY: number }): Point => {
    const element = scroller.current!;
    const bounds = element.getBoundingClientRect();
    return { x: event.clientX - bounds.left + element.scrollLeft - labelWidth, y: event.clientY - bounds.top + element.scrollTop - rulerHeight };
  };
  const timeAt = (x: number) => {
    const value = Math.max(0, Math.min(comp.duration, (x - inset) / pixelsPerSecond));
    return props.snap ? Math.min(comp.duration, Math.round(value * comp.frameRate) / comp.frameRate) : value;
  };
  function capture(event: PointerEvent) {
    event.preventDefault(); event.stopPropagation();
    root.current?.focus({ preventScroll: true });
    root.current?.setPointerCapture(event.pointerId);
  }
  function selectKeys(refs: KeyframeRef[]) {
    const primary = refs.at(-1);
    if (primary) props.onLayerSelect(primary.layerId, primary.property);
    props.onSelection(refs);
  }
  function beginKeyDrag(event: PointerEvent, refs: KeyframeRef[], primary: KeyframeRef, keyframe: Keyframe) {
    if (event.button !== 0) return;
    capture(event);
    const keys = new Set(refs.map(keyframeRefKey));
    let next: KeyframeRef[];
    if (event.shiftKey) {
      const allSelected = refs.every(ref => selectedIds.has(keyframeRefKey(ref)));
      next = allSelected ? selected.filter(ref => !keys.has(keyframeRefKey(ref)))
        : [...selected.filter(ref => !keys.has(keyframeRefKey(ref))), ...refs];
    } else next = refs.every(ref => selectedIds.has(keyframeRefKey(ref)))
      ? [...selected.filter(ref => !keys.has(keyframeRefKey(ref))), ...refs] : refs;
    selectKeys(next);
    props.onTimeChange(keyframe.time);
    if (!next.some(ref => keyframeRefKey(ref) === keyframeRefKey(primary)) || !selectedKeyframes(comp, [primary], true).length) return;
    gesture.current = { type: 'keys', base: comp, refs: next, anchor: primary, startX: point(event).x, startTime: keyframe.time, latest: comp, previewed: false };
  }
  function startLane(event: PointerEvent, row: Row) {
    if (event.button !== 0) return;
    capture(event);
    gesture.current = { type: 'marquee', start: point(event), seed: selected, additive: event.shiftKey, row, moved: false };
  }
  function cancelGesture() {
    const active = gesture.current;
    gesture.current = null;
    if (active?.type === 'keys' && active.previewed) props.onEdit(active.base, 'cancel');
    setMarquee(null); setSnapGuide(null);
  }
  function move(event: PointerEvent) {
    const active = gesture.current;
    if (!active || !scroller.current) return;
    const element = scroller.current, bounds = element.getBoundingClientRect();
    if (event.clientX > bounds.right - 24) element.scrollLeft += 12;
    else if (event.clientX < bounds.left + labelWidth + 24) element.scrollLeft -= 12;
    if (active.type === 'marquee') {
      if (event.clientY > bounds.bottom - 20) element.scrollTop += rowHeight / 2;
      else if (event.clientY < bounds.top + rulerHeight + 12) element.scrollTop -= rowHeight / 2;
    }
    const pos = point(event);
    if (active.type === 'scrub') { props.onTimeChange(timeAt(pos.x)); return; }
    if (active.type === 'keys') {
      let delta = (pos.x - active.startX) / pixelsPerSecond;
      let guide: number | null = null;
      if (props.snap) {
        const moving = new Set(active.refs.map(keyframeRefKey));
        const targets = [0, comp.duration, time, ...listKeyframes(active.base).filter(entry => !moving.has(keyframeRefKey(entry.ref))).map(entry => entry.keyframe.time)];
        const candidate = active.startTime + delta;
        const nearest = targets.reduce((best, target) => Math.abs(target - candidate) < Math.abs(best - candidate) ? target : best, targets[0]);
        if (Math.abs(nearest - candidate) * pixelsPerSecond <= 6) { delta = nearest - active.startTime; guide = nearest; }
      }
      const next = retimeKeyframes(active.base, active.refs, delta, props.snap, active.anchor);
      active.latest = next;
      if (next !== active.base || active.previewed) { active.previewed = true; props.onEdit(next, 'preview'); }
      setSnapGuide(guide);
      return;
    }
    if (Math.abs(pos.x - active.start.x) + Math.abs(pos.y - active.start.y) < 4 && !active.moved) return;
    active.moved = true;
    const box = { x: Math.min(pos.x, active.start.x), y: Math.min(pos.y, active.start.y), width: Math.abs(pos.x - active.start.x), height: Math.abs(pos.y - active.start.y) };
    setMarquee(box);
    const found = rowsRef.current.flatMap((row, index) => {
      const y = index * rowHeight + rowHeight / 2;
      if (y < box.y || y > box.y + box.height) return [];
      return row.keys.filter(entry => {
        const x = inset + entry.keyframe.time * pixelsPerSecond;
        return x >= box.x && x <= box.x + box.width;
      }).map(entry => entry.ref);
    });
    if (active.additive) {
      const foundIds = new Set(found.map(keyframeRefKey)), previousIds = new Set(active.seed.map(keyframeRefKey));
      selectKeys([...active.seed.filter(ref => !foundIds.has(keyframeRefKey(ref))), ...found.filter(ref => !previousIds.has(keyframeRefKey(ref)))]);
    } else selectKeys(found);
  }
  function finish(event: PointerEvent) {
    const active = gesture.current;
    gesture.current = null;
    if (active?.type === 'keys' && active.previewed) props.onEdit(active.latest, active.latest === active.base ? 'cancel' : 'commit');
    if (active?.type === 'marquee' && !active.moved) {
      props.onLayerSelect(active.row.layer.id, active.row.property);
      if (!active.additive) props.onSelection([]);
      props.onTimeChange(timeAt(point(event).x));
    }
    if (root.current?.hasPointerCapture(event.pointerId)) root.current.releasePointerCapture(event.pointerId);
    setMarquee(null); setSnapGuide(null);
  }
  function keyboard(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    // A pointer gesture owns its frozen document snapshot until release. Other
    // edit commands must not mutate it mid-drag and then be overwritten by the
    // pointer-up commit. Undo cancels the active gesture without consuming the
    // previous completed edit; Escape does the same.
    if (gesture.current) {
      if (key === 'escape' || (mod && key === 'z' && !event.shiftKey)) cancelGesture();
      if (['escape', 'delete', 'backspace', 'arrowleft', 'arrowright', 'home', 'end', 'f9', ' '].includes(key)
        || (mod && ['a', 'c', 'd', 'v', 'x', 'y', 'z'].includes(key))) {
        event.preventDefault(); event.stopPropagation(); return;
      }
    }
    // Let a focused button perform its normal keyboard action without also
    // triggering the workspace-wide Space playback shortcut.
    if ((key === ' ' || key === 'enter') && target.closest('button')) { event.stopPropagation(); return; }
    let handled = true;
    if (key === 'escape') { if (gesture.current) cancelGesture(); else props.onSelection([]); }
    else if (mod && key === 'a') selectKeys(listKeyframes(comp).map(entry => entry.ref));
    else if (mod && (key === 'c' || key === 'x')) {
      const copied = copyKeyframes(comp, selected);
      if (copied) { clipboard = copied; setAnnouncement(`Copied ${copied.entries.length} keyframes.`); }
      if (key === 'x' && copied) { props.onEdit(deleteKeyframes(comp, selected), 'commit'); props.onSelection([]); }
    } else if (mod && (key === 'v' || key === 'd')) {
      const copied = key === 'd' ? copyKeyframes(comp, selected) : clipboard;
      const pasted = pasteKeyframes(comp, copied, key === 'd' ? Math.min(...selectedKeyframes(comp, selected).map(entry => entry.keyframe.time)) + 1 / comp.frameRate : time, selectedLayerId, undefined, props.snap);
      if (pasted.composition !== comp) { props.onEdit(pasted.composition, 'commit'); selectKeys(pasted.selected); }
      setAnnouncement(pasted.reason ?? (pasted.selected.length ? `Pasted ${pasted.selected.length} keyframes.` : 'Copy keyframes before pasting.'));
    } else if ((key === 'delete' || key === 'backspace') && selected.length) {
      props.onEdit(deleteKeyframes(comp, selected), 'commit'); props.onSelection([]);
    } else if (key === 'arrowleft' || key === 'arrowright') {
      const delta = (key === 'arrowleft' ? -1 : 1) * (event.shiftKey ? 10 : 1) / comp.frameRate;
      if (event.altKey && selected.length) props.onEdit(retimeKeyframes(comp, selected, delta, false), 'commit');
      else props.onTimeChange(Math.max(0, Math.min(comp.duration, time + delta)));
    } else if (key === 'f9' && selected.length) props.onEdit(patchKeyframes(comp, selected, { interpolation: 'ease-in-out' }), 'commit');
    else handled = false;
    if (handled) { event.preventDefault(); event.stopPropagation(); }
  }

  const tickSeconds = pixelsPerSecond >= 120 ? 0.5 : pixelsPerSecond >= 45 ? 1 : Math.ceil(60 / pixelsPerSecond);
  const ticks = Array.from({ length: Math.floor(comp.duration / tickSeconds) + 1 }, (_, index) => index * tickSeconds);
  function marker(refs: KeyframeRef[], keyframe: Keyframe, layer: MotionLayer, property?: AnimatableProperty) {
    const primary = refs[0];
    const chosen = refs.some(ref => selectedIds.has(keyframeRefKey(ref)));
    const label = `${layer.name} ${property ? propertyLabel(property) : 'keys'} at ${formatTimecode(keyframe.time, comp.frameRate)}`;
    return <button key={refs.map(keyframeRefKey).join('|')} type="button" aria-label={label} aria-pressed={chosen} aria-disabled={layer.locked}
      data-keyframe-id={primary.keyframeId} data-motion-layer-id={layer.id} data-property={primary.property} data-keyframe-time={keyframe.time}
      title={`${label} · ${formatValue(primary.property, keyframe.value)}${layer.locked ? ' · Locked' : ' · Shift-click to select multiple; drag to move'}`}
      onPointerDown={event => beginKeyDrag(event, refs, primary, keyframe)}
      onClick={event => { if (event.detail === 0) { selectKeys(event.shiftKey ? [...selected.filter(ref => !refs.some(item => keyframeRefKey(item) === keyframeRefKey(ref))), ...refs] : refs); props.onTimeChange(keyframe.time); } }}
      style={{ ...button, position: 'absolute', left: inset + keyframe.time * pixelsPerSecond, top: '50%', transform: 'translate(-50%,-50%)', width: 20, height: 26, display: 'grid', placeItems: 'center', cursor: layer.locked ? 'default' : 'ew-resize', zIndex: chosen ? 5 : 4 }}>
      <span style={{ display: 'block', width: chosen ? 10 : 8, height: chosen ? 10 : 8, transform: 'rotate(45deg)', background: chosen ? blue : layer.locked ? '#B0B0B5' : t.color.keyframe, border: `1px solid ${chosen ? '#FFFFFF' : 'transparent'}`, borderRadius: keyframe.interpolation === 'hold' ? 0 : 1 }} />
    </button>;
  }
  return <div ref={root} tabIndex={0} role="region" aria-label="Timeline tracks" data-timeline-editor="true"
    onKeyDown={keyboard} onPointerMove={move} onPointerUp={finish} onPointerCancel={cancelGesture} onLostPointerCapture={() => { if (gesture.current) cancelGesture(); }}
    style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 80, minWidth: 0, font: '12px Inter, sans-serif', color: t.color.text, outlineOffset: -2, outlineColor: t.color.accent }}>
    <span role="status" aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>{announcement}</span>
    <div ref={scroller} style={{ overflow: 'auto', flex: 1, minHeight: 0, minWidth: 0, position: 'relative', overscrollBehavior: 'contain' }}>
      <div style={{ minWidth: labelWidth + contentWidth, width: labelWidth + contentWidth, minHeight: '100%', position: 'relative' }}>
        <div style={{ display: 'flex', height: rulerHeight, position: 'sticky', top: 0, zIndex: 7, background: t.color.field, borderBottom: `1px solid ${t.color.divider}`, boxSizing: 'border-box' }}>
          <div title="Shift-click or drag a box to select keys. Alt/Option + arrows moves selected keys; Delete removes them; Ctrl/Cmd+C and V copies/pastes." style={{ position: 'sticky', left: 0, width: labelWidth, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '0 12px', boxSizing: 'border-box', background: t.color.field, borderRight: `1px solid ${t.color.divider}`, zIndex: 8, color: t.color.textSecondary, fontSize: 12 }}>
            Layers {selected.length > 0 && <span aria-label="Selected keyframe count" style={{ color: t.color.accentText, whiteSpace: 'nowrap', fontSize: 11 }}>{selected.length} selected</span>}
          </div>
          <div role="slider" tabIndex={0} aria-label="Scrub timeline" aria-valuemin={0} aria-valuemax={comp.duration} aria-valuenow={time} aria-valuetext={formatTimecode(time, comp.frameRate)}
            onPointerDown={event => { if (event.button !== 0) return; capture(event); gesture.current = { type: 'scrub' }; props.onTimeChange(timeAt(point(event).x)); }}
            style={{ position: 'relative', width: contentWidth, flexShrink: 0, cursor: 'ew-resize', touchAction: 'none' }}>
            {ticks.map(tick => <span key={tick} style={{ position: 'absolute', left: inset + tick * pixelsPerSecond, top: 0, height: '100%', borderLeft: `1px solid ${t.color.divider}`, padding: '8px 0 0 5px', boxSizing: 'border-box', fontSize: 11, fontVariantNumeric: 'tabular-nums', color: t.color.textSecondary, pointerEvents: 'none' }}>{formatTimecode(tick, comp.frameRate).slice(0, -3)}</span>)}
            <span style={{ position: 'absolute', left: Math.max(32, Math.min(contentWidth - 32, inset + time * pixelsPerSecond)), top: 4, transform: 'translateX(-50%)', padding: '3px 5px', background: blue, color: '#FFFFFF', borderRadius: 5, fontSize: 11, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', pointerEvents: 'none' }}>{formatTimecode(time, comp.frameRate)}</span>
          </div>
        </div>
        {rows.map((row, index) => {
          const { layer, property } = row;
          const active = layer.id === selectedLayerId && (!property || property === selectedProp);
          const source = sources?.get(layer.sourceLayerId);
          const value = property ? evaluateMotionLayer(layer, source ?? null, time, comp.camera.fov)[property] : undefined;
          const background = active ? t.color.accentSoft : property ? t.color.panel : '#F8F8F9';
          const grouped = new Map<number, typeof row.keys>();
          if (!property) for (const entry of row.keys) grouped.set(entry.keyframe.time, [...(grouped.get(entry.keyframe.time) ?? []), entry]);
          return <div key={`${layer.id}-${property ?? 'layer'}`} data-timeline-row={property ?? 'layer'} data-motion-layer-id={layer.id}
            style={{ display: 'flex', height: rowHeight, borderBottom: `1px solid ${t.color.dividerSoft}`, boxSizing: 'border-box' }}>
            <div style={{ position: 'sticky', left: 0, width: labelWidth, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', boxSizing: 'border-box', background, borderRight: `1px solid ${t.color.divider}`, zIndex: 6 }}>
              {!property && layer.properties.length > 0 ? <button type="button" aria-label={`${collapsed.has(layer.id) ? 'Expand' : 'Collapse'} ${layer.name} tracks`} aria-expanded={!collapsed.has(layer.id)}
                onClick={() => setCollapsed(previous => { const next = new Set(previous); if (next.has(layer.id)) next.delete(layer.id); else next.add(layer.id); return next; })}
                style={{ ...button, width: 16, height: 24, display: 'grid', placeItems: 'center', flexShrink: 0, color: t.color.textMuted }}><Icon name={collapsed.has(layer.id) ? 'chevR' : 'chevD'} size={12} color="currentColor" /></button> : <span style={{ width: property ? 26 : 16, flexShrink: 0 }} />}
              <button type="button" aria-label={`Select ${layer.name}${property ? ` ${propertyLabel(property)}` : ''} in timeline`}
                onClick={() => { props.onLayerSelect(layer.id, property); props.onSelection([]); }}
                style={{ ...button, flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: property ? 400 : 600, color: layer.orphaned ? '#B45309' : 'inherit' }}>
                {property ? propertyLabel(property) : layer.name}{!property && layer.orphaned ? ' · unlinked' : ''}
              </button>
              {property && typeof value === 'number' && <span style={{ fontSize: 11, color: t.color.textSecondary, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{formatValue(property, value)}</span>}
              {!property && layer.locked && <span aria-label={`${layer.name} locked`} title="Locked" style={{ display: 'flex', color: t.color.textMuted }}><Icon name="lock" size={12} color="currentColor" /></span>}
              {!property && !layer.properties.length && !layer.locked && <span title="Static layer" aria-label="Static layer" style={{ display: 'flex', color: t.color.textMuted }}><Icon name="diamond" size={12} color="currentColor" /></span>}
            </div>
            <div aria-label={`Timeline lane ${layer.name}${property ? ` ${propertyLabel(property)}` : ''}`} data-timeline-lane="true" data-row-index={index}
              onPointerDown={event => startLane(event, row)}
              style={{ position: 'relative', width: contentWidth, flexShrink: 0, background: active ? '#F6F9FD' : property ? t.color.panel : '#F8F8F9', touchAction: 'none', cursor: 'crosshair' }}>
              {property ? row.keys.map(entry => marker([entry.ref], entry.keyframe, layer, property))
                : [...grouped.values()].map(entries => marker(entries.map(entry => entry.ref), entries[0].keyframe, layer))}
            </div>
          </div>;
        })}
        {rows.length === 0 && <div style={{ padding: 16, color: t.color.textMuted }}>No animatable layers</div>}
        <div aria-hidden="true" style={{ position: 'absolute', left: labelWidth + inset + time * pixelsPerSecond, top: rulerHeight, bottom: 0, width: 1, background: blue, pointerEvents: 'none', zIndex: 3 }} />
        {snapGuide !== null && <div aria-hidden="true" style={{ position: 'absolute', left: labelWidth + inset + snapGuide * pixelsPerSecond, top: rulerHeight, bottom: 0, borderLeft: '1px dashed #007BE5', pointerEvents: 'none', zIndex: 3 }} />}
        {marquee && <div aria-hidden="true" style={{ position: 'absolute', left: labelWidth + marquee.x, top: rulerHeight + marquee.y, width: marquee.width, height: marquee.height, border: `1px solid ${blue}`, background: '#0D99FF12', pointerEvents: 'none', zIndex: 4 }} />}
      </div>
    </div>
  </div>;
}
