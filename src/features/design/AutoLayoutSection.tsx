import type { CSSProperties } from 'react';
import type { AutoLayout, DesignDocument, DesignLayer, LayoutSizing } from '../../domain/design/document';
import { layerState } from '../../domain/design/geometry';
import { canFillLayoutAxis, defaultAutoLayout, getAutoLayout, type LayoutAxis } from '../../domain/design/layout';
import { tokens as t } from '../../theme/tokens';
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
  if (!container && !parentLayout) return null;
  const disabled = layerState(doc, layer).locked;
  const patchLayout = (patch: Partial<AutoLayout>, record = true) => {
    if (!disabled && layout) update(layer.id, { autoLayout: { ...layout, ...patch } }, record);
  };
  const sizingValue = (axis: LayoutAxis) => {
    if (parentLayout && layer.layoutSizing?.[axis] === 'fill' && canFillLayoutAxis(doc, layer, axis)) return 'fill';
    return layout?.[axis] === 'hug' ? 'hug' : 'fixed';
  };
  const setSizing = (axis: LayoutAxis, value: string) => {
    if (disabled || (value === 'fill' && !canFillLayoutAxis(doc, layer, axis))) return;
    const layoutSizing: LayoutSizing = {
      width: layer.layoutSizing?.width ?? 'fixed', height: layer.layoutSizing?.height ?? 'fixed',
      [axis]: value === 'fill' ? 'fill' : 'fixed',
    };
    update(layer.id, {
      ...(layout ? { autoLayout: { ...layout, [axis]: value === 'hug' ? 'hug' : 'fixed' } } : {}),
      ...(parentLayout || layer.layoutSizing ? { layoutSizing } : {}),
    });
  };
  const number = (label: string, prefix: string, value: number, change: (value: number) => void) =>
    <PropertyField label={label} prefix={prefix} value={value} numeric disabled={disabled}
      onFocus={begin} onBlur={end} onChange={text => {
        const next = Number(text);
        if (text.trim() && Number.isFinite(next)) change(Math.min(1_000_000, Math.max(0, next)));
      }} />;
  const sizing = <div style={styles.row}>
    {(['width', 'height'] as const).map(axis => <label key={axis} style={styles.sizing}>
      <span style={styles.label}>{axis === 'width' ? 'Width' : 'Height'}</span>
      <select aria-label={`Auto layout ${axis} sizing`} value={sizingValue(axis)} disabled={disabled} style={styles.select}
        onChange={event => setSizing(axis, event.target.value)}>
        <option value="fixed">Fixed</option>
        {layout && <option value="hug">Hug contents</option>}
        {parentLayout && <option value="fill" disabled={!canFillLayoutAxis(doc, layer, axis)}>Fill container</option>}
      </select>
    </label>)}
  </div>;
  return <InspectorSection title={container ? 'Auto layout' : 'Layout sizing'} action={container
    ? <EditorButton label={layout ? 'Remove auto layout' : 'Add auto layout'} icon={layout ? 'minus' : 'plus'} iconOnly disabled={disabled}
      onPress={() => update(layer.id, { autoLayout: layout ? undefined : defaultAutoLayout() })} />
    : undefined}>
    <div style={styles.content}>
      {layout && <>
        <SegmentedControl label="Auto layout direction" value={layout.direction} disabled={disabled}
          onChange={direction => patchLayout({ direction })}
          options={[{ value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' }]} />
        <div style={styles.row}>
          {number('Auto layout gap', 'Gap', layout.gap, gap => patchLayout({ gap }, false))}
          <label style={styles.alignment}>
            <span style={styles.label}>Align</span>
            <select aria-label="Auto layout cross-axis alignment" value={layout.align} disabled={disabled} style={styles.select}
              onChange={event => patchLayout({ align: event.target.value as AutoLayout['align'] })}>
              <option value="start">Start</option><option value="center">Center</option><option value="end">End</option>
            </select>
          </label>
        </div>
        <span style={styles.label}>Padding</span>
        <div style={styles.row}>
          {number('Auto layout padding top', 'Top', layout.padding.top, top => patchLayout({ padding: { ...layout.padding, top } }, false))}
          {number('Auto layout padding right', 'Right', layout.padding.right, right => patchLayout({ padding: { ...layout.padding, right } }, false))}
        </div>
        <div style={styles.row}>
          {number('Auto layout padding bottom', 'Bottom', layout.padding.bottom, bottom => patchLayout({ padding: { ...layout.padding, bottom } }, false))}
          {number('Auto layout padding left', 'Left', layout.padding.left, left => patchLayout({ padding: { ...layout.padding, left } }, false))}
        </div>
      </>}
      {(layout || parentLayout) && sizing}
      {!layout && container && <span style={styles.hint}>Add a stack to arrange child layers with consistent spacing.</span>}
      {layout && <span style={styles.hint}>Children follow layer order. Hidden layers leave no space.</span>}
      {parentLayout && (parentLayout.width === 'hug' || parentLayout.height === 'hug') &&
        <span style={styles.hint}>Fill is available on a fixed parent axis.</span>}
    </div>
  </InspectorSection>;
}

const styles: Record<string, CSSProperties> = {
  content: { display: 'flex', flexDirection: 'column', gap: 8 },
  row: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 },
  label: { fontSize: 11, color: t.color.textMuted },
  sizing: { display: 'flex', flexDirection: 'column', flex: 1, gap: 4, minWidth: 0 },
  alignment: { display: 'flex', flex: 1, alignItems: 'center', gap: 6, minWidth: 0 },
  select: { flex: 1, minWidth: 0, width: '100%', height: 30, padding: '4px 5px', font: 'inherit', fontSize: 12, color: t.color.text, background: t.color.field, border: `1px solid ${t.color.divider}`, borderRadius: 3 },
  hint: { fontSize: 11, lineHeight: '16px', color: t.color.textMuted },
};
