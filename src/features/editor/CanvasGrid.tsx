import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { tokens as t } from '../../theme/tokens';

export function CanvasGrid() {
  return <View pointerEvents="none" style={s.grid}>
    <Svg width="100%" height="100%"><Defs><Pattern id="canvas-dots" width={18} height={18} patternUnits="userSpaceOnUse">
      <Circle cx={1} cy={1} r={0.85} fill="#777777" opacity={0.25} />
    </Pattern></Defs><Rect width="100%" height="100%" fill="url(#canvas-dots)" /></Svg>
  </View>;
}

const s = StyleSheet.create({
  grid: { ...StyleSheet.absoluteFill, borderRadius: t.layout.radiusCard, overflow: 'hidden' },
});
