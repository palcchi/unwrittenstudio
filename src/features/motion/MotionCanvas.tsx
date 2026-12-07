import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { evaluateCompositionAtTime } from '../../domain/animation/evaluate';
import type { DesignDocument, DesignLayer } from '../../domain/design/document';
import { layerState, worldBounds } from '../../domain/design/geometry';
import { pageLayers, sourceFrame } from '../../domain/design/pages';
import { layerTextRuns } from '../../domain/design/text';
import type { Composition } from '../../domain/motion/composition';
import type { CanvasView } from '../editor/session';
import { EditorToolbar, ToolbarButton, ToolbarDivider, WorkspaceModeSwitch } from '../editor/EditorToolbar';

type Props = {
  doc: DesignDocument;
  pageId: string;
  composition: Composition;
  time: number;
  selectedLayerId: string | null;
  view: CanvasView;
  initialFit: boolean;
  fitPageRequest: number;
  fitFrameRequest: number;
  showSafe: boolean;
  onViewChange: (view: CanvasView) => void;
  onFrameSelect: (frameId: string, sourceLayerId?: string) => void;
  onLayerSelect: (motionLayerId: string | null) => void;
  onDesign: () => void;
  onTogglePlayback: () => void;
};

const blue = '#0D99FF';
const controlStyle: CSSProperties = {
  border: 'none', background: 'transparent', color: '#333', minHeight: 28,
  padding: '0 8px', font: '12px Inter, sans-serif', cursor: 'pointer', borderRadius: 2,
};

/** A page viewport, not a scaled isolated composition preview. Only the selected
 * frame is animated; all surrounding Design frames keep their page positions. */
