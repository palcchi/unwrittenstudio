import { ScrollView, StyleSheet, View } from 'react-native';
import type { CSSProperties, ReactNode } from 'react';
import type { DesignLayer } from '../../domain/design/document';
import { commonLayerValue } from '../../domain/design/selection';
import { FONT_OPTIONS, textLetterSpacing, textLineHeight } from '../../domain/design/text';
import { Text, TextInput } from '../../theme/typography';
import { tokens as t } from '../../theme/tokens';
import { ColorSwatch } from '../editor/ColorSwatch';
import { EditorButton, InspectorSection, PropertyField, SegmentedControl, editorStyles as ui } from '../editor/EditorControls';
import type { IconName } from '../../theme/icons';
import { SizeLimitsControls } from './SizeLimitsControls';

type Alignment = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export const alignmentOptions: { value: Alignment; icon: IconName; label: string }[] = [
  { value: 'left', icon: 'alignLeft', label: 'Align left' }, { value: 'centerX', icon: 'alignCenterH', label: 'Align centerX' },
  { value: 'right', icon: 'alignRight', label: 'Align right' }, { value: 'top', icon: 'alignTop', label: 'Align top' },
  { value: 'centerY', icon: 'alignCenterV', label: 'Align centerY' }, { value: 'bottom', icon: 'alignBottom', label: 'Align bottom' },
];
type Props = { canAlign?: boolean; inheritedLocked?: boolean; layer: DesignLayer; count: number; selectedLayers?: DesignLayer[]; lockedCount?: number; layoutControls?: ReactNode; positionControls?: ReactNode; managed?: { position: boolean; width: boolean; height: boolean }; flip?: (axis: 'x' | 'y') => void; update: (patch: Partial<DesignLayer>, record?: boolean) => void;
  begin: () => void; end: () => void; align: (value: Alignment) => void; duplicate: () => void; remove: () => void; reorder: (dir: 1 | -1) => void };
