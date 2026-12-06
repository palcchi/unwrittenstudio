import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import type { DesignLayer } from '../../domain/design/document';
import { Text, TextInput } from '../../theme/typography';
import { tokens as t } from '../../theme/tokens';
import { ColorSwatch } from '../editor/ColorSwatch';
import { EditorButton, InspectorSection, PropertyField, SegmentedControl, editorStyles as ui } from '../editor/EditorControls';
import type { IconName } from '../../theme/icons';

type Alignment = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export const alignmentOptions: { value: Alignment; icon: IconName; label: string }[] = [
  { value: 'left', icon: 'alignLeft', label: 'Align left' }, { value: 'centerX', icon: 'alignCenterH', label: 'Align centerX' },
  { value: 'right', icon: 'alignRight', label: 'Align right' }, { value: 'top', icon: 'alignTop', label: 'Align top' },
  { value: 'centerY', icon: 'alignCenterV', label: 'Align centerY' }, { value: 'bottom', icon: 'alignBottom', label: 'Align bottom' },
];
type Props = { canAlign?: boolean; inheritedLocked?: boolean; layer: DesignLayer; count: number; update: (patch: Partial<DesignLayer>, record?: boolean) => void;
  begin: () => void; end: () => void; align: (value: Alignment) => void; duplicate: () => void; remove: () => void; reorder: (dir: 1 | -1) => void };