export function MotionCanvas(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const current = useRef(props);
  useLayoutEffect(() => { current.current = props; });
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hand, setHand] = useState(false);
  const [space, setSpace] = useState(false);
  const spaceGesture = useRef({ down: false, moved: false });
  const suppressLabelClick = useRef(false);
  const [panning, setPanning] = useState(false);
  const drag = useRef<{ x: number; y: number; pan: CanvasView['pan'] } | null>(null);
  const { doc, pageId, composition, time, selectedLayerId, view } = props;
  const layers = pageLayers(doc, pageId);
  const frames = layers.filter(layer => layer.type === 'frame' && layerState(doc, layer).visible);
  const sources = useMemo(() => new Map(doc.layers.map(layer => [layer.id, layer])), [doc.layers]);
  const evaluated = useMemo(() => evaluateCompositionAtTime(composition, sources, time), [composition, sources, time]);
  const animated = new Map(evaluated.map(layer => [layer.motion.sourceLayerId, layer]));
  const tracked = new Map(composition.layers.filter(layer => !layer.orphaned).map(layer => [layer.sourceLayerId, layer]));
  const origin = { x: size.width / 2 + view.pan.x, y: size.height / 2 + view.pan.y };

  function fit(activeOnly: boolean) {
    const p = current.current;
    const el = root.current;
    if (!el?.clientWidth || !el.clientHeight) return;
    const candidates = pageLayers(p.doc, p.pageId).filter(layer => layer.type === 'frame' && layerState(p.doc, layer).visible && (!activeOnly || layer.id === p.composition.sourceFrameId));
    if (!candidates.length) return;
    const bounds = candidates.map(layer => worldBounds(p.doc, layer));
    const x = Math.min(...bounds.map(b => b.x)), y = Math.min(...bounds.map(b => b.y));
    const right = Math.max(...bounds.map(b => b.x + b.width)), bottom = Math.max(...bounds.map(b => b.y + b.height));
    const zoom = Math.max(0.02, Math.min(4, (el.clientWidth - 96) / Math.max(1, right - x), (el.clientHeight - 112) / Math.max(1, bottom - y)));
    p.onViewChange({ zoom, pan: { x: -(x + right) / 2 * zoom, y: -(y + bottom) / 2 * zoom - 8 } });
  }

  useEffect(() => {
    let measured = false;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
      if (!measured && entry.contentRect.width > 0 && entry.contentRect.height > 0) {
        measured = true;
        if (current.current.initialFit) fit(false);
      }
    });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { if (props.fitPageRequest) fit(false); }, [props.fitPageRequest]);
  useEffect(() => { if (props.fitFrameRequest) fit(true); }, [props.fitFrameRequest]);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = current.current;
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const cursor = { x: e.clientX - rect.left - rect.width / 2, y: e.clientY - rect.top - rect.height / 2 };
        const zoom = Math.max(0.02, Math.min(8, p.view.zoom * Math.exp(-e.deltaY * 0.01)));
        const ratio = zoom / p.view.zoom;
        p.onViewChange({ zoom, pan: { x: cursor.x - (cursor.x - p.view.pan.x) * ratio, y: cursor.y - (cursor.y - p.view.pan.y) * ratio } });
      } else p.onViewChange({ ...p.view, pan: { x: p.view.pan.x - e.deltaX, y: p.view.pan.y - e.deltaY } });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  function startPan(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    e.stopPropagation();
    root.current?.focus();
    root.current?.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, pan: { ...view.pan } };
    suppressLabelClick.current = true;
    setPanning(true);
  }
  function select(e: PointerEvent, frameId: string, layer?: DesignLayer) {
    if (hand || spaceGesture.current.down || e.button === 1) { startPan(e); return; }
    if (e.button !== 0) return;
    e.stopPropagation();
    root.current?.focus();
    if (frameId !== composition.sourceFrameId) props.onFrameSelect(frameId, layer?.id);
    else props.onLayerSelect(layer ? tracked.get(layer.id)?.id ?? null : null);
  }
  function renderLayer(layer: DesignLayer, frame?: DesignLayer, active = false, depth = 0): React.ReactNode {
    if (!layer.visible || depth > 50) return null;
    const owner = layer.type === 'frame' ? layer : frame;
    const insideActive = layer.type === 'frame' ? layer.id === composition.sourceFrameId : active;
    const motion = active ? tracked.get(layer.id) : undefined;
    const value = motion ? animated.get(layer.id) : undefined;
    if (motion && !value) return null;
    const textScale = layer.renderAtFitScale && owner ? owner.width / 672 : 1;
    const selected = !!value && value.motion.id === selectedLayerId;
    const isFrame = layer.type === 'frame';
    const transform = value
      ? `matrix(${value.matrix.join(',')}) perspective(900px) rotateX(${value.rotationX}deg) rotateY(${value.rotationY}deg)`
      : `translate(${layer.x}px,${layer.y}px) rotate(${layer.rotation}deg) scale(${layer.scaleX},${layer.scaleY})`;
    const children = doc.layers.filter(child => child.parentId === layer.id);
    // Evaluated Z ordering is kept for direct animated children; static content
    // remains at its source stacking position when no depth is applied.
    if (insideActive) children.sort((a, b) => (animated.get(a.id)?.z ?? 0) - (animated.get(b.id)?.z ?? 0));
    return (
      <div key={layer.id}
        aria-label={isFrame ? `${layer.name} motion frame` : `Select ${layer.name} in preview`}
        data-frame-id={isFrame ? layer.id : undefined}
        data-active-frame={isFrame ? String(insideActive) : undefined}
        data-source-layer-id={layer.id}
        data-selected={String(selected)}
        onPointerDown={e => owner ? select(e, owner.id, isFrame ? undefined : layer) : startPan(e)}
        style={{
          position: 'absolute', left: 0, top: 0, width: layer.width, height: layer.height,
          transform, transformOrigin: value ? '0 0' : `${layer.width / 2}px ${layer.height / 2}px`,
          opacity: value?.opacity ?? layer.opacity,
          borderRadius: layer.type === 'ellipse' ? '50%' : layer.cornerRadius,
          background: layer.type === 'text' || layer.type === 'group' ? 'transparent' : value?.motion.fillOverride ?? layer.fill,
          border: `${layer.strokeWidth}px solid ${layer.stroke}`, boxSizing: 'border-box',
          boxShadow: isFrame ? `0 0 0 ${1 / view.zoom}px ${insideActive ? blue : '#D6D6D6'}` : undefined,
          outline: selected ? `${1 / view.zoom}px solid ${blue}` : undefined,
          display: 'flex', flexDirection: 'column', justifyContent: 'center',
          overflow: isFrame && layer.clip ? 'hidden' : 'visible', cursor: hand || space ? 'grab' : 'default',
        }}>
        {layer.type === 'text' && layerTextRuns(layer, value?.motion.textOverride).map((run, index) => <div key={index} style={{ fontFamily: 'Inter, sans-serif', fontSize: run.fontSize * textScale, fontWeight: Number(run.fontWeight ?? 400), lineHeight: 1.15, color: value?.motion.fillOverride ?? run.fill, whiteSpace: 'pre-wrap', textAlign: layer.textAlign ?? 'left', pointerEvents: 'none' }}>{run.text}</div>)}
        {layer.label && <span style={{ textAlign: 'center', fontSize: (layer.labelFontSize ?? 16) * textScale, color: layer.labelFill ?? '#fff', pointerEvents: 'none' }}>{layer.label}</span>}
        {children.map(child => renderLayer(child, owner, insideActive, depth + 1))}
        {isFrame && insideActive && props.showSafe && <div style={{ position: 'absolute', inset: '5%', border: `${1 / view.zoom}px dashed #999`, pointerEvents: 'none' }} />}
      </div>
    );
  }

  const zoomBy = (factor: number) => {
    const zoom = Math.max(0.02, Math.min(8, view.zoom * factor));
    const ratio = zoom / view.zoom;
    props.onViewChange({ zoom, pan: { x: view.pan.x * ratio, y: view.pan.y * ratio } });
  };
  return (
    <div ref={root} aria-label="Motion canvas" tabIndex={0}
      data-zoom={view.zoom} data-pan-x={view.pan.x} data-pan-y={view.pan.y}
      onPointerDown={startPan}
      onPointerMove={e => {
        if (!drag.current) return;
        if (spaceGesture.current.down && Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) > 3) spaceGesture.current.moved = true;
        props.onViewChange({ ...view, pan: { x: drag.current.pan.x + e.clientX - drag.current.x, y: drag.current.pan.y + e.clientY - drag.current.y } });
      }}
      onPointerUp={e => { drag.current = null; setPanning(false); if (root.current?.hasPointerCapture(e.pointerId)) root.current.releasePointerCapture(e.pointerId); }}
      onPointerCancel={() => { drag.current = null; setPanning(false); }}
      onKeyDown={e => {
        if (e.target instanceof HTMLButtonElement) return;
        if (e.code === 'Space') {
          e.preventDefault(); e.stopPropagation();
          if (!spaceGesture.current.down) { spaceGesture.current = { down: true, moved: false }; setSpace(true); }
        }
        else if (e.key.toLowerCase() === 'h') { setHand(true); e.preventDefault(); }
        else if (e.key.toLowerCase() === 'v') { setHand(false); e.preventDefault(); }
        else if (e.shiftKey && e.code === 'Digit1') { fit(false); e.preventDefault(); }
        else if (e.shiftKey && e.code === 'Digit2') { fit(true); e.preventDefault(); }
      }}
      onKeyUp={e => {
        if (e.code !== 'Space' || !spaceGesture.current.down) return;
        e.preventDefault(); e.stopPropagation();
        const play = !spaceGesture.current.moved;
        spaceGesture.current = { down: false, moved: false }; setSpace(false);
        if (play) props.onTogglePlayback();
      }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) { spaceGesture.current = { down: false, moved: false }; setSpace(false); } }}
      style={{ flex: 1, position: 'relative', minWidth: 0, minHeight: 0, overflow: 'hidden', background: doc.pages.find(page => page.id === pageId)?.background ?? '#FFFFFF', outline: 'none', touchAction: 'none', userSelect: 'none', cursor: panning ? 'grabbing' : hand || space ? 'grab' : 'default' }}>
      <div data-motion-world="true" style={{ position: 'absolute', left: 0, top: 0, width: size.width, height: size.height, transformOrigin: '0 0', transform: `translate(${origin.x}px,${origin.y}px) scale(${view.zoom})`, overflow: 'visible', pointerEvents: 'none' }}>
        <div style={{ pointerEvents: 'auto' }}>{layers.filter(layer => !layer.parentId).map(layer => renderLayer(layer, sourceFrame(doc, layer.id)))}</div>
      </div>
      {frames.map(frame => {
        const b = worldBounds(doc, frame);
        const active = frame.id === composition.sourceFrameId;
        return <button key={frame.id} type="button" aria-label={`Edit motion for ${frame.name}`} aria-pressed={active}
          onPointerDown={e => { if (hand || spaceGesture.current.down || e.button === 1) startPan(e); else { suppressLabelClick.current = false; e.stopPropagation(); } }}
          onClick={() => { if (!hand && !suppressLabelClick.current && !spaceGesture.current.down) props.onFrameSelect(frame.id); }}
          style={{ ...controlStyle, position: 'absolute', left: origin.x + b.x * view.zoom, top: origin.y + b.y * view.zoom - 26, maxWidth: Math.max(100, b.width * view.zoom), padding: 0, minHeight: 22, color: active ? blue : '#737373', fontWeight: active ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'left' }}>
          {frame.name}{active ? ' · Motion' : ''}
        </button>;
      })}
      <div onPointerDown={e => e.stopPropagation()} style={{ position: 'absolute', left: '50%', bottom: 12, transform: 'translateX(-50%)', width: 'max-content', maxWidth: 'calc(100% - 24px)' }}>
        <EditorToolbar label="Motion tools">
          <WorkspaceModeSwitch mode="Motion" onSwitch={props.onDesign} />
          <ToolbarDivider />
          <ToolbarButton label="Select" icon="move" title="Select (V)" selected={!hand} onClick={() => setHand(false)} />
          <ToolbarButton label="Pan canvas" icon="hand" title="Pan canvas (H or Space + drag)" selected={hand} onClick={() => setHand(true)} />
          <ToolbarButton label="Fit all frames" icon="fitPage" title="Fit all frames (Shift+1)" onClick={() => fit(false)} />
          <ToolbarButton label="Fit active frame" icon="fitFrame" title="Fit active frame (Shift+2)" onClick={() => fit(true)} />
          <ToolbarDivider />
          <ToolbarButton label="Zoom preview out" icon="minus" title={`Zoom out · ${Math.round(view.zoom * 100)}%`} onClick={() => zoomBy(1 / 1.2)} />
          <ToolbarButton label="Zoom preview in" icon="plus" title={`Zoom in · ${Math.round(view.zoom * 100)}%`} onClick={() => zoomBy(1.2)} />
        </EditorToolbar>
      </div>
    </div>
  );
}
