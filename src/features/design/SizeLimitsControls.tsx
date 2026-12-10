import { useState, type CSSProperties } from 'react';
import type { DesignLayer } from '../../domain/design/document';
import { Icon } from '../../theme/icons';
import { tokens as t } from '../../theme/tokens';

type Limits = NonNullable<DesignLayer['sizeLimits']>;
type LimitKey = keyof Limits;
type Props = {
  layer: DesignLayer;
  disabled?: boolean;
  update: (patch: Partial<DesignLayer>, record?: boolean) => void;
  begin: () => void;
  end: () => void;
};
const fields: { key: LimitKey; label: string; short: string }[] = [
  { key: 'minWidth', label: 'Minimum width', short: 'Min W' },
  { key: 'maxWidth', label: 'Maximum width', short: 'Max W' },
  { key: 'minHeight', label: 'Minimum height', short: 'Min H' },
  { key: 'maxHeight', label: 'Maximum height', short: 'Max H' },
];

/** Optional limits share the existing Layout section. Empty inputs remove a
 * bound; each focus session remains one ordinary inspector undo transaction. */
export function SizeLimitsControls({ layer, disabled, update, begin, end }: Props) {
  const limits = layer.sizeLimits ?? {};
  const count = fields.filter(field => limits[field.key] !== undefined).length;
  const [expanded, setExpanded] = useState(count > 0);
  const change = (key: LimitKey, value: number | undefined, record = false) => {
    if (disabled) return;
    const next: Limits = { ...limits };
    if (value === undefined) delete next[key];
    else {
      next[key] = Math.min(10_000_000, Math.max(4, value));
      // Clamp the edited bound against its existing counterpart. Do not move
      // another control while a user is typing an intermediate digit.
      const other: LimitKey = key === 'minWidth' ? 'maxWidth' : key === 'maxWidth' ? 'minWidth'
        : key === 'minHeight' ? 'maxHeight' : 'minHeight';
      if (next[other] !== undefined && (key.startsWith('min') ? next[key]! > next[other]! : next[key]! < next[other]!)) next[key] = next[other];
    }
    update({ sizeLimits: Object.keys(next).length ? next : undefined }, record);
  };
  return <div style={styles.root}>
    <button type="button" aria-label="Size limits" aria-expanded={expanded} disabled={disabled && !count}
      title="Optional dimension limits. Minimum cannot exceed maximum; clear or change the opposite limit first."
      onClick={() => setExpanded(value => !value)} style={styles.disclosure}
      onKeyDown={event => { if (event.code === 'Space') event.stopPropagation(); }}
      onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}>
      <Icon name={expanded ? 'chevD' : 'chevR'} size={12} />
      <span>Min / max</span>
      {!!count && <span style={styles.count}>{count} set</span>}
    </button>
    {expanded && <div style={styles.grid}>
      {fields.map(field => <LimitInput key={field.key} label={field.label} prefix={field.short} value={limits[field.key]} disabled={disabled}
        begin={begin} end={end} change={value => change(field.key, value)} clear={() => change(field.key, undefined, true)} />)}
    </div>}
  </div>;
}

function LimitInput({ label, prefix, value, disabled, begin, end, change, clear }: {
  label: string; prefix: string; value?: number; disabled?: boolean; begin: () => void; end: () => void;
  change: (value: number | undefined) => void; clear: () => void;
}) {
  const formatted = value === undefined ? '' : String(Math.round(value * 100) / 100);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(formatted);
  return <div style={{ ...styles.field, ...(focused && !disabled ? styles.focused : {}) }}>
    <span style={styles.prefix}>{prefix}</span>
    <input type="text" inputMode="decimal" aria-label={label} title={`${label}. Leave empty for no limit.`} placeholder="None" disabled={disabled}
      value={focused ? draft : formatted} style={styles.input}
      onFocus={event => { setDraft(formatted); setFocused(true); event.currentTarget.select(); begin(); }}
      onBlur={() => { setFocused(false); end(); }}
      onChange={event => {
        const text = event.target.value; setDraft(text);
        if (!text.trim()) change(undefined);
        else if (Number.isFinite(Number(text))) change(Number(text));
      }} />
    {value !== undefined && <button type="button" aria-label={`Remove ${label.toLowerCase()}`} title={`Remove ${label.toLowerCase()}`} disabled={disabled}
      onClick={clear} style={styles.clear} onKeyDown={event => { if (event.code === 'Space') event.stopPropagation(); }}
      onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}><Icon name="minus" size={12} /></button>}
  </div>;
}

const styles: Record<string, CSSProperties> = {
  root: { minWidth: 0, marginTop: 2, marginBottom: 4 },
  disclosure: { appearance: 'none', display: 'flex', alignItems: 'center', gap: 6, width: '100%', minHeight: 28, padding: 0,
    border: 0, background: 'transparent', color: t.color.textSecondary, font: 'inherit', fontSize: 11, textAlign: 'left', cursor: 'pointer' },
  count: { marginLeft: 'auto', color: t.color.textMuted, fontSize: 10 },
  grid: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, marginTop: 4 },
  field: { display: 'flex', alignItems: 'center', minWidth: 0, minHeight: 36, gap: 6, padding: '0 8px', borderRadius: 8,
    borderWidth: 1, borderStyle: 'solid', borderColor: 'transparent', background: t.color.field },
  focused: { borderColor: t.color.accent, background: '#FFFFFF' },
  prefix: { flexShrink: 0, color: t.color.textSecondary, fontSize: 10 },
  input: { display: 'block', flex: 1, minWidth: 0, width: 0, padding: '8px 0', border: 0, outline: 'none',
    background: 'transparent', color: t.color.text, font: 'inherit', fontSize: 12, fontVariantNumeric: 'tabular-nums' },
  clear: { display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, width: 18, height: 24, padding: 0,
    border: 0, background: 'transparent', borderRadius: 4, color: t.color.textSecondary, cursor: 'pointer' },
};
