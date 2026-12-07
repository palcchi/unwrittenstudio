import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/typography';
import { evaluateMotionLayer } from '../../domain/animation/evaluate';
import type { DesignLayer } from '../../domain/design/document';
import type { AnimatableProperty, MotionLayer } from '../../domain/motion/composition';
import { propertyState } from '../../domain/motion/propertyEditing';
import { PropertyField } from '../editor/EditorControls';
import { tokens as t } from '../../theme/tokens';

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
      const prefix = { x: 'X', y: 'Y', z: 'Z', scaleX: 'SX', scaleY: 'SY', rotation: '°', opacity: '%', anchorX: 'AX', anchorY: 'AY', rotationX: 'RX', rotationY: 'RY' }[property];
      return <View key={property} style={s.field}>
        <PropertyField label={`${label}${percent ? ' percent' : ''} at playhead`} prefix={prefix}
          numeric value={value[property] * (percent ? 100 : 1)} disabled={disabled}
          onFocus={() => { onSelectProperty(property); begin(); }} onBlur={end}
          onChange={text => {
            const number = Number(text) / (percent ? 100 : 1);
            if (Number.isFinite(number)) onChange(property, property === 'opacity' ? Math.max(0, Math.min(1, number)) : number);
          }} />
        <button type="button" className="motion-property-key" aria-label={`${state === 'keyed' ? 'Remove' : 'Add'} keyframe for ${label}`}
          title={`${label}: ${state === 'keyed' ? 'Keyframe at playhead' : state === 'animated' ? 'Animated' : 'Static'}${percent ? ' · Percent' : ''}${autoKey ? ' · Auto-key on' : ''}`}
          aria-pressed={state === 'keyed'} data-property-state={state} data-animatable-property={property} disabled={disabled}
          onClick={() => { onSelectProperty(property); onToggleKey(property); }}
          style={{ width: 28, minWidth: 28, margin: '3px 0', display: 'grid', placeItems: 'center', border: '1px solid transparent', borderRadius: 6,
            background: selectedProperty === property ? t.color.panel : 'transparent', boxShadow: selectedProperty === property ? '0 1px 3px rgba(24,24,28,.08)' : 'none', color: state === 'static' ? t.color.textMuted : t.color.accentText,
            cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1, outlineColor: t.color.accent }}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M8 2.5 13.5 8 8 13.5 2.5 8Z" fill={state === 'keyed' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
          </svg>
        </button>
      </View>;
    })}</View>)}
    <View style={s.row}><Text style={s.size}>W {Math.round(source?.width ?? 0)}</Text><Text style={s.size}>H {Math.round(source?.height ?? 0)}</Text></View>
  </View>;
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  field: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'stretch', backgroundColor: t.color.field, borderRadius: 8, paddingRight: 3 },
  size: { flex: 1, fontSize: 12, color: t.color.textSecondary, paddingHorizontal: 10, paddingTop: 4, fontVariant: ['tabular-nums'] },
});
