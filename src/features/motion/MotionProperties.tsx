import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/typography';
import { evaluateMotionLayer } from '../../domain/animation/evaluate';
import type { DesignLayer } from '../../domain/design/document';
import type { AnimatableProperty, MotionLayer } from '../../domain/motion/composition';
import { propertyState } from '../../domain/motion/propertyEditing';
import { PropertyField } from '../editor/EditorControls';

export const motionPropertyLabel = (property: AnimatableProperty) => ({
  x: 'Position X', y: 'Position Y', scaleX: 'Scale X', scaleY: 'Scale Y', rotation: 'Rotation',
  opacity: 'Opacity', anchorX: 'Anchor X', anchorY: 'Anchor Y', z: 'Position Z', rotationX: 'Rotation X', rotationY: 'Rotation Y',
}[property]);

type Props = {
  layer: MotionLayer; source: DesignLayer | null; time: number; frameRate: number; classic3D: boolean;
  autoKey: boolean; selectedProperty: AnimatableProperty;
  onSelectProperty: (property: AnimatableProperty) => void;
  onChange: (property: AnimatableProperty, value: number) => void;
  onToggleKey: (property: AnimatableProperty) => void;
  begin: () => void; end: () => void;
};

/** The diamond is a property state, not a second general-purpose value editor.
 * Empty gray = static, outline blue = animated, solid blue = keyed here. */
export function MotionProperties({ layer, source, time, frameRate, classic3D, autoKey, selectedProperty,
  onSelectProperty, onChange, onToggleKey, begin, end }: Props) {
  const value = evaluateMotionLayer(layer, source, time);
  const disabled = layer.locked || layer.orphaned;
  const rows: AnimatableProperty[][] = [['x', 'y'], ['scaleX', 'scaleY'], ['rotation', 'opacity'], ['anchorX', 'anchorY'],
    ...(classic3D && layer.is3D ? [['z'], ['rotationX', 'rotationY']] as AnimatableProperty[][] : [])];
  return <View>
    {rows.map(row => <View key={row[0]} style={s.row}>{row.map(property => {
      const state = propertyState(layer, property, time, frameRate);
      const label = motionPropertyLabel(property);
      const percent = property === 'opacity' || property === 'scaleX' || property === 'scaleY';
      const prefix = { x: 'X', y: 'Y', z: 'Z', scaleX: 'SX %', scaleY: 'SY %', rotation: '°', opacity: '%', anchorX: 'AX', anchorY: 'AY', rotationX: 'RX', rotationY: 'RY' }[property];
      return <View key={property} style={s.field}>
        <PropertyField label={`${label}${percent ? ' percent' : ''} at playhead`} prefix={prefix}
          numeric value={value[property] * (percent ? 100 : 1)} disabled={disabled}
          onFocus={() => { onSelectProperty(property); begin(); }} onBlur={end}
          onChange={text => {
            const number = Number(text) / (percent ? 100 : 1);
            if (Number.isFinite(number)) onChange(property, property === 'opacity' ? Math.max(0, Math.min(1, number)) : number);
          }} />
        <button type="button" aria-label={`${state === 'keyed' ? 'Remove' : 'Add'} keyframe for ${label}`}
          title={`${label}: ${state === 'keyed' ? 'Keyframe at playhead' : state === 'animated' ? 'Animated' : 'Static'}`}
          aria-pressed={state === 'keyed'} data-property-state={state} data-animatable-property={property} disabled={disabled}
          onClick={() => { onSelectProperty(property); onToggleKey(property); }}
          style={{ width: 26, minWidth: 26, border: 0, background: selectedProperty === property ? '#E5F4FF' : 'transparent', color: state === 'static' ? '#888' : '#007BE5', fontSize: 18, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1 }}>
          {state === 'keyed' ? '◆' : '◇'}
        </button>
      </View>;
    })}</View>)}
    <View style={s.row}><Text style={s.size}>W {Math.round(source?.width ?? 0)}</Text><Text style={s.size}>H {Math.round(source?.height ?? 0)}</Text></View>
    <Text style={s.note}>{autoKey ? 'Auto-key is on. Changes record keyframes.' : 'Static until keyed. Animated properties record changes at the playhead.'}</Text>
  </View>;
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  field: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'stretch' },
  size: { flex: 1, fontSize: 11, color: '#737373', padding: 6 },
  note: { fontSize: 10, color: '#737373', lineHeight: 15, marginTop: 2 },
});
