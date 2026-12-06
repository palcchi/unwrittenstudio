import { StyleSheet, View } from 'react-native';
import { tokens as t } from '../../theme/tokens';

export function CanvasGrid() {
  return <View pointerEvents="none" style={s.grid}>
    <svg width="100%" height="100%" aria-hidden="true" focusable="false"><defs><pattern id="canvas-dots" width={18} height={18} patternUnits="userSpaceOnUse">
      <circle cx={1} cy={1} r={0.85} fill="#777777" opacity={0.25} />
    </pattern></defs><rect width="100%" height="100%" fill="url(#canvas-dots)" /></svg>
  </View>;
}

const s = StyleSheet.create({
  grid: { ...StyleSheet.absoluteFill, borderRadius: t.layout.radiusCard, overflow: 'hidden' },
});
