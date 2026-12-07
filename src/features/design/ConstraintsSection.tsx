import type { CSSProperties } from 'react';
import type { DesignDocument, DesignLayer } from '../../domain/design/document';
import { layerState } from '../../domain/design/geometry';
import { getAutoLayout } from '../../domain/design/layout';
import { Icon } from '../../theme/icons';
import { tokens as t } from '../../theme/tokens';

type Constraints = NonNullable<DesignLayer['constraints']>;
type Props = {
  doc: DesignDocument;
  selectedIds: string[];
  update: (id: string, patch: Partial<DesignLayer>, record?: boolean) => void;
};

/** Contextual controls belong in the existing Position section, not another
 * toolbar. Flow children show positioning; free/absolute children show pins. */
export function ConstraintsControls({ doc, selectedIds, update }: Props) {
  if (selectedIds.length !== 1) return null;
  const layer = doc.layers.find(item => item.id === selectedIds[0]);
  const parent = doc.layers.find(item => item.id === layer?.parentId);
  if (!layer || !parent || (parent.type !== 'frame' && parent.type !== 'group')) return null;
  const layout = getAutoLayout(parent), absolute = layer.layoutPosition === 'absolute';
  const disabled = layerState(doc, layer).locked;
  const setConstraint = (axis: keyof Constraints, value: string) => {
    if (disabled) return;
    update(layer.id, { constraints: { horizontal: 'start', vertical: 'start', ...layer.constraints, [axis]: value } });
  };
  return <div style={styles.root}>
    {layout && <div style={styles.positionRow}>
      <span style={styles.caption}>Position</span>
      <label style={styles.selectWrap}>
        <select aria-label="Layout position" title="Absolute elements keep their position and do not take space in Auto Layout."
          value={absolute ? 'absolute' : 'flow'} disabled={disabled} style={styles.select}
          onChange={event => !disabled && update(layer.id, { layoutPosition: event.target.value as DesignLayer['layoutPosition'] })}>
          <option value="flow">Auto layout</option><option value="absolute">Absolute</option>
        </select>
        <span style={styles.chevron}><Icon name="chevD" size={12} /></span>
      </label>
    </div>}
    {(!layout || absolute) && <>
      <span style={styles.caption}>Constraints</span>
      <div style={styles.row}>
        <label style={styles.selectWrap}>
          <span style={styles.icon}><Icon name="directionH" size={14} /></span>
          <select aria-label="Horizontal constraint" title="How this layer responds when its parent width changes"
            value={layer.constraints?.horizontal ?? 'start'} disabled={disabled} style={{ ...styles.select, paddingLeft: 30 }}
            onChange={event => setConstraint('horizontal', event.target.value)}>
            <option value="start">Left</option><option value="center">Center</option><option value="end">Right</option><option value="stretch">Left and right</option>
          </select>
          <span style={styles.chevron}><Icon name="chevD" size={12} /></span>
        </label>
        <label style={styles.selectWrap}>
          <span style={styles.icon}><Icon name="directionV" size={14} /></span>
          <select aria-label="Vertical constraint" title="How this layer responds when its parent height changes"
            value={layer.constraints?.vertical ?? 'start'} disabled={disabled} style={{ ...styles.select, paddingLeft: 30 }}
            onChange={event => setConstraint('vertical', event.target.value)}>
            <option value="start">Top</option><option value="center">Center</option><option value="end">Bottom</option><option value="stretch">Top and bottom</option>
          </select>
          <span style={styles.chevron}><Icon name="chevD" size={12} /></span>
        </label>
      </div>
    </>}
  </div>;
}

const styles: Record<string, CSSProperties> = {
  root: { display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12, minWidth: 0 },
  row: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 },
  positionRow: { display: 'flex', alignItems: 'center', gap: 12 },
  caption: { color: t.color.textSecondary, fontSize: 11 },
  selectWrap: { position: 'relative', display: 'flex', flex: 1, alignItems: 'center', minWidth: 0 },
  select: { appearance: 'none', flex: 1, minWidth: 0, width: '100%', height: 36, padding: '4px 26px 4px 10px', font: 'inherit', fontSize: 12,
    color: t.color.text, background: t.color.field, border: '1px solid transparent', borderRadius: 8, outlineColor: t.color.accent },
  icon: { pointerEvents: 'none', position: 'absolute', left: 9, display: 'flex', color: t.color.textSecondary },
  chevron: { pointerEvents: 'none', display: 'flex', alignItems: 'center', position: 'absolute', right: 9, top: 0, bottom: 0, color: t.color.textSecondary },
};