export function DesignInspector({ canAlign = true, inheritedLocked = false, layer, count, selectedLayers = [layer], lockedCount, layoutControls, positionControls, managed, flip, update, begin, end, align }: Props) {
  const multiple = count > 1;
  const locked = lockedCount ?? selectedLayers.filter(item => item.locked).length;
  const disabled = multiple ? locked >= selectedLayers.length : layer.locked || inheritedLocked;
  const mixed = (key: keyof DesignLayer) => multiple && commonLayerValue(selectedLayers, key) === undefined;
  const allLocked = selectedLayers.every(item => item.locked);
  const allFrames = selectedLayers.every(item => item.type === 'frame');
  const visibility = mixed('visible') ? 'mixed' : layer.visible ? 'visible' : 'hidden';
  const fieldManaged = (key: keyof DesignLayer) => (key === 'x' || key === 'y') ? managed?.position : key === 'width' ? managed?.width : key === 'height' ? managed?.height : false;
  const number = (key: keyof DesignLayer, value: number, label: string, prefix: string, min = -Infinity, max = Infinity) =>
    <PropertyField label={label} prefix={key === 'rotation' || key === 'cornerRadius' ? undefined : prefix}
      icon={key === 'rotation' ? 'rotation' : key === 'cornerRadius' ? 'radius' : undefined}
      numeric value={value} mixed={mixed(key)} disabled={disabled || fieldManaged(key)} onFocus={begin} onBlur={end}
      onChange={text => update({ [key]: Math.min(max, Math.max(min, Number(text))) }, false)} />;
  const setText = (patch: Partial<DesignLayer>, record = true) => {
    if (multiple) { update(patch, record); return; }
    const runs = layer.textRuns;
    const updated = runs?.map((run, i) => i === (runs.length > 1 ? 1 : 0) ? { ...run, ...patch } : run);
    update({ ...patch, ...(updated ? { textRuns: updated } : {}) }, record);
  };
  const swatch = (key: 'fill' | 'stroke', label: string, change: (color: string) => void) => <View>
    <ColorSwatch value={mixed(key) ? '#000000' : layer[key]} label={label} disabled={disabled} begin={begin} end={end} change={change} />
    {mixed(key) && <View pointerEvents="none" style={s.mixedSwatch}><Text style={s.mixedDash}>—</Text></View>}
  </View>;
  return <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <InspectorSection title={count > 1 ? `${count} layers` : layer.type[0].toUpperCase() + layer.type.slice(1)}
      action={<View style={s.layerActions}>
        <View style={s.visibilityControl}>
          <SegmentedControl label="Layer visibility" value={visibility}
            onChange={value => update({ visible: value === 'visible' })}
            options={[
              { value: 'visible', label: '', accessibilityLabel: 'Show selected', icon: 'eye' },
              { value: 'hidden', label: '', accessibilityLabel: 'Hide selected', icon: 'eyeOff' },
            ]} />
        </View>
        <EditorButton disabled={!multiple && inheritedLocked} label={!multiple && inheritedLocked ? 'Locked by parent' : allLocked ? 'Unlock selected' : 'Lock selected'} icon={allLocked || (!multiple && inheritedLocked) ? 'lock' : 'unlock'} iconOnly onPress={() => update({ locked: !allLocked })} />
      </View>}>
      {multiple ? <Text accessibilityLabel="Selection summary" style={ui.subtle}>{locked ? `${locked} locked · shared properties` : 'Shared properties'}{visibility === 'mixed' ? ' · Mixed visibility' : ''}</Text>
        : <PropertyField label="Layer name" value={layer.name} disabled={disabled} onFocus={begin} onBlur={end} onChange={name => update({ name }, false)} />}
    </InspectorSection>
    <InspectorSection title="Position">
      <View style={s.alignment}>{[alignmentOptions.slice(0, 3), alignmentOptions.slice(3)].map((group, index) =>
        <View key={index} style={s.alignmentGroup} accessibilityLabel={index === 0 ? 'Horizontal alignment' : 'Vertical alignment'}>{group.map(option =>
          <EditorButton key={option.value} label={option.label} icon={option.icon} iconOnly disabled={disabled || !canAlign || managed?.position} onPress={() => align(option.value)} />)}</View>)}</View>
      <View style={ui.fieldRow}>{number('x', layer.x, 'Position X', 'X')}{number('y', layer.y, 'Position Y', 'Y')}</View>
      {managed?.position && <Text style={[ui.subtle, { marginBottom: 8 }]}>Auto layout</Text>}
      <View style={ui.fieldRow}>{number('rotation', layer.rotation, 'Rotation degrees', '°')}
        <View style={s.flipGroup}>
          <EditorButton iconOnly icon="flipH" label="Flip horizontal" disabled={disabled || (multiple && !flip)} onPress={() => flip ? flip('x') : update({ scaleX: -layer.scaleX })} />
          <EditorButton iconOnly icon="flipV" label="Flip vertical" disabled={disabled || (multiple && !flip)} onPress={() => flip ? flip('y') : update({ scaleY: -layer.scaleY })} />
        </View></View>
      {positionControls}
    </InspectorSection>
    <InspectorSection title="Layout">
      <View style={ui.fieldRow}>{number('width', layer.width, 'Width', 'W', 4)}{number('height', layer.height, 'Height', 'H', 4)}</View>
      <View style={ui.fieldRow}>
        <PropertyField label="Scale X percent" prefix="SX" value={Math.round(layer.scaleX * 100)} mixed={mixed('scaleX')} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => update({ scaleX: Number(text) / 100 }, false)} />
        <PropertyField label="Scale Y percent" prefix="SY" value={Math.round(layer.scaleY * 100)} mixed={mixed('scaleY')} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => update({ scaleY: Number(text) / 100 }, false)} />
      </View>
      {!multiple && <SizeLimitsControls key={layer.id} layer={layer} disabled={disabled} update={update} begin={begin} end={end} />}
      {allFrames && <View style={s.toggleRow}><Text style={s.label}>Clip content{mixed('clip') ? ' · Mixed' : ''}</Text>{multiple
        ? <View style={{ width: 108 }}><SegmentedControl label="Clip selected frames" disabled={disabled} value={mixed('clip') ? 'mixed' : layer.clip ? 'on' : 'off'} onChange={value => update({ clip: value === 'on' })} options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} /></View>
        : <button type="button" role="switch" className="editor-switch" aria-label="Clip content" title="Clip content" aria-checked={!!layer.clip} disabled={disabled}
            onClick={() => update({ clip: !layer.clip })}
            onKeyDown={event => { if (event.code === 'Space') event.stopPropagation(); }}
            onKeyUp={event => { if (event.code === 'Space') event.stopPropagation(); }}>
            <span className="editor-switch-track" aria-hidden="true"><span /></span>
          </button>}</View>}
    </InspectorSection>
    {layoutControls}
    {!multiple && layer.type === 'text' && <InspectorSection title="Typography">
      <select aria-label="Font family" title="Font family" value={FONT_OPTIONS.some(font => font.value === layer.fontFamily) ? layer.fontFamily : 'Inter'} disabled={disabled}
        style={selectStyle} onChange={event => update({ fontFamily: event.target.value })}>
        {FONT_OPTIONS.map(font => <option key={font.value} value={font.value}>{font.label}</option>)}
      </select>
      <View style={ui.fieldRow}><PropertyField label="Font size" icon="fontSize" value={layer.fontSize ?? 32} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => setText({ fontSize: Math.max(1, Math.min(10_000, Number(text))) }, false)} />
        <PropertyField label="Font weight" icon="fontWeight" value={layer.fontWeight ?? '400'} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => setText({ fontWeight: String(Math.max(100, Math.min(900, Math.round(Number(text) / 100) * 100))) }, false)} /></View>
      <View style={ui.fieldRow}>
        <PropertyField label="Line height percent" icon="directionV" prefix="%" value={Math.round(textLineHeight(layer) * 100)} numeric disabled={disabled} onFocus={begin} onBlur={end}
          onChange={text => update({ lineHeight: Math.max(0.5, Math.min(4, Number(text) / 100)) }, false)} />
        <PropertyField label="Letter spacing" icon="distributeH" value={textLetterSpacing(layer)} numeric disabled={disabled} onFocus={begin} onBlur={end}
          onChange={text => update({ letterSpacing: Math.max(-100, Math.min(1000, Number(text))) }, false)} />
      </View>
      <select aria-label="Text sizing" title="Text sizing" value={layer.textSizing ?? 'fixed'} disabled={disabled} style={selectStyle}
        onChange={event => update({ textSizing: event.target.value as DesignLayer['textSizing'] })}>
        <option value="fixed">Fixed size</option><option value="auto-width">Auto width</option><option value="auto-height">Auto height</option>
      </select>
      <SegmentedControl disabled={disabled} label="Text alignment" value={layer.textAlign ?? 'left'} onChange={textAlign => !disabled && update({ textAlign })}
        options={[{ value: 'left', label: '', accessibilityLabel: 'Left', icon: 'textAlignLeft' }, { value: 'center', label: '', accessibilityLabel: 'Center', icon: 'textAlignCenter' }, { value: 'right', label: '', accessibilityLabel: 'Right', icon: 'textAlignRight' }]} />
      <TextInput accessibilityLabel="Text content" editable={!disabled} multiline value={layer.text ?? ''} onFocus={begin} onBlur={end}
        onChangeText={text => setText({ text }, false)} style={s.textContent} />
    </InspectorSection>}
    <InspectorSection title="Appearance">
      <View style={ui.fieldRow}>
        <PropertyField label="Opacity percent" icon="opacity" value={Math.round(layer.opacity * 100)} mixed={mixed('opacity')} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => update({ opacity: Math.max(0, Math.min(1, Number(text) / 100)) }, false)} />
        {number('cornerRadius', layer.cornerRadius, 'Corner radius', 'Radius', 0)}
      </View>
    </InspectorSection>
    <InspectorSection title="Fill">
      <PropertyField label="Fill color hex" value={layer.fill} mixed={mixed('fill')} disabled={disabled} onFocus={begin} onBlur={end} onChange={fill => setText({ fill: fill.startsWith('#') ? fill : '#' + fill }, false)}
        leading={swatch('fill', 'Choose fill color', fill => setText({ fill }, false))} />
    </InspectorSection>
    <InspectorSection title="Stroke">
      <View style={ui.fieldRow}><PropertyField label="Stroke color hex" value={layer.stroke} mixed={mixed('stroke')} disabled={disabled} onFocus={begin} onBlur={end} onChange={stroke => update({ stroke }, false)}
        leading={swatch('stroke', 'Choose stroke color', stroke => update({ stroke }, false))} />
        {number('strokeWidth', layer.strokeWidth, 'Stroke width', 'W', 0)}</View>
    </InspectorSection>
  </ScrollView>;
}
const selectStyle: CSSProperties = { width: '100%', minHeight: 36, padding: '6px 10px', border: '1px solid transparent', borderRadius: 8,
  marginBottom: 8, background: t.color.field, color: t.color.text, font: 'inherit', fontSize: 13, outlineColor: t.color.accent };
const s = StyleSheet.create({
  alignment: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  alignmentGroup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 3, borderRadius: 10, backgroundColor: t.color.field },
  flipGroup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: t.color.field, borderRadius: 8 },
  layerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  visibilityControl: { width: 80 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, minHeight: 36 },
  label: { fontSize: 13, color: t.color.text }, font: { minHeight: 36, paddingHorizontal: 12, borderRadius: 8, backgroundColor: t.color.field, marginBottom: 8, alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  textContent: { backgroundColor: t.color.field, borderRadius: 8, padding: 12, fontSize: 13, lineHeight: 19, marginTop: 8, minHeight: 76, color: t.color.text, borderWidth: 1, borderColor: 'transparent' },
  mixedSwatch: { position: 'absolute', inset: 0, backgroundColor: t.color.field, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.color.divider, borderRadius: 4 },
  mixedDash: { color: t.color.textSecondary, fontSize: 12 },
});
