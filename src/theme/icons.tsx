// Dependency-free line-icon set for Unwritten Studio chrome.
// Replaces ad-hoc unicode glyphs (geometric shapes, arrows, dots) with one
// consistent stroke style drawn from react-native primitives (web + native).
// Canvas content (layer fills, keyframe diamonds on tracks) is NOT iconized:
// diamonds on the timeline and axis labels are domain visuals, kept as-is.
import { View } from 'react-native';
import { Text } from './typography';
import { tokens as t } from './tokens';

export type IconName =
  | 'frame' | 'rect' | 'ellipse' | 'line' | 'text'
  | 'eye' | 'eyeOff' | 'lock' | 'unlock'
  | 'plus' | 'minus' | 'x' | 'check'
  | 'chevL' | 'chevR' | 'chevD' | 'chevU'
  | 'play' | 'pause' | 'stop' | 'skipBack' | 'skipFwd'
  | 'clock' | 'layers' | 'layout' | 'grid' | 'list' | 'dots' | 'sync' | 'cube' | 'diamond'
  | 'star' | 'search' | 'pen' | 'image' | 'hand' | 'comment' | 'move' | 'help' | 'external' | 'draft' | 'community';

type Props = { name: IconName; size?: number; color?: string };

export function Icon({ name, size = 14, color = t.color.textSecondary }: Props) {
  const s = size;
  const sw = Math.max(1.25, Math.round((s / 8) * 10) / 10);
  const bar = (w: number, h = sw) => ({
    width: w,
    height: h,
    backgroundColor: color,
    borderRadius: h / 2,
  });
  const box: object = { width: s, height: s, alignItems: 'center', justifyContent: 'center' };

  switch (name) {
    case 'frame':
      return (
        <View style={box}>
          <View style={{ width: s * 0.78, height: s * 0.78, borderWidth: sw, borderColor: color, borderRadius: 2, alignItems: 'flex-start', justifyContent: 'flex-start', padding: 1.5 }}>
            <View style={{ width: s * 0.2, height: s * 0.2, backgroundColor: color, borderRadius: 1 }} />
          </View>
        </View>
      );
    case 'rect':
      return (
        <View style={box}>
          <View style={{ width: s * 0.84, height: s * 0.6, borderWidth: sw, borderColor: color, borderRadius: 2 }} />
        </View>
      );
    case 'ellipse':
      return (
        <View style={box}>
          <View style={{ width: s * 0.76, height: s * 0.76, borderWidth: sw, borderColor: color, borderRadius: s * 0.38 }} />
        </View>
      );
    case 'line':
      return (
        <View style={box}>
          <View style={[bar(s * 0.85), { transform: [{ rotate: '-32deg' }] }]} />
        </View>
      );
    case 'text':
      return (
        <View style={box}>
          <Text style={{ fontSize: s * 0.92, fontWeight: '800', color, lineHeight: s }}>T</Text>
        </View>
      );
    case 'eye':
      return (
        <View style={box}>
          <View style={{ width: s * 0.95, height: s * 0.66, borderWidth: sw, borderColor: color, borderRadius: s * 0.33, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: s * 0.26, height: s * 0.26, backgroundColor: color, borderRadius: s * 0.13 }} />
          </View>
        </View>
      );
    case 'eyeOff':
      return (
        <View style={box}>
          <View style={{ width: s * 0.95, height: s * 0.66, borderWidth: sw, borderColor: color, borderRadius: s * 0.33, alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
            <View style={{ width: s * 0.26, height: s * 0.26, backgroundColor: color, borderRadius: s * 0.13 }} />
          </View>
          <View style={[bar(s * 1.02), { position: 'absolute', transform: [{ rotate: '-38deg' }] }]} />
        </View>
      );
    case 'lock':
      return (
        <View style={[box, { flexDirection: 'column' }]}>
          <View style={{ width: s * 0.44, height: s * 0.36, borderWidth: sw, borderColor: color, borderBottomWidth: 0, borderTopLeftRadius: s * 0.22, borderTopRightRadius: s * 0.22 }} />
          <View style={{ width: s * 0.64, height: s * 0.46, borderWidth: sw, borderColor: color, borderRadius: 2, marginTop: -0.5 }} />
        </View>
      );
    case 'unlock':
      return (
        <View style={[box, { flexDirection: 'column' }]}>
          <View style={{ width: s * 0.44, height: s * 0.32, borderWidth: sw, borderColor: color, borderBottomWidth: 0, borderRightWidth: 0, borderTopLeftRadius: s * 0.22, marginLeft: -s * 0.2 }} />
          <View style={{ width: s * 0.64, height: s * 0.46, borderWidth: sw, borderColor: color, borderRadius: 2, marginTop: -0.5 }} />
        </View>
      );
    case 'plus':
      return (
        <View style={box}>
          <View style={bar(s * 0.72)} />
          <View style={[bar(s * 0.72), { position: 'absolute', transform: [{ rotate: '90deg' }] }]} />
        </View>
      );
    case 'minus':
      return (
        <View style={box}>
          <View style={bar(s * 0.72)} />
        </View>
      );
    case 'x':
      return (
        <View style={box}>
          <View style={[bar(s * 0.78), { position: 'absolute', transform: [{ rotate: '45deg' }] }]} />
          <View style={[bar(s * 0.78), { position: 'absolute', transform: [{ rotate: '-45deg' }] }]} />
        </View>
      );
    case 'check':
      return (
        <View style={[box, { flexDirection: 'row', alignItems: 'center' }]}>
          <View style={[bar(s * 0.34), { transform: [{ rotate: '42deg' }], marginRight: -s * 0.06, marginTop: s * 0.12 }]} />
          <View style={[bar(s * 0.62), { transform: [{ rotate: '-48deg' }], marginTop: -s * 0.06 }]} />
        </View>
      );
    case 'chevL':
    case 'chevR':
    case 'chevD':
    case 'chevU': {
      const flip = name === 'chevL' ? -1 : 1;
      const down = name === 'chevD';
      if (name === 'chevU') {
        return (
          <View style={box}>
            <View style={[bar(s * 0.52), { transform: [{ rotate: '45deg' }], marginBottom: -sw / 2 }]} />
            <View style={[bar(s * 0.52), { transform: [{ rotate: '-45deg' }], marginTop: -sw / 2 }]} />
          </View>
        );
      }
      return (
        <View style={box}>
          <View style={[bar(s * 0.52), { transform: down ? [{ rotate: '45deg' }, { translateX: -s * 0.1 }] : [{ rotate: `${45 * flip}deg` }], marginBottom: down ? 0 : -sw / 2 }]} />
          <View style={[bar(s * 0.52), { transform: down ? [{ rotate: '-45deg' }, { translateX: s * 0.1 }] : [{ rotate: `${-45 * flip}deg` }], marginTop: down ? -sw : -sw / 2 }]} />
        </View>
      );
    }
    case 'play':
      return (
        <View style={box}>
          <View style={{ width: 0, height: 0, borderTopWidth: s * 0.32, borderTopColor: 'transparent', borderBottomWidth: s * 0.32, borderBottomColor: 'transparent', borderLeftWidth: s * 0.52, borderLeftColor: color, marginLeft: s * 0.08 }} />
        </View>
      );
    case 'pause':
      return (
        <View style={[box, { flexDirection: 'row', gap: s * 0.22 }]}>
          <View style={bar(sw * 1.5, s * 0.66)} />
          <View style={bar(sw * 1.5, s * 0.66)} />
        </View>
      );
    case 'skipBack':
      return (
        <View style={[box, { flexDirection: 'row', alignItems: 'center' }]}>
          <View style={bar(sw * 1.5, s * 0.66)} />
          <View style={{ width: 0, height: 0, borderTopWidth: s * 0.3, borderTopColor: 'transparent', borderBottomWidth: s * 0.3, borderBottomColor: 'transparent', borderRightWidth: s * 0.48, borderRightColor: color, marginLeft: s * 0.08 }} />
        </View>
      );
    case 'skipFwd':
      return (
        <View style={[box, { flexDirection: 'row', alignItems: 'center' }]}>
          <View style={{ width: 0, height: 0, borderTopWidth: s * 0.3, borderTopColor: 'transparent', borderBottomWidth: s * 0.3, borderBottomColor: 'transparent', borderLeftWidth: s * 0.48, borderLeftColor: color, marginRight: s * 0.08 }} />
          <View style={bar(sw * 1.5, s * 0.66)} />
        </View>
      );
    case 'clock':
      return (
        <View style={box}>
          <View style={{ width: s * 0.82, height: s * 0.82, borderWidth: sw, borderColor: color, borderRadius: s * 0.41, alignItems: 'center', justifyContent: 'center' }}>
            <View style={[bar(sw, s * 0.3), { position: 'absolute', top: s * 0.1 }]} />
            <View style={[bar(s * 0.24, sw), { position: 'absolute', right: s * 0.12, top: s * 0.36 }]} />
          </View>
        </View>
      );
    case 'layers':
      return (
        <View style={[box, { flexDirection: 'column' }]}>
          <View style={{ width: s * 0.4, height: s * 0.4, borderWidth: sw, borderColor: color, transform: [{ rotate: '45deg' }], borderRadius: 1 }} />
          <View style={{ width: s * 0.4, height: s * 0.4, borderWidth: sw, borderColor: color, transform: [{ rotate: '45deg' }], borderRadius: 1, marginTop: -s * 0.14 }} />
        </View>
      );
    case 'grid':
      return (
        <View style={[box, { flexDirection: 'row', flexWrap: 'wrap', gap: s * 0.12, width: s * 0.8, height: s * 0.8, alignContent: 'center', justifyContent: 'center' }]}>
          {[0, 1, 2, 3].map((i) => <View key={i} style={{ width: s * 0.32, height: s * 0.32, backgroundColor: color, borderRadius: 1.5 }} />)}
        </View>
      );
    case 'list':
      return (
        <View style={[box, { flexDirection: 'column', gap: s * 0.18, alignItems: 'flex-start', paddingLeft: s * 0.1 }]}>
          {[0.8, 0.62, 0.72].map((w, i) => <View key={i} style={bar(s * w)} />)}
        </View>
      );
    case 'dots':
      return (
        <View style={[box, { flexDirection: 'row', gap: s * 0.18 }]}>
          {[0, 1, 2].map((i) => <View key={i} style={{ width: sw * 1.7, height: sw * 1.7, backgroundColor: color, borderRadius: sw }} />)}
        </View>
      );
    case 'sync':
      return (
        <View style={box}>
          <View style={{ width: s * 0.78, height: s * 0.78, borderWidth: sw, borderColor: color, borderTopColor: 'transparent', borderRadius: s * 0.39, transform: [{ rotate: '40deg' }] }} />
          <View style={{ position: 'absolute', top: s * 0.02, right: s * 0.04, width: 0, height: 0, borderLeftWidth: s * 0.2, borderLeftColor: 'transparent', borderRightWidth: s * 0.2, borderRightColor: 'transparent', borderBottomWidth: s * 0.3, borderBottomColor: color }} />
        </View>
      );
    case 'cube':
      return (
        <View style={box}>
          <View style={{ position: 'absolute', width: s * 0.56, height: s * 0.56, borderWidth: sw, borderColor: color, borderRadius: 1.5, top: s * 0.06, left: s * 0.06, opacity: 0.55 }} />
          <View style={{ position: 'absolute', width: s * 0.56, height: s * 0.56, borderWidth: sw, borderColor: color, borderRadius: 1.5, bottom: s * 0.06, right: s * 0.06, backgroundColor: t.color.panel }} />
        </View>
      );
    case 'diamond':
      return (
        <View style={box}>
          <View style={{ width: s * 0.55, height: s * 0.55, backgroundColor: color, transform: [{ rotate: '45deg' }], borderRadius: 1 }} />
        </View>
      );
    case 'stop':
      return (
        <View style={box}>
          <View style={{ width: s * 0.52, height: s * 0.52, borderWidth: sw, borderColor: color, borderRadius: 1.5 }} />
        </View>
      );
    case 'star':
      return (
        <View style={box}>
          <View style={{ width: s * 0.72, height: s * 0.72, borderWidth: sw, borderColor: color, borderRadius: s * 0.1, transform: [{ rotate: '45deg' }] }} />
          <View style={{ position: 'absolute', width: s * 0.2, height: s * 0.2, backgroundColor: t.color.panel, borderRadius: s * 0.1 }} />
        </View>
      );
    case 'search':
      return (
        <View style={box}>
          <View style={{ width: s * 0.58, height: s * 0.58, borderWidth: sw, borderColor: color, borderRadius: s * 0.29, marginLeft: -s * 0.08, marginTop: -s * 0.08 }} />
          <View style={[bar(s * 0.34), { transform: [{ rotate: '45deg' }], marginLeft: s * 0.4, marginTop: -s * 0.02 }]} />
        </View>
      );
    case 'pen':
      return (
        <View style={box}>
          <View style={[bar(s * 0.72), { transform: [{ rotate: '-45deg' }] }]} />
          <View style={{ position: 'absolute', right: s * 0.08, bottom: s * 0.1, width: s * 0.22, height: s * 0.22, borderWidth: sw, borderColor: color, borderRadius: 1, transform: [{ rotate: '45deg' }] }} />
        </View>
      );
    case 'image':
      return (
        <View style={box}>
          <View style={{ width: s * 0.84, height: s * 0.64, borderWidth: sw, borderColor: color, borderRadius: 2, alignItems: 'flex-start', justifyContent: 'flex-end', padding: 1.5 }}>
            <View style={{ width: s * 0.3, height: s * 0.2, backgroundColor: color, borderRadius: 1, opacity: 0.55 }} />
          </View>
          <View style={{ position: 'absolute', top: s * 0.22, left: s * 0.24, width: s * 0.16, height: s * 0.16, backgroundColor: color, borderRadius: s * 0.08 }} />
        </View>
      );
    case 'hand':
      return (
        <View style={box}>
          <View style={{ width: s * 0.62, height: s * 0.5, borderWidth: sw, borderColor: color, borderRadius: s * 0.16, marginTop: s * 0.16 }} />
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ position: 'absolute', top: s * 0.06, left: s * (0.2 + i * 0.2), width: sw, height: s * 0.4, backgroundColor: color, borderRadius: sw / 2 }} />
          ))}
        </View>
      );
    case 'comment':
      return (
        <View style={box}>
          <View style={{ width: s * 0.8, height: s * 0.6, borderWidth: sw, borderColor: color, borderRadius: 2.5 }} />
          <View style={{ position: 'absolute', bottom: s * 0.08, left: s * 0.24, width: 0, height: 0, borderTopWidth: s * 0.18, borderTopColor: color, borderLeftWidth: s * 0.12, borderLeftColor: 'transparent', borderRightWidth: s * 0.12, borderRightColor: 'transparent' }} />
        </View>
      );
    case 'move':
      return (
        <View style={box}>
          <View style={[bar(s * 0.8), { position: 'absolute' }]} />
          <View style={[bar(s * 0.8), { position: 'absolute', transform: [{ rotate: '90deg' }] }]} />
          <View style={{ position: 'absolute', left: s * 0.02, width: 0, height: 0, borderTopWidth: s * 0.16, borderTopColor: 'transparent', borderBottomWidth: s * 0.16, borderBottomColor: 'transparent', borderRightWidth: s * 0.24, borderRightColor: color }} />
          <View style={{ position: 'absolute', right: s * 0.02, width: 0, height: 0, borderTopWidth: s * 0.16, borderTopColor: 'transparent', borderBottomWidth: s * 0.16, borderBottomColor: 'transparent', borderLeftWidth: s * 0.24, borderLeftColor: color }} />
        </View>
      );
    case 'help':
      return (
        <View style={box}>
          <Text style={{ fontSize: s * 0.9, fontWeight: '700', color, lineHeight: s }}>?</Text>
        </View>
      );
    case 'external':
      return (
        <View style={box}>
          <View style={{ width: s * 0.66, height: s * 0.66, borderWidth: sw, borderColor: color, borderRadius: 2 }} />
          <View style={[bar(s * 0.4), { position: 'absolute', top: s * 0.1, right: s * 0.06, transform: [{ rotate: '-45deg' }] }]} />
        </View>
      );
    case 'draft':
      return (
        <View style={box}>
          <View style={{ width: s * 0.7, height: s * 0.82, borderWidth: sw, borderColor: color, borderRadius: 1.5 }}>
            {[0.5, 0.5, 0.36].map((w, i) => (
              <View key={i} style={{ width: s * w, height: Math.max(1, sw * 0.8), backgroundColor: color, borderRadius: 1, marginLeft: s * 0.08, marginTop: s * 0.1 }} />
            ))}
          </View>
        </View>
      );
    case 'community':
      return (
        <View style={[box, { flexDirection: 'row', gap: 1 }]}>
          {[0, 1].map((i) => (
            <View key={i} style={{ alignItems: 'center' }}>
              <View style={{ width: s * 0.26, height: s * 0.26, backgroundColor: color, borderRadius: s * 0.13 }} />
              <View style={{ width: s * 0.36, height: s * 0.24, borderWidth: sw, borderColor: color, borderRadius: s * 0.12, marginTop: 1 }} />
            </View>
          ))}
        </View>
      );
  }
}
