import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../theme/icons";
import { tokens as t } from "../../theme/tokens";
import type { MenuProps } from "./Menu.types";

export function MenuButton({
  label,
  displayLabel,
  items,
  icon,
  compact,
  iconOnly,
  selected,
  above,
  touch,
  toolbar,
}: MenuProps) {
  const anchor = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const focusLast = useRef(false);
  const [position, setPosition] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);
  const close = () => {
    setPosition(null);
    anchor.current?.focus();
  };
  function open(last = false) {
    const rect = anchor.current?.getBoundingClientRect();
    if (!rect) return;
    const spaceAbove = rect.top - 14;
    const spaceBelow = window.innerHeight - rect.bottom - 14;
    const preferred = above ? spaceAbove : spaceBelow;
    const other = above ? spaceBelow : spaceAbove;
    const openAbove = preferred < 180 && other > preferred ? !above : !!above;
    focusLast.current = last;
    setPosition({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 252)),
      ...(openAbove
        ? { bottom: window.innerHeight - rect.top + 6 }
        : { top: rect.bottom + 6 }),
      maxHeight: Math.max(0, Math.min(window.innerHeight * 0.65, openAbove ? spaceAbove : spaceBelow)),
    });
  }
  useLayoutEffect(() => {
    if (!position) return;
    const buttons = popup.current?.querySelectorAll<HTMLButtonElement>(
      "button:not(:disabled)",
    );
    buttons?.[focusLast.current ? buttons.length - 1 : 0]?.focus();
    const dismiss = () => setPosition(null);
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!anchor.current?.contains(target) && !popup.current?.contains(target))
        setPosition(null);
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("resize", dismiss);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [position]);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={`editor-menu-trigger${toolbar ? ' is-toolbar' : ''}`}
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!position}
        onClick={() => (position ? close() : open())}
        onKeyDown={(event) => {
          if (event.code === 'Space') event.stopPropagation();
          if (event.key === "Escape" && position) {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            event.stopPropagation();
            open(event.key === "ArrowUp");
          }
        }}
        onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 5,
          height: touch ? 44 : toolbar ? 40 : 36,
          minWidth: touch ? 44 : iconOnly ? toolbar ? 40 : 36 : compact ? 20 : undefined,
          padding: iconOnly ? 0 : compact ? "0 3px" : "0 10px",
          border: 0,
          borderRadius: toolbar ? 10 : 8,
          ...(selected ? { background: t.color.panel, color: t.color.text, boxShadow: t.shadow.raised } : {}),
          cursor: "pointer",
          font: "12px Inter, sans-serif",
        }}
      >
        {icon && <Icon name={icon} size={compact && !iconOnly && !touch ? 12 : toolbar ? 20 : 18} color="currentColor" />}
        {!compact && !iconOnly && (displayLabel ?? label)}
      </button>
      {position &&
        createPortal(
          <>
            <div
              ref={popup}
              role="menu"
              aria-label={label}
              onKeyDown={(event) => {
                event.stopPropagation();
                const buttons = [
                  ...popup.current!.querySelectorAll<HTMLButtonElement>(
                    "button:not(:disabled)",
                  ),
                ];
                const index = buttons.indexOf(
                  document.activeElement as HTMLButtonElement,
                );
                if (event.key === "Escape" || event.key === "Tab") {
                  if (event.key === "Escape") event.preventDefault();
                  close();
                }
                if (
                  ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
                ) {
                  event.preventDefault();
                  const next =
                    event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? buttons.length - 1
                        : (index +
                            (event.key === "ArrowDown" ? 1 : -1) +
                            buttons.length) %
                          buttons.length;
                  buttons[next]?.focus();
                }
              }}
              style={{
                ...position,
                position: "fixed",
                zIndex: 1001,
                width: "min(244px, calc(100vw - 16px))",
                boxSizing: "border-box",
                overflowY: "auto",
                padding: 6,
                borderRadius: 8,
                background: "#fff",
                border: `1px solid ${t.color.divider}`,
                boxShadow: "0 6px 18px rgba(31,41,55,.08)",
              }}
            >
              {items.map((item, index) => (
                <div
                  key={item.label}
                  style={
                    item.separator || (item.group && index > 0)
                      ? {
                          borderTop: `1px solid ${t.color.dividerSoft}`,
                          marginTop: 4,
                          paddingTop: 4,
                        }
                      : undefined
                  }
                >
                  {item.group && (
                    <div role="presentation" style={{ padding: "6px 8px", color: t.color.textMuted, fontSize: 11, fontWeight: 500 }}>
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    className="editor-menu-item"
                    aria-label={item.label}
                    role={
                      item.selected === undefined ? "menuitem" : "menuitemradio"
                    }
                    aria-checked={item.selected}
                    disabled={item.disabled}
                    onClick={() => {
                      close();
                      item.action();
                    }}
                    onMouseEnter={(event) => {
                      event.currentTarget.focus();
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      width: "100%",
                      gap: 8,
                      border: 0,
                      borderRadius: 5,
                      padding: "6px 8px",
                      minHeight: touch ? 44 : 32,
                      color: item.disabled ? "#A5ABB5" : t.color.text,
                      textAlign: "left",
                      font: "12px/18px Inter, sans-serif",
                      cursor: item.disabled ? "default" : "pointer",
                    }}
                  >
                    {item.icon && <Icon name={item.icon} size={16} />}
                    <span style={{ flex: 1, minWidth: 0 }}>{item.label}</span>
                    <span style={{ color: item.selected ? t.color.accentText : t.color.textMuted, fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>
                      {item.selected ? "✓" : item.shortcut}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
