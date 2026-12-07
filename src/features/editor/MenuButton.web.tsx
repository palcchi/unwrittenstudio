import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../theme/icons";
import type { MenuProps } from "./Menu.types";

export function MenuButton({
  label,
  items,
  icon,
  compact,
  iconOnly,
  selected,
  above,
  touch,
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
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!position}
        onClick={() => (position ? close() : open())}
        onKeyDown={(event) => {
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
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 5,
          height: touch ? 44 : iconOnly ? 32 : 34,
          minWidth: touch ? 44 : iconOnly ? 32 : compact ? 22 : undefined,
          padding: iconOnly ? 0 : compact ? "0 3px" : "0 9px",
          border: 0,
          borderRadius: 6,
          background: position || selected ? "#E5F4FF" : "transparent",
          color: "#333",
          cursor: "pointer",
          font: "12px Inter, sans-serif",
        }}
      >
        {icon && <Icon name={icon} size={iconOnly ? 18 : compact && !touch ? 12 : 17} />}
        {!compact && !iconOnly && label}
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
                padding: 5,
                borderRadius: 9,
                background: "#fff",
                border: "1px solid #ddd",
                boxShadow: "0 8px 30px rgba(0,0,0,.16)",
              }}
            >
              {items.map((item, index) => (
                <div
                  key={item.label}
                  style={
                    item.separator || (item.group && index > 0)
                      ? {
                          borderTop: "1px solid #eee",
                          marginTop: 4,
                          paddingTop: 4,
                        }
                      : undefined
                  }
                >
                  {item.group && (
                    <div role="presentation" style={{ padding: "5px 9px", color: "#737373", fontSize: 11, fontWeight: 600 }}>
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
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
                    onFocus={(event) => {
                      event.currentTarget.style.background = "#E5F4FF";
                    }}
                    onBlur={(event) => {
                      event.currentTarget.style.background = "transparent";
                    }}
                    onMouseEnter={(event) => {
                      event.currentTarget.focus();
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      width: "100%",
                      gap: 9,
                      border: 0,
                      borderRadius: 4,
                      padding: "8px 9px",
                      minHeight: touch ? 44 : undefined,
                      background: "transparent",
                      color: item.disabled ? "#aaa" : "#222",
                      textAlign: "left",
                      font: "12px Inter, sans-serif",
                      cursor: item.disabled ? "default" : "pointer",
                    }}
                  >
                    {item.icon && <Icon name={item.icon} size={15} />}
                    <span style={{ flex: 1 }}>{item.label}</span>
                    <span style={{ color: "#888", fontSize: 10 }}>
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
