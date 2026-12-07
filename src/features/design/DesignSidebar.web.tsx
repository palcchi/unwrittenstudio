import { useRef, useState, type CSSProperties, type DragEvent } from "react";
import { Icon, type IconName } from "../../theme/icons";
import type { DesignLayer } from "../../domain/design/document";
import { pageLayers } from "../../domain/design/pages";
import { tokens as t } from "../../theme/tokens";
import type { SidebarProps } from "./DesignSidebar.types";
import { layerState } from '../../domain/design/geometry';

const iconFor = (l: DesignLayer): IconName =>
  l.component ? "diamond" : l.type === 'group' ? 'group' : l.type === "frame"
    ? "frame"
    : l.type === "text"
      ? "text"
      : l.type === "ellipse"
        ? "ellipse"
        : l.type === "image"
          ? "image"
          : l.type === "line"
            ? "line"
            : "rect";
export function DesignSidebar(props: SidebarProps) {
  const [search, setSearch] = useState("");
  const [find, setFind] = useState(false);
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const [hovered, setHovered] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState("");
  const cancelled = useRef(false);
  const drag = useRef({ x: 0, width: 0 });
  const dragging = useRef<string[]>([]);
  const [dropTarget, setDropTarget] = useState<{ id: string; position: 'before' | 'after' | 'inside' } | null>(null);
  const dropPosition = (event: DragEvent<HTMLDivElement>, layer: DesignLayer) => {
    const box = event.currentTarget.getBoundingClientRect();
    const offset = (event.clientY - box.top) / box.height;
    return (layer.type === 'frame' || layer.type === 'group') && offset > 0.25 && offset < 0.75 ? 'inside' as const
      : offset < 0.5 ? 'before' as const : 'after' as const;
  };
  const layers = pageLayers(props.doc, props.pageId);
  const query = search.trim().toLowerCase();
  const matching = new Set(
    layers.filter((l) => l.name.toLowerCase().includes(query)).map((l) => l.id),
  );
  if (query)
    for (const layer of layers.filter((l) => matching.has(l.id))) {
      let parent = layers.find((l) => l.id === layer.parentId);
      const visited = new Set<string>();
      while (parent && !visited.has(parent.id)) {
        visited.add(parent.id);
        matching.add(parent.id);
        parent = layers.find((l) => l.id === parent!.parentId);
      }
    }
  const rows: { layer: DesignLayer; depth: number; children: boolean }[] = [];
  function visit(parent: string | null, depth: number) {
    if (depth > 50) return;
    for (const layer of [...layers]
      .reverse()
      .filter((l) => l.parentId === parent && (!query || matching.has(l.id)))) {
      rows.push({
        layer,
        depth,
        children: layers.some((l) => l.parentId === layer.id),
      });
      if (query || !collapsed.has(layer.id)) visit(layer.id, depth + 1);
    }
  }
  visit(null, 0);
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const rename = (id: string, name: string) => {
    cancelled.current = false;
    setRenaming(id);
    setName(name);
  };
  function renameInput(id: string, original: string, page = false) {
    return (
      <input
        autoFocus
        aria-label={page ? "Rename page" : "Rename layer"}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => {
          if (!cancelled.current && name.trim() && name.trim() !== original) {
            if (page) props.renamePage(id, name.trim());
            else props.update(id, { name: name.trim() });
          }
          setRenaming(null);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === "Escape") {
            cancelled.current = true;
            setRenaming(null);
          }
        }}
        style={{
          width: 0,
          flex: 1,
          minWidth: 0,
          font: "inherit",
          border: `1px solid ${t.color.accent}`,
          borderRadius: 5,
          padding: "4px 6px",
          outline: "none",
        }}
      />
    );
  }
  return (
    <aside
      aria-label="File navigation"
      className="design-sidebar"
      style={{
        position: props.narrow ? "absolute" : "relative",
        ...(props.narrow
          ? {
              bottom: 0,
              left: 0,
              right: 0,
              maxHeight: props.maxHeight,
              zIndex: 25,
              borderTop: `1px solid ${t.color.divider}`,
            }
          : { width: props.width, flexShrink: 0 }),
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
        overflow: "hidden",
        borderRight: `1px solid ${t.color.divider}`,
        borderRadius: 0,
        background: t.color.panel,
        font: "13px Inter, sans-serif",
        color: t.color.text,
      }}
    >
      <header
        style={{ padding: "8px 12px", minHeight: 52, boxSizing: "border-box", borderBottom: `1px solid ${t.color.dividerSoft}` }}
      >
        <div style={{ display: "flex", gap: 2, alignItems: "center" }}>
          <span style={{ flex: 1, fontWeight: 600 }}>Pages</span>
          <button
            type="button"
            aria-label="New page"
            title="New page"
            className="design-sidebar-icon"
            onClick={props.addPage}
            style={iconButton}
          >
            <Icon name="plus" size={18} />
          </button>
          <button
            type="button"
            title="Find layers"
            aria-label="Find layers"
            aria-pressed={find}
            className="design-sidebar-icon"
            onClick={() => {
              setFind(!find);
              setSearch("");
            }}
            style={{ ...iconButton, background: find ? t.color.field : 'transparent' }}
          >
            <Icon name="search" size={18} color={find ? t.color.text : t.color.textSecondary} />
          </button>
          {props.narrow && (
            <button
              type="button"
              aria-label="Close layers"
              title="Close layers"
              className="design-sidebar-icon"
              onClick={props.close}
              style={iconButton}
            >
              <Icon name="x" size={18} />
            </button>
          )}
        </div>
        {find && (
          <input
            autoFocus
            aria-label="Search layers"
            placeholder="Find layers…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: t.color.field,
              border: `1px solid ${t.color.dividerSoft}`,
              borderRadius: 8,
              padding: "8px 10px",
              marginTop: 8,
              font: "inherit",
              outlineColor: t.color.accent,
            }}
          />
        )}
      </header>
      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
        <>
            <div style={{ padding: "8px" }}>
              {props.doc.pages.map((page) => (
                <div
                  key={page.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    height: 34,
                    borderRadius: 8,
                    padding: "0 8px",
                    gap: 8,
                    background:
                      props.pageId === page.id ? t.color.field : "transparent",
                  }}
                >
                  <span
                    style={{ width: 16, display: "grid", placeItems: "center" }}
                  >
                    {props.pageId === page.id && (
                      <Icon name="check" size={12} />
                    )}
                  </span>
                  {renaming === page.id ? (
                    renameInput(page.id, page.name, true)
                  ) : (
                    <button
                      type="button"
                      aria-label={`Open page ${page.name}`}
                      title={page.name}
                      className="design-sidebar-name"
                      aria-current={
                        props.pageId === page.id ? "page" : undefined
                      }
                      onClick={() => props.openPage(page.id)}
                      onDoubleClick={() => rename(page.id, page.name)}
                      style={nameButton}
                    >
                      {page.name}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div
              style={{
                ...sectionTitle,
                borderTop: `1px solid ${t.color.dividerSoft}`,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              Layers
              <span style={{ color: t.color.textMuted, fontSize: 11, fontWeight: 400 }}>
                {rows.length || ""}
              </span>
            </div>
            {rows.map(({ layer, depth, children }) => {
              const selected = props.selectedIds.includes(layer.id),
                actionsVisible =
                  props.narrow ||
                  hovered === layer.id ||
                  selected ||
                  layer.locked ||
                  !layer.visible;
              return (
                <div
                  key={layer.id}
                  data-layer-row={layer.id}
                  data-drop-position={dropTarget?.id === layer.id ? dropTarget.position : undefined}
                  draggable={!renaming && !layerState(props.doc, layer).locked}
                  onDragStart={event => {
                    const ids = props.selectedIds.includes(layer.id) ? props.selectedIds : [layer.id];
                    if (ids.some(id => { const item = props.doc.layers.find(l => l.id === id); return !item || layerState(props.doc, item).locked; })) { event.preventDefault(); return; }
                    dragging.current = ids;
                    if (!props.selectedIds.includes(layer.id)) props.select(layer.id);
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('application/x-unwritten-layers', JSON.stringify(ids));
                  }}
                  onDragOver={event => {
                    if (!dragging.current.length) return;
                    const position = dropPosition(event, layer);
                    if (!props.canDrop(dragging.current, layer.id, position)) { setDropTarget(null); return; }
                    event.preventDefault(); event.dataTransfer.dropEffect = 'move';
                    setDropTarget({ id: layer.id, position });
                  }}
                  onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null); }}
                  onDrop={event => {
                    const ids = dragging.current, position = dropPosition(event, layer);
                    if (ids.length && props.canDrop(ids, layer.id, position)) {
                      event.preventDefault(); event.stopPropagation(); props.drop(ids, layer.id, position);
                      if (position === 'inside') setCollapsed(previous => { const next = new Set(previous); next.delete(layer.id); return next; });
                    }
                    dragging.current = []; setDropTarget(null);
                  }}
                  onDragEnd={() => { dragging.current = []; setDropTarget(null); }}
                  onMouseEnter={() => setHovered(layer.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(layer.id)}
                  onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHovered(null); }}
                  style={{
                    display: "flex",
                    position: 'relative',
                    alignItems: "center",
                    gap: 6,
                    height: props.narrow ? 40 : 34,
                    margin: "0 8px",
                    borderRadius: 7,
                    padding: `0 4px 0 ${4 + depth * 16}px`,
                    background: dropTarget?.id === layer.id && dropTarget.position === 'inside' ? t.color.accentSoft : selected
                      ? t.color.selected
                      : hovered === layer.id
                        ? t.color.hover
                        : "transparent",
                    boxSizing: "border-box",
                    opacity: layer.visible ? 1 : 0.5,
                    boxShadow: dropTarget?.id === layer.id ? dropTarget.position === 'inside' ? `inset 0 0 0 1px ${t.color.accent}`
                      : `inset 0 ${dropTarget.position === 'before' ? '2px' : '-2px'} ${t.color.accent}` : undefined,
                  }}
                >
                  {children ? (
                    <button
                      type="button"
                      aria-label={`${collapsed.has(layer.id) ? "Expand" : "Collapse"} ${layer.name}`}
                      aria-expanded={!collapsed.has(layer.id)}
                      title={`${collapsed.has(layer.id) ? "Expand" : "Collapse"} ${layer.name}`}
                      className="design-sidebar-icon"
                      onClick={() => toggle(layer.id)}
                      style={{ ...iconButton, width: 16, flexShrink: 0 }}
                    >
                      <Icon
                        name={collapsed.has(layer.id) ? "chevR" : "chevD"}
                        size={12}
                      />
                    </button>
                  ) : (
                    <span style={{ width: 16, flexShrink: 0 }} />
                  )}
                  <Icon
                    name={iconFor(layer)}
                    size={18}
                    color={layer.component ? "#8050C6" : selected ? t.color.text : t.color.textSecondary}
                  />
                  {renaming === layer.id ? (
                    renameInput(layer.id, layer.name)
                  ) : (
                    <button
                      type="button"
                      aria-label={`Select layer ${layer.name}`}
                      title={layer.name}
                      className="design-sidebar-name"
                      aria-pressed={selected}
                      onClick={(e) => props.select(layer.id, e.shiftKey)}
                      onDoubleClick={() => rename(layer.id, layer.name)}
                      style={{
                        ...nameButton,
                        fontWeight: layer.type === "frame" ? 500 : 400,
                      }}
                    >
                      {layer.name}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`${layer.visible ? "Hide" : "Show"} ${layer.name}`}
                    title={`${layer.visible ? "Hide" : "Show"} layer`}
                    className="design-sidebar-icon"
                    onFocus={() => setHovered(layer.id)}
                    onClick={() =>
                      props.update(layer.id, { visible: !layer.visible })
                    }
                    style={{
                      ...iconButton,
                      width: props.narrow ? 32 : 24,
                      height: props.narrow ? 32 : 24,
                      opacity: actionsVisible ? 1 : 0,
                    }}
                  >
                    <Icon name={layer.visible ? "eye" : "eyeOff"} size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`${layer.locked ? "Unlock" : "Lock"} ${layer.name}`}
                    title={`${layer.locked ? "Unlock" : "Lock"} layer`}
                    className="design-sidebar-icon"
                    onFocus={() => setHovered(layer.id)}
                    onClick={() =>
                      props.update(layer.id, { locked: !layer.locked })
                    }
                    style={{
                      ...iconButton,
                      width: props.narrow ? 32 : 24,
                      height: props.narrow ? 32 : 24,
                      opacity: actionsVisible ? 1 : 0,
                    }}
                  >
                    <Icon name={layer.locked ? "lock" : "unlock"} size={16} />
                  </button>
                </div>
              );
            })}
            {!rows.length && (
              <p style={{ padding: "4px 12px", color: t.color.textMuted, fontSize: 12, lineHeight: "18px" }}>
                {query
                  ? "No matching layers"
                  : "Create a frame, shape, or text"}
              </p>
            )}
        </>
      </div>
      {!props.narrow && (
        <div
          role="separator"
          tabIndex={0}
          aria-label="Resize sidebar"
          aria-valuemin={208}
          aria-valuemax={360}
          aria-valuenow={props.width}
          aria-orientation="vertical"
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              e.stopPropagation();
              props.resize(
                Math.max(
                  208,
                  Math.min(
                    360,
                    props.width + (e.key === "ArrowRight" ? 16 : -16),
                  ),
                ),
              );
            }
          }}
          onPointerDown={(e) => {
            e.preventDefault();
            drag.current = { x: e.clientX, width: props.width };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              props.resize(
                Math.max(
                  208,
                  Math.min(
                    360,
                    drag.current.width + e.clientX - drag.current.x,
                  ),
                ),
              );
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              e.currentTarget.releasePointerCapture(e.pointerId);
          }}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            width: 4,
            cursor: "col-resize",
            touchAction: "none",
          }}
        />
      )}
    </aside>
  );
}
const iconButton: CSSProperties = {
  border: 0,
  background: "transparent",
  padding: 0,
  width: 36,
  height: 36,
  display: "grid",
  placeItems: "center",
  cursor: "pointer",
  color: t.color.textSecondary,
  borderRadius: 8,
  flexShrink: 0,
};
const nameButton: CSSProperties = {
  flex: 1,
  alignSelf: "stretch",
  minWidth: 0,
  padding: 0,
  border: 0,
  background: "transparent",
  textAlign: "left",
  color: "inherit",
  font: "inherit",
  overflow: "hidden",
  whiteSpace: "nowrap",
  textOverflow: "ellipsis",
  cursor: "default",
};
const sectionTitle: CSSProperties = {
  padding: "12px 16px 8px",
  minHeight: 24,
  fontFamily: "Inter, sans-serif",
  fontWeight: 600,
  fontSize: 12,
};
