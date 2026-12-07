import { useRef, useState, type CSSProperties } from "react";
import { Icon, type IconName } from "../../theme/icons";
import type { DesignLayer } from "../../domain/design/document";
import { pageLayers } from "../../domain/design/pages";
import { tokens as t } from "../../theme/tokens";
import type { SidebarProps } from "./DesignSidebar.types";

const iconFor = (l: DesignLayer): IconName =>
  l.type === "frame"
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
          border: "1px solid #0D99FF",
          borderRadius: 3,
          padding: "3px 4px",
          outline: "none",
        }}
      />
    );
  }
  return (
    <aside
      aria-label="File navigation"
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
        font: "12px Inter, sans-serif",
        color: "#262626",
      }}
    >
      <header
        style={{ padding: "6px 12px", borderBottom: `1px solid ${t.color.dividerSoft}` }}
      >
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ flex: 1, fontWeight: 600 }}>Pages</span>
          <button
            type="button"
            aria-label="New page"
            title="New page"
            onClick={props.addPage}
            style={iconButton}
          >
            <Icon name="plus" size={14} />
          </button>
          <button
            type="button"
            title="Find layers"
            aria-label="Find layers"
            onClick={() => {
              setFind(!find);
              setSearch("");
            }}
            style={iconButton}
          >
            <Icon name="search" size={15} />
          </button>
          {props.narrow && (
            <button
              type="button"
              aria-label="Close layers"
              onClick={props.close}
              style={iconButton}
            >
              <Icon name="x" size={15} />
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
              background: "#F5F5F5",
              border: "1px solid #DDD",
              borderRadius: 3,
              padding: "6px 8px",
              marginTop: 8,
              font: "inherit",
              outlineColor: "#0D99FF",
            }}
          />
        )}
      </header>
      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
        <>
            <div style={{ padding: "6px 8px" }}>
              {props.doc.pages.map((page) => (
                <div
                  key={page.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    height: 28,
                    borderRadius: 4,
                    padding: "0 8px",
                    gap: 8,
                    background:
                      props.pageId === page.id ? "#F0F0F0" : "transparent",
                  }}
                >
                  <span
                    style={{ width: 14, display: "grid", placeItems: "center" }}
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
                borderTop: "1px solid #E6E6E6",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              Layers
              <span style={{ color: "#999", fontSize: 10, fontWeight: 400 }}>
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
                  onMouseEnter={() => setHovered(layer.id)}
                  onMouseLeave={() => setHovered(null)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    height: props.narrow ? 38 : 28,
                    padding: `0 8px 0 ${4 + depth * 16}px`,
                    background: selected
                      ? "#E5F4FF"
                      : hovered === layer.id
                        ? "#F5F5F5"
                        : "transparent",
                    boxSizing: "border-box",
                    opacity: layer.visible ? 1 : 0.5,
                  }}
                >
                  {children ? (
                    <button
                      type="button"
                      aria-label={`${collapsed.has(layer.id) ? "Expand" : "Collapse"} ${layer.name}`}
                      onClick={() => toggle(layer.id)}
                      style={{ ...iconButton, width: 16, flexShrink: 0 }}
                    >
                      <Icon
                        name={collapsed.has(layer.id) ? "chevR" : "chevD"}
                        size={10}
                      />
                    </button>
                  ) : (
                    <span style={{ width: 16, flexShrink: 0 }} />
                  )}
                  <Icon
                    name={iconFor(layer)}
                    size={14}
                    color={selected ? "#007BE5" : "#666"}
                  />
                  {renaming === layer.id ? (
                    renameInput(layer.id, layer.name)
                  ) : (
                    <button
                      type="button"
                      aria-label={`Select layer ${layer.name}`}
                      aria-pressed={selected}
                      onClick={(e) => props.select(layer.id, e.shiftKey)}
                      onDoubleClick={() => rename(layer.id, layer.name)}
                      style={{
                        ...nameButton,
                        fontWeight: layer.type === "frame" ? 600 : 400,
                      }}
                    >
                      {layer.name}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`${layer.visible ? "Hide" : "Show"} ${layer.name}`}
                    title={`${layer.visible ? "Hide" : "Show"} layer`}
                    onFocus={() => setHovered(layer.id)}
                    onClick={() =>
                      props.update(layer.id, { visible: !layer.visible })
                    }
                    style={{
                      ...iconButton,
                      width: props.narrow ? 32 : 16,
                      height: props.narrow ? 34 : iconButton.height,
                      opacity: actionsVisible ? 1 : 0,
                    }}
                  >
                    <Icon name={layer.visible ? "eye" : "eyeOff"} size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label={`${layer.locked ? "Unlock" : "Lock"} ${layer.name}`}
                    title={`${layer.locked ? "Unlock" : "Lock"} layer`}
                    onFocus={() => setHovered(layer.id)}
                    onClick={() =>
                      props.update(layer.id, { locked: !layer.locked })
                    }
                    style={{
                      ...iconButton,
                      width: props.narrow ? 32 : 16,
                      height: props.narrow ? 34 : iconButton.height,
                      opacity: actionsVisible ? 1 : 0,
                    }}
                  >
                    <Icon name={layer.locked ? "lock" : "unlock"} size={11} />
                  </button>
                </div>
              );
            })}
            {!rows.length && (
              <p style={{ padding: "0 12px", color: "#999", fontSize: 11 }}>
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
  width: 24,
  height: 24,
  display: "grid",
  placeItems: "center",
  cursor: "pointer",
  color: "#666",
  borderRadius: 4,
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
  padding: "8px 12px",
  minHeight: 20,
  fontFamily: "Inter, sans-serif",
  fontWeight: 600,
  fontSize: 11,
};
