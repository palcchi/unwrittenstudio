import type { SwatchProps } from "./ColorSwatch.types";
export function ColorSwatch({
  value,
  label,
  change,
  disabled,
  begin,
  end,
}: SwatchProps) {
  const color = /^#[0-9a-f]{6}$/i.test(value)
    ? value
    : /^#[0-9a-f]{3}$/i.test(value)
      ? "#" + [...value.slice(1)].map((c) => c + c).join("")
      : "#FFFFFF";
  return (
    <label
      title={label}
      style={{
        width: 24,
        height: 24,
        flexShrink: 0,
        position: "relative",
        borderRadius: 4,
        border: "1px solid #0002",
        background: color,
        overflow: "hidden",
        boxSizing: "border-box",
      }}
    >
      <input
        type="color"
        aria-label={label}
        value={color}
        disabled={disabled}
        onFocus={begin}
        onBlur={end}
        onChange={(e) => change(e.target.value)}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          opacity: 0,
          cursor: disabled ? "default" : "pointer",
        }}
      />
    </label>
  );
}
