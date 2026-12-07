import type { CSSProperties } from 'react';
import type { AutoLayout, DesignDocument, DesignLayer, LayoutSizing } from '../../domain/design/document';
import { layerState } from '../../domain/design/geometry';
import { canFillLayoutAxis, defaultAutoLayout, getAutoLayout, type LayoutAxis } from '../../domain/design/layout';
import { tokens as t } from '../../theme/tokens';
import { Icon, type IconName } from '../../theme/icons';
import { EditorButton, InspectorSection, PropertyField, SegmentedControl } from '../editor/EditorControls';

export type AutoLayoutSectionProps = {
  doc: DesignDocument;
  selectedIds: string[];
  update: (id: string, patch: Partial<DesignLayer>, record?: boolean) => void;
  begin: () => void;
  end: () => void;
};

/** Single-container controls; mutations pass through the workspace's shared
 * transaction + layout normalizer, so numeric typing is one undo operation. */
export function AutoLayoutSection({ doc, selectedIds, update, begin, end }: AutoLayoutSectionProps) {
  if (selectedIds.length !== 1) return null;
  const layer = doc.layers.find(item => item.id === selectedIds[0]);
  if (!layer) return null;
  const container = layer.type === 'frame' || layer.type === 'group';
  const layout = getAutoLayout(layer);
  const parentLayout = getAutoLayout(doc.layers.find(item => item.id === layer.parentId));
  const flowChild = !!parentLayout && layer.layoutPosition !== 'absolute';
  if (!container && !flowChild) return null;
  const disabled = layerState(doc, layer).locked;
  const patchLayout = (patch: Partial<AutoLayout>, record = true) => {
    if (!disabled && layout) update(layer.id, { autoLayout: { ...layout, ...patch } }, record);
  };
  const sizingValue = (axis: LayoutAxis) => {
    if (flowChild && layer.layoutSizing?.[axis] === 'fill' && canFillLayoutAxis(doc, layer, axis)) return 'fill';
    return layout?.[axis] === 'hug' ? 'hug' : 'fixed';
  };
  const setSizing = (axis: LayoutAxis, value: string) => {
    if (disabled || (value === 'fill' && (!flowChild || !canFillLayoutAxis(doc, layer, axis)))
      || (value === 'hug' && layout?.wrap && axis === (layout.direction === 'horizontal' ? 'width' : 'height'))) return;
    const layoutSizing: LayoutSizing = {
      width: layer.layoutSizing?.width ?? 'fixed', height: layer.layoutSizing?.height ?? 'fixed',
      [axis]: value === 'fill' ? 'fill' : 'fixed',
    };
    update(layer.id, {
      ...(layout ? { autoLayout: { ...layout, [axis]: value === 'hug' ? 'hug' : 'fixed' } } : {}),
      ...(flowChild || layer.layoutSizing ? { layoutSizing } : {}),
    });
  };
  const number = (label: string, icon: IconName, value: number, change: (value: number) => void) =>
    <PropertyField label={label} icon={icon} value={value} numeric disabled={disabled}
      onFocus={begin} onBlur={end} onChange={text => {
        const next = Number(text);
        if (text.trim() && Number.isFinite(next)) change(Math.min(1_000_000, Math.max(0, next)));
      }} />;
  const sizing = <div style={styles.row}>
    {(['width', 'height'] as const).map(axis => <label key={axis} style={styles.sizing}>
      <span style={styles.axis}>{axis === 'width' ? 'W' : 'H'}</span>
      <select aria-label={`Auto layout ${axis} sizing`} title={layout?.wrap && axis === (layout.direction === 'horizontal' ? 'width' : 'height')
        ? `Wrap needs a fixed ${axis} or a definite Fill size. Hug remains available on the other axis.`
        : `${axis === 'width' ? 'Width' : 'Height'}: fixed size, hug contents, or fill container. Fill requires a fixed parent axis.`} value={sizingValue(axis)} disabled={disabled} style={styles.select}
        onChange={event => setSizing(axis, event.target.value)}>
        <option value="fixed">Fixed</option>
        {layout && <option value="hug" disabled={!!layout.wrap && axis === (layout.direction === 'horizontal' ? 'width' : 'height')}>Hug</option>}
        {flowChild && <option value="fill" disabled={!canFillLayoutAxis(doc, layer, axis)}>Fill</option>}
      </select>
      <span style={styles.chevron}><Icon name="chevD" size={12} /></span>
    </label>)}
  </div>;
  return <InspectorSection title={container ? 'Auto layout' : 'Layout sizing'} action={container
    ? <EditorButton label={layout ? 'Remove auto layout' : 'Add auto layout'} icon={layout ? 'minus' : 'plus'} iconOnly disabled={disabled}
      onPress={() => update(layer.id, { autoLayout: layout ? undefined : defaultAutoLayout() })} />
    : undefined}>
    {(layout || flowChild) ? <div style={styles.content}>
      {layout && <>
        <div style={styles.row}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <SegmentedControl label="Auto layout direction" value={layout.direction} disabled={disabled}
              onChange={direction => patchLayout({ direction, ...(layout.wrap ? { [direction === 'horizontal' ? 'width' : 'height']: 'fixed' } : {}) })}
              options={[{ value: 'horizontal', label: '', accessibilityLabel: 'Horizontal', icon: 'directionH' }, { value: 'vertical', label: '', accessibilityLabel: 'Vertical', icon: 'directionV' }]} />
          </div>
          <div style={styles.compactToggle}>
            <span style={styles.label}>Wrap</span>
            <button type="button" role="switch" className="editor-switch" aria-label="Auto layout wrap" aria-checked={!!layout.wrap} disabled={disabled}
              title={`Move items into new ${layout.direction === 'horizontal' ? 'rows' : 'columns'}. Enables fixed ${layout.direction === 'horizontal' ? 'width' : 'height'}. Set a minimum size on Fill children to control wrapping.`}
              onClick={() => patchLayout({ wrap: !layout.wrap, ...(!layout.wrap ? { [layout.direction === 'horizontal' ? 'width' : 'height']: 'fixed' } : {}) })}
              onKeyDown={event => { if (event.code === 'Space') event.stopPropagation(); }}
              onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}>
              <span className="editor-switch-track" aria-hidden="true"><span /></span>
            </button>
          </div>
        </div>
        <div style={styles.row}>
          <label style={styles.alignment}>
            <span style={styles.selectIcon}><Icon name={layout.direction === 'horizontal' ? 'directionH' : 'directionV'} size={14} /></span>
            <select aria-label="Auto layout main-axis distribution" title="Distribution along each row or column" value={layout.justify ?? 'start'} disabled={disabled} style={{ ...styles.select, paddingLeft: 30 }}
              onChange={event => patchLayout({ justify: event.target.value as AutoLayout['justify'] })}>
              <option value="start">Start</option><option value="center">Center</option><option value="end">End</option><option value="space-between">Between</option>
            </select>
            <span style={styles.chevron}><Icon name="chevD" size={12} /></span>
          </label>
          <label style={styles.alignment}>
            <span style={styles.selectIcon}><Icon name={layout.direction === 'horizontal' ? 'directionV' : 'directionH'} size={14} /></span>
            <select aria-label="Auto layout cross-axis alignment" title="Alignment across each row or column" value={layout.align} disabled={disabled} style={{ ...styles.select, paddingLeft: 30 }}
              onChange={event => patchLayout({ align: event.target.value as AutoLayout['align'] })}>
              <option value="start">Start</option><option value="center">Center</option><option value="end">End</option>
            </select>
            <span style={styles.chevron}><Icon name="chevD" size={12} /></span>
          </label>
        </div>
        <div style={styles.row}>
          {number('Auto layout gap', layout.direction === 'horizontal' ? 'distributeH' : 'distributeV', layout.gap, gap => patchLayout({ gap }, false))}
          {layout.wrap && number('Auto layout line gap', layout.direction === 'horizontal' ? 'distributeV' : 'distributeH', layout.lineGap ?? layout.gap, lineGap => patchLayout({ lineGap }, false))}
        </div>
        <span style={styles.label}>Padding</span>
        <div style={styles.row}>
          {number('Auto layout padding top', 'paddingTop', layout.padding.top, top => patchLayout({ padding: { ...layout.padding, top } }, false))}
          {number('Auto layout padding right', 'paddingRight', layout.padding.right, right => patchLayout({ padding: { ...layout.padding, right } }, false))}
        </div>
        <div style={styles.row}>
          {number('Auto layout padding bottom', 'paddingBottom', layout.padding.bottom, bottom => patchLayout({ padding: { ...layout.padding, bottom } }, false))}
          {number('Auto layout padding left', 'paddingLeft', layout.padding.left, left => patchLayout({ padding: { ...layout.padding, left } }, false))}
        </div>
      </>}
      {(layout || flowChild) && sizing}
    </div> : null}
  </InspectorSection>;
}

const styles: Record<string, CSSProperties> = {
  content: { display: 'flex', flexDirection: 'column', gap: 8 },
  row: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 },
  compactToggle: { display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 4 },
  label: { fontSize: 12, color: t.color.textSecondary, marginTop: 2 },
  sizing: { position: 'relative', display: 'flex', alignItems: 'center', flex: 1, minWidth: 0, borderRadius: 8, background: t.color.field },
  axis: { width: 30, flexShrink: 0, textAlign: 'center', fontSize: 12, color: t.color.textSecondary },
  alignment: { position: 'relative', display: 'flex', flex: 1, alignItems: 'center', gap: 6, minWidth: 0 },
  selectIcon: { pointerEvents: 'none', position: 'absolute', left: 9, display: 'flex', color: t.color.textSecondary },
  select: { appearance: 'none', flex: 1, minWidth: 0, width: '100%', height: 36, padding: '4px 30px 4px 8px', font: 'inherit', fontSize: 13, color: t.color.text, background: t.color.field, border: '1px solid transparent', borderRadius: 8, outlineColor: t.color.accent },
  chevron: { pointerEvents: 'none', display: 'flex', alignItems: 'center', position: 'absolute', right: 10, top: 0, bottom: 0 },
};
