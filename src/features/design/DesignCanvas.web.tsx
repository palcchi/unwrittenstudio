import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { DesignLayer } from "../../domain/design/document";
import { pageLayers, sourceFrame } from "../../domain/design/pages";
import {
  layerState,
  localPoint,
  parentDelta,
  selectionRoots,
  worldBounds,
  worldMatrix,
  type Point,
} from "../../domain/design/geometry";
import type { CanvasProps } from "./DesignCanvas.types";
import { snapMove, snapResize, snapTargets, type SnapGuide, type SnapTarget, type ResizeHandle } from '../../domain/design/snapping';
import { layoutManagedAxes } from '../../domain/design/layout';

const blue = "#0D99FF";
const handles: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
type Bounds = { x: number; y: number; width: number; height: number };
type Gesture = {
  pointerId: number;
  mode: "pan" | "move" | "resize" | "marquee" | "draw";
  start: Point;
  pan: Point;
  layers: DesignLayer[];
  ids: string[];
  base: CanvasProps["doc"];
  handle?: ResizeHandle;
  parent?: DesignLayer;
  targets: SnapTarget[];
};
function fit(
  p: CanvasProps,
  element: HTMLDivElement | null,
  selection = false,
) {
  if (!element?.clientWidth || !element.clientHeight) return;
  const layers = pageLayers(p.doc, p.pageId).filter(
    (l) =>
      l.visible && (selection ? p.selectedIds.includes(l.id) : !l.parentId),
  );
  if (!layers.length) {
    p.setView(1, {
      x: -element.clientWidth / 2 + 80,
      y: -element.clientHeight / 2 + 80,
    });
    return;
  }
  const bounds = layers.map((l) => worldBounds(p.doc, l));
  const x = Math.min(...bounds.map((b) => b.x)),
    y = Math.min(...bounds.map((b) => b.y));
  const right = Math.max(...bounds.map((b) => b.x + b.width)),
    bottom = Math.max(...bounds.map((b) => b.y + b.height));
  const zoom = Math.max(
    0.02,
    Math.min(
      4,
      (element.clientWidth - 112) / Math.max(1, right - x),
      (element.clientHeight - 152) / Math.max(1, bottom - y),
    ),
  );
  p.setView(zoom, {
    x: (-(x + right) / 2) * zoom,
    y: (-(y + bottom) / 2) * zoom - 16,
  });
}
export function DesignCanvas(props: CanvasProps) {
  const root = useRef<HTMLDivElement>(null);
  const current = useRef(props);
  useLayoutEffect(() => {
    current.current = props;
  });
  const gesture = useRef<Gesture | null>(null);
  const [space, setSpace] = useState(false);
  const [marquee, setMarquee] = useState<Bounds | null>(null);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  function cancelGesture() {
    const cancelled = gesture.current;
    if (!cancelled) return;
    gesture.current = null;
    setMarquee(null);
    setGuides([]);
    const p = current.current;
    if (cancelled.mode === 'move' || cancelled.mode === 'resize') {
      p.change(cancelled.base);
      p.end();
    } else if (cancelled.mode === 'pan') p.setView(p.zoom, cancelled.pan);
    if (root.current?.hasPointerCapture(cancelled.pointerId)) root.current.releasePointerCapture(cancelled.pointerId);
  }
  const { doc, zoom: scale, pan, selectedIds, tool, pageId } = props;
  const layers = pageLayers(doc, pageId);
  const canvasLayers = layers.filter((l) => layerState(doc, l).visible);
  const [size, setSize] = useState({ width: 800, height: 600 });
  useEffect(() => {
    let measured = false;
    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
      if (
        !measured &&
        entry.contentRect.width > 0 &&
        entry.contentRect.height > 0
      ) {
        measured = true;
        if (current.current.initialFit !== false)
          fit(current.current, root.current);
      }
    });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (props.fitPageRequest) fit(current.current, root.current);
  }, [props.fitPageRequest]);
  useEffect(() => {
    if (props.fitSelectionRequest) fit(current.current, root.current, true);
  }, [props.fitSelectionRequest]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target as HTMLElement)?.isContentEditable
      )
        return;
      if (e.code === "Space") {
        if ((e.target as HTMLElement)?.closest?.('button, [role="button"], [role="tab"]')) return;
        e.preventDefault();
        setSpace(e.type === "keydown");
      }
      if (e.type !== "keydown") return;
      const p = current.current;
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyA") {
        e.preventDefault();
        p.select(
          pageLayers(p.doc, p.pageId)
            .filter((l) => !l.parentId && l.visible && !l.locked)
            .map((l) => l.id),
        );
      }
      if (e.shiftKey && ["Digit1", "Digit2"].includes(e.code)) {
        e.preventDefault();
        fit(p, root.current, e.code === "Digit2");
      }
    };
    const blur = () => { setSpace(false); cancelGesture(); };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", blur);
    };
  }, []);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = current.current;
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const cursor = {
          x: e.clientX - rect.left - rect.width / 2,
          y: e.clientY - rect.top - rect.height / 2,
        };
        const zoom = Math.max(
            0.02,
            Math.min(8, p.zoom * Math.exp(-e.deltaY * 0.01)),
          ),
          ratio = zoom / p.zoom;
        p.setView(zoom, {
          x: cursor.x - (cursor.x - p.pan.x) * ratio,
          y: cursor.y - (cursor.y - p.pan.y) * ratio,
        });
      } else
        p.setView(p.zoom, { x: p.pan.x - e.deltaX, y: p.pan.y - e.deltaY });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const origin = { x: size.width / 2 + pan.x, y: size.height / 2 + pan.y };
  const screenPoint = (e: { clientX: number; clientY: number }) => {
    const r = root.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const worldPoint = (p: Point) => ({
    x: (p.x - origin.x) / scale,
    y: (p.y - origin.y) / scale,
  });
  const isInside = (l: DesignLayer, p: Point) => {
    const q = localPoint(doc, l, p);
    return q.x >= 0 && q.x <= l.width && q.y >= 0 && q.y <= l.height;
  };
  function start(e: ReactPointerEvent, layer?: DesignLayer, handle?: ResizeHandle) {
    if ((e.button !== 0 && e.button !== 1) || editing) return;
    e.preventDefault();
    e.stopPropagation();
    root.current!.focus();
    root.current!.setPointerCapture(e.pointerId);
    const p = screenPoint(e),
      world = worldPoint(p);
    setGuides([]);
    let ids = selectedIds,
      mode: Gesture["mode"] = "marquee";
    if (space || tool === "hand" || e.button === 1) mode = "pan";
    else if (handle && layer && !layer.locked) mode = "resize";
    else if (tool !== "move" && tool !== "group" && tool !== "image")
      mode = "draw";
    else if (layer && !layer.locked) {
      mode = "move";
      ids = e.shiftKey
        ? selectedIds.includes(layer.id)
          ? selectedIds.filter((id) => id !== layer.id)
          : [...selectedIds, layer.id]
        : selectedIds.includes(layer.id)
          ? selectedIds
          : [layer.id];
      props.select(ids);
    } else {
      ids = e.shiftKey ? selectedIds : [];
      props.select(ids);
    }
    const parent =
      tool === "frame"
        ? undefined
        : [...layers]
            .reverse()
            .find(
              (l) =>
                l.type === "frame" &&
                l.visible &&
                !l.locked &&
                isInside(l, world),
            );
    const moving = handle && layer
      ? [layer]
      : selectionRoots(doc, ids).filter((l) => !layerState(doc, l).locked && !layoutManagedAxes(doc, l).position);
    gesture.current = {
      pointerId: e.pointerId,
      mode,
      start: mode === "pan" ? p : world,
      pan,
      layers: moving,
      ids,
      base: doc,
      handle,
      parent,
      targets: mode === 'move' || mode === 'resize' ? snapTargets(doc, pageId, moving.map(item => item.id)) : [],
    };
    if (mode === "move" || mode === "resize") props.begin();
  }
  function move(e: ReactPointerEvent) {
    const g = gesture.current;
    if (!g) return;
    const point = screenPoint(e),
      world = worldPoint(point),
      delta = { x: world.x - g.start.x, y: world.y - g.start.y };
    if (g.mode === "pan") {
      props.setView(props.zoom, {
        x: g.pan.x + point.x - g.start.x,
        y: g.pan.y + point.y - g.start.y,
      });
      return;
    }
    if (g.mode === "draw" || g.mode === "marquee") {
      setMarquee({
        x: Math.min(g.start.x, world.x),
        y: Math.min(g.start.y, world.y),
        width: Math.abs(delta.x),
        height: Math.abs(delta.y),
      });
      return;
    }
    const patches = new Map<string, Partial<DesignLayer>>();
    if (g.mode === 'move') {
      const snapped = snapMove(g.layers.map(layer => worldBounds(g.base, layer)), delta, g.targets, scale, !e.altKey);
      setGuides(snapped.guides);
      for (const layer of g.layers) {
        const local = parentDelta(g.base, layer, snapped.delta);
        patches.set(layer.id, { x: layer.x + local.x, y: layer.y + local.y });
      }
    } else if (g.mode === 'resize' && g.handle && g.layers[0]) {
      const snapped = snapResize(g.base, g.layers[0], g.handle, delta, g.targets, scale, !e.altKey);
      setGuides(snapped.guides);
      const { x, y, width, height } = snapped.layer;
      patches.set(snapped.layer.id, { x, y, width, height });
    }
    // Geometry is measured from pointer-down, but component override metadata
    // and derived layout updates from the previous preview must stay current.
    const live = current.current.doc;
    props.change({
      ...live,
      layers: live.layers.map((l) =>
        patches.has(l.id) ? { ...l, ...patches.get(l.id) } : l,
      ),
    });
  }
  function finish(e: ReactPointerEvent) {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    setGuides([]);
    if (root.current?.hasPointerCapture(e.pointerId))
      root.current.releasePointerCapture(e.pointerId);
    if (g.mode === "move" || g.mode === "resize") props.end();
    const end = worldPoint(screenPoint(e));
    if (
      g.mode === "marquee" &&
      Math.hypot(end.x - g.start.x, end.y - g.start.y) * scale > 3
    ) {
      const box = {
        x: Math.min(g.start.x, end.x),
        y: Math.min(g.start.y, end.y),
        width: Math.abs(end.x - g.start.x),
        height: Math.abs(end.y - g.start.y),
      };
      const ids = layers
        .filter((l) => !l.parentId && l.visible && !l.locked)
        .filter((l) => {
          const b = worldBounds(doc, l);
          return (
            b.x <= box.x + box.width &&
            b.y <= box.y + box.height &&
            b.x + b.width >= box.x &&
            b.y + b.height >= box.y
          );
        })
        .map((l) => l.id);
      props.select([...new Set([...g.ids, ...ids])]);
    }
    if (g.mode === "draw") {
      const a = g.parent ? localPoint(g.base, g.parent, g.start) : g.start,
        b = g.parent ? localPoint(g.base, g.parent, end) : end;
      const width = Math.abs(b.x - a.x),
        height = Math.abs(b.y - a.y);
      if (tool === "line") {
        const length = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
        props.create(
          "line",
          {
            x: (a.x + b.x - length) / 2,
            y: (a.y + b.y) / 2 - 1,
            width: length,
            height: 2,
            rotation: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
          },
          g.parent?.id ?? null,
        );
      } else
        props.create(
          tool as Parameters<CanvasProps["create"]>[0],
          width * scale > 3 && height * scale > 3
            ? { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width, height }
            : {
                x: a.x,
                y: a.y,
                width: tool === "text" ? 300 : tool === "frame" ? 400 : 160,
                height: tool === "text" ? 64 : tool === "frame" ? 300 : 120,
              },
          g.parent?.id ?? null,
        );
    }
    setMarquee(null);
  }
  function renderLayer(
    layer: DesignLayer,
    depth = 0,
    ancestorLocked = false,
  ): React.ReactNode {
    if (!layer.visible || depth > 50) return null;
    const locked = ancestorLocked || layer.locked;
    const frame = sourceFrame(doc, layer.id);
    const textScale = layer.renderAtFitScale && frame ? frame.width / 672 : 1;
    return (
      <div
        key={layer.id}
        aria-label={
          layer.type === "frame"
            ? `${layer.name} canvas`
            : `Canvas layer ${layer.name}`
        }
        data-layer-id={layer.id}
        onPointerDown={(e) => start(e, layer)}
        style={{
          position: "absolute",
          left: layer.x,
          top: layer.y,
          width: layer.width,
          height: layer.height,
          transform: `rotate(${layer.rotation}deg) scale(${layer.scaleX},${layer.scaleY})`,
          opacity: layer.opacity,
          borderRadius: layer.type === "ellipse" ? "50%" : layer.cornerRadius,
          background:
            layer.type === "text" || layer.type === "group"
              ? "transparent"
              : layer.fill,
          border: `${layer.strokeWidth}px solid ${layer.stroke}`,
          boxSizing: "border-box",
          boxShadow: layer.type === "frame" ? "0 0 0 1px #0002" : undefined,
          display: "flex",
          justifyContent: "center",
          flexDirection: "column",
          pointerEvents: locked ? "none" : "auto",
          overflow: layer.type === "frame" && layer.clip ? "hidden" : "visible",
        }}
      >
        {layer.type === "text" &&
          editing !== layer.id &&
          (layer.textRuns?.length
            ? layer.textRuns
            : [
                {
                  text: layer.text ?? "",
                  fontSize: layer.fontSize ?? 32,
                  fill: layer.fill,
                  fontWeight: layer.fontWeight,
                },
              ]
          ).map((run, i) => (
            <div
              key={i}
              style={{
                fontWeight: Number(run.fontWeight ?? 400),
                fontSize: run.fontSize * textScale,
                fontFamily: "Inter, sans-serif",
                color: run.fill,
                whiteSpace: "pre-wrap",
                lineHeight: 1.15,
                textAlign: layer.textAlign ?? "left",
              }}
            >
              {run.text}
            </div>
          ))}
        {layer.label && (
          <span
            style={{
              textAlign: "center",
              fontSize: (layer.labelFontSize ?? 16) * textScale,
              color: layer.labelFill ?? "#fff",
            }}
          >
            {layer.label}
          </span>
        )}
        {doc.layers
          .filter((l) => l.parentId === layer.id)
          .map((l) => renderLayer(l, depth + 1, locked))}
        {editing === layer.id && (
          <textarea
            autoFocus
            aria-label="Edit text on canvas"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (
                e.key === "Escape" ||
                (e.key === "Enter" && (e.ctrlKey || e.metaKey))
              )
                e.currentTarget.blur();
            }}
            onBlur={() => {
              props.change({
                ...doc,
                layers: doc.layers.map((l) =>
                  l.id === layer.id
                    ? {
                        ...l,
                        text: draft,
                        textRuns: l.textRuns?.map((r, i) =>
                          i === (l.textRuns!.length > 1 ? 1 : 0)
                            ? { ...r, text: draft }
                            : r,
                        ),
                      }
                    : l,
                ),
              });
              setEditing(null);
              props.end();
            }}
            style={{
              width: "100%",
              height: "100%",
              resize: "none",
              border: `1px solid ${blue}`,
              background: "transparent",
              color: layer.fill,
              font: `${(layer.fontSize ?? 32) * textScale}px Inter, sans-serif`,
              boxSizing: "border-box",
            }}
          />
        )}
      </div>
    );
  }
  const overlay = (layer: DesignLayer): CSSProperties => {
    const [a, b, c, d, x, y] = worldMatrix(doc, layer);
    return {
      position: "absolute",
      left: origin.x,
      top: origin.y,
      width: layer.width * scale,
      height: layer.height * scale,
      transform: `matrix(${a},${b},${c},${d},${x * scale},${y * scale})`,
      transformOrigin: "0 0",
    };
  };
  return (
    <div
      ref={root}
      tabIndex={-1}
      aria-label="Design canvas"
      data-zoom={scale}
      data-pan-x={pan.x}
      data-pan-y={pan.y}
      onDoubleClick={(e) => {
        if (tool !== "move" || editing || space) return;
        const point = worldPoint(screenPoint(e));
        const layer = [...canvasLayers]
          .reverse()
          .find(
            (l) =>
              l.type === "text" &&
              !layerState(doc, l).locked &&
              isInside(l, point),
          );
        if (layer) {
          props.select([layer.id]);
          props.begin();
          setEditing(layer.id);
          setDraft(layer.text ?? "");
        }
      }}
      onPointerDown={(e) => start(e)}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={cancelGesture}
      onLostPointerCapture={cancelGesture}
      onKeyDown={event => {
        if (event.key === 'Escape' && gesture.current) {
          event.preventDefault(); event.stopPropagation(); cancelGesture();
        }
      }}
      style={{
        flex: 1,
        width: "100%",
        minWidth: 0,
        minHeight: 0,
        position: "relative",
        overflow: "hidden",
        outline: "none",
        touchAction: "none",
        userSelect: "none",
        cursor:
          space || tool === "hand"
            ? "grab"
            : tool === "move"
              ? "default"
              : "crosshair",
      }}
    >
      <div
        data-canvas-stage="design"
        style={{
          position: "absolute",
          inset: 0,
          // The world plane must remain unbounded. A viewport-sized plane also
          // avoids a zero-size transformed containing block for clipped frames
          // when the camera crosses negative coordinates.
          overflow: "visible",
          transform: `translate(${origin.x}px, ${origin.y}px) scale(${scale})`,
          transformOrigin: "0 0",
        }}
      >
        {layers.filter((l) => !l.parentId).map((l) => renderLayer(l))}
      </div>
      {layers
        .filter((l) => l.type === "frame" && l.visible && !l.parentId)
        .map((layer) => (
          <div
            key={`title-${layer.id}`}
            style={{ ...overlay(layer), height: 0, pointerEvents: "none" }}
          >
            <button
              type="button"
              aria-label={`Select frame ${layer.name}`}
              onPointerDown={(e) => start(e, layer)}
              style={{
                position: "absolute",
                bottom: 6,
                left: 0,
                border: 0,
                padding: "2px 0",
                background: "transparent",
                color: selectedIds.includes(layer.id) ? "#007BE5" : "#777",
                font: "11px Inter, sans-serif",
                whiteSpace: "nowrap",
                pointerEvents: layer.locked ? "none" : "auto",
                cursor: "default",
              }}
            >
              {layer.name}
            </button>
          </div>
        ))}
      {layers
        .filter((l) => selectedIds.includes(l.id) && layerState(doc, l).visible)
        .map((layer) => (
          <div
            key={`selection-${layer.id}`}
            style={{
              ...overlay(layer),
              outline: `1px solid ${blue}`,
              pointerEvents: "none",
            }}
          >
            {!layerState(doc, layer).locked &&
              handles.filter(handle => {
                const managed = layoutManagedAxes(doc, layer);
                return !((managed.width && /[we]/.test(handle)) || (managed.height && /[ns]/.test(handle)));
              }).map((handle) => (
                <div
                  key={handle}
                  aria-label={`Resize ${handle} ${layer.name}`}
                  onPointerDown={(e) => start(e, layer, handle)}
                  style={{
                    position: "absolute",
                    left: handle.includes("w")
                      ? 0
                      : handle.includes("e")
                        ? "100%"
                        : "50%",
                    top: handle.includes("n")
                      ? 0
                      : handle.includes("s")
                        ? "100%"
                        : "50%",
                    width: 6,
                    height: 6,
                    background: "white",
                    border: `1px solid ${blue}`,
                    transform: "translate(-50%,-50%)",
                    pointerEvents: "auto",
                    cursor: `${handle}-resize`,
                  }}
                />
              ))}
            <span
              style={{
                position: "absolute",
                top: "100%",
                left: "50%",
                marginTop: 8,
                transform: "translateX(-50%)",
                background: blue,
                color: "white",
                borderRadius: 3,
                font: "10px Inter, sans-serif",
                padding: "3px 5px",
                whiteSpace: "nowrap",
              }}
            >
              {Math.round(layer.width)} × {Math.round(layer.height)}
            </span>
          </div>
        ))}
      {marquee && (
        <div
          style={{
            position: "absolute",
            left: origin.x + marquee.x * scale,
            top: origin.y + marquee.y * scale,
            width: marquee.width * scale,
            height: marquee.height * scale,
            border: `1px solid ${blue}`,
            background: "rgba(13,153,255,.08)",
            pointerEvents: "none",
          }}
        />
      )}
      {guides.length > 0 && <>
        <svg aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'hidden' }}>
          {guides.map((guide, index) => <line key={index} data-snap-guide={guide.axis}
            x1={origin.x + (guide.axis === 'x' ? guide.position : guide.from) * scale - (guide.axis === 'y' ? 6 : 0)}
            y1={origin.y + (guide.axis === 'y' ? guide.position : guide.from) * scale - (guide.axis === 'x' ? 6 : 0)}
            x2={origin.x + (guide.axis === 'x' ? guide.position : guide.to) * scale + (guide.axis === 'y' ? 6 : 0)}
            y2={origin.y + (guide.axis === 'y' ? guide.position : guide.to) * scale + (guide.axis === 'x' ? 6 : 0)}
            stroke="#E54897" strokeWidth={1} />)}
        </svg>
        <span style={{ position: 'absolute', left: 12, bottom: 10, pointerEvents: 'none', font: '11px Inter, sans-serif', color: '#777', background: '#fff', padding: '3px 5px' }}>Hold Alt to ignore snapping</span>
      </>}
      {!layers.length && (
        <div
          style={{
            position: "absolute",
            top: "42%",
            width: "100%",
            textAlign: "center",
            pointerEvents: "none",
            color: "#808080",
            font: "12px Inter, sans-serif",
          }}
        >
          Create a frame{" "}
          <kbd
            style={{
              margin: "0 4px",
              border: "1px solid #DDD",
              borderRadius: 3,
              padding: "2px 5px",
            }}
          >
            F
          </kbd>{" "}
          or draw anywhere on the canvas
        </div>
      )}
    </div>
  );
}