export function DesignInspector({ canAlign = true, inheritedLocked = false, layer, count, update, begin, end, align, duplicate, remove, reorder }: Props) {
  const disabled = layer.locked || inheritedLocked;
  const number = (key: keyof DesignLayer, value: number, label: string, prefix: string, min = -Infinity, max = Infinity) =>
    <PropertyField label={label} prefix={prefix} numeric value={value} disabled={disabled} onFocus={begin} onBlur={end}
      onChange={text => update({ [key]: Math.min(max, Math.max(min, Number(text))) }, false)} />;
  const setText = (patch: Partial<DesignLayer>, record = true) => {
    const runs = layer.textRuns;
    const updated = runs?.map((run, i) => i === (runs.length > 1 ? 1 : 0) ? { ...run, ...patch } : run);
    update({ ...patch, ...(updated ? { textRuns: updated } : {}) }, record);
  };
  return <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <InspectorSection title={count > 1 ? `${count} layers selected` : layer.type[0].toUpperCase() + layer.type.slice(1)}
      action={<EditorButton disabled={inheritedLocked} label={inheritedLocked ? 'Locked by parent' : layer.locked ? 'Unlock selected' : 'Lock selected'} icon={inheritedLocked || layer.locked ? 'lock' : 'unlock'} iconOnly onPress={() => update({ locked: !layer.locked })} />}>
      <PropertyField label="Layer name" value={layer.name} disabled={disabled} onFocus={begin} onBlur={end} onChange={name => update({ name }, false)} />
      <View style={s.visibility}>
        <Text style={s.label}>Visibility</Text>
        <View style={s.visibilityControl}>
          <SegmentedControl label="Layer visibility" value={layer.visible ? 'visible' : 'hidden'}
            onChange={value => update({ visible: value === 'visible' })}
            options={[
              { value: 'visible', label: '', accessibilityLabel: 'Show selected', icon: 'eye' },
              { value: 'hidden', label: '', accessibilityLabel: 'Hide selected', icon: 'eyeOff' },
            ]} />
        </View>
      </View>
    </InspectorSection>
    <InspectorSection title="Position">
      <View style={s.alignment}>{alignmentOptions.map(option =>
        <EditorButton key={option.value} label={option.label} icon={option.icon} iconOnly disabled={disabled || !canAlign} onPress={() => align(option.value)} />)}</View>
      <View style={ui.fieldRow}>{number('x', layer.x, 'Position X', 'X')}{number('y', layer.y, 'Position Y', 'Y')}</View>
      <View style={ui.fieldRow}>{number('rotation', layer.rotation, 'Rotation degrees', '°')}
        <View style={[ui.row, { flex: 1, justifyContent: 'space-around', backgroundColor: t.color.field, borderRadius: 5 }]}>
          <EditorButton iconOnly icon="flipH" label="Flip horizontal" disabled={disabled} onPress={() => update({ scaleX: -layer.scaleX })} />
          <EditorButton iconOnly icon="flipV" label="Flip vertical" disabled={disabled} onPress={() => update({ scaleY: -layer.scaleY })} />
        </View></View>
    </InspectorSection>
    <InspectorSection title="Layout">
      <View style={ui.fieldRow}>{number('width', layer.width, 'Width', 'W', 4)}{number('height', layer.height, 'Height', 'H', 4)}</View>
      <View style={ui.fieldRow}>
        <PropertyField label="Scale X percent" prefix="SX %" value={Math.round(layer.scaleX * 100)} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => update({ scaleX: Number(text) / 100 }, false)} />
        <PropertyField label="Scale Y percent" prefix="SY %" value={Math.round(layer.scaleY * 100)} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => update({ scaleY: Number(text) / 100 }, false)} />
      </View>
      {layer.type === 'frame' && <View style={s.toggleRow}><Text style={s.label}>Clip content</Text><Switch accessibilityLabel="Clip content" disabled={disabled} value={!!layer.clip} onValueChange={clip => update({ clip })} trackColor={{ true: t.color.primary }} /></View>}
    </InspectorSection>
    {layer.type === 'text' && <InspectorSection title="Typography">
      <View style={s.font}><Text style={s.label}>Inter</Text><Text style={ui.subtle}>Aa</Text></View>
      <View style={ui.fieldRow}><PropertyField label="Font size" prefix="Size" value={layer.fontSize ?? 32} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => setText({ fontSize: Math.max(1, Number(text)) }, false)} />
        <PropertyField label="Font weight" prefix="Weight" value={layer.fontWeight ?? '400'} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => setText({ fontWeight: String(Math.max(100, Math.min(900, Math.round(Number(text) / 100) * 100))) }, false)} /></View>
      <SegmentedControl disabled={disabled} label="Text alignment" value={layer.textAlign ?? 'left'} onChange={textAlign => !disabled && update({ textAlign })}
        options={[{ value: 'left', label: 'Left', icon: 'alignLeft' }, { value: 'center', label: 'Center', icon: 'alignCenterH' }, { value: 'right', label: 'Right', icon: 'alignRight' }]} />
      <TextInput accessibilityLabel="Text content" editable={!disabled} multiline value={layer.text ?? ''} onFocus={begin} onBlur={end}
        onChangeText={text => setText({ text }, false)} style={s.textContent} />
    </InspectorSection>}
    <InspectorSection title="Appearance">
      <View style={ui.fieldRow}>
        <PropertyField label="Opacity percent" prefix="Opacity %" value={Math.round(layer.opacity * 100)} numeric disabled={disabled} onFocus={begin} onBlur={end} onChange={text => update({ opacity: Math.max(0, Math.min(1, Number(text) / 100)) }, false)} />
        {number('cornerRadius', layer.cornerRadius, 'Corner radius', 'Radius', 0)}
      </View>
    </InspectorSection>
    <InspectorSection title="Fill">
      <PropertyField label="Fill color hex" value={layer.fill} disabled={disabled} onFocus={begin} onBlur={end} onChange={fill => setText({ fill: fill.startsWith('#') ? fill : '#' + fill }, false)}
        leading={<ColorSwatch value={layer.fill} label="Choose fill color" disabled={disabled} begin={begin} end={end} change={fill => setText({ fill }, false)} />} />
    </InspectorSection>
    <InspectorSection title="Stroke">
      <View style={ui.fieldRow}><PropertyField label="Stroke color hex" value={layer.stroke} disabled={disabled} onFocus={begin} onBlur={end} onChange={stroke => update({ stroke }, false)}
        leading={<ColorSwatch value={layer.stroke} label="Choose stroke color" disabled={disabled} begin={begin} end={end} change={stroke => update({ stroke }, false)} />} />
        {number('strokeWidth', layer.strokeWidth, 'Stroke width', 'Width', 0)}</View>
    </InspectorSection>
    <InspectorSection title="Arrange">
      <View style={s.arrange}><EditorButton label="Send back" icon="layers" disabled={disabled} onPress={() => reorder(-1)} />
        <EditorButton label="Bring forward" icon="layers" disabled={disabled} onPress={() => reorder(1)} /></View>
      <View style={s.arrange}><EditorButton label="Duplicate layer" icon="duplicate" onPress={duplicate} />
        <EditorButton label={count > 1 ? 'Delete layers' : 'Delete layer'} icon="trash" disabled={disabled} onPress={remove} /></View>
    </InspectorSection>
  </ScrollView>;
}
const s = StyleSheet.create({
  alignment: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: t.color.field, borderRadius: t.layout.radiusField, padding: 2, marginBottom: 10 },
  visibility: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  visibilityControl: { width: 82 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6 },
  label: { fontSize: 12, color: t.color.text }, font: { backgroundColor: t.color.field, borderRadius: 5, padding: 10, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between' },
  textContent: { backgroundColor: t.color.field, borderRadius: 5, padding: 12, fontSize: 12, marginTop: 10, minHeight: 72, color: t.color.text },
  swatch: { width: 28, height: 28, borderRadius: 6, borderWidth: 1, borderColor: t.color.divider },
  arrange: { flexDirection: 'row', justifyContent: 'space-between' },
});
