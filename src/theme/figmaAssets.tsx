import type { ComponentType } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import type { SvgProps } from 'react-native-svg';
import { Icon as FallbackIcon, type IconName } from './icons';

import DesignDown14 from '../../assets/figma/design/fc68b.svg';
import DesignDown12 from '../../assets/figma/design/5c689.svg';
import DesignSearch from '../../assets/figma/design/7cf28.svg';
import DesignPlus15 from '../../assets/figma/design/e3e14.svg';
import DesignPlus14 from '../../assets/figma/design/d553b.svg';
import DesignFrame16 from '../../assets/figma/design/8c630.svg';
import DesignFrame20 from '../../assets/figma/design/6c2b5.svg';
import DesignText14Selected from '../../assets/figma/design/682b1.svg';
import DesignText14 from '../../assets/figma/design/cd7ed.svg';
import DesignText20 from '../../assets/figma/design/1c281.svg';
import DesignEye from '../../assets/figma/design/d1e0e.svg';
import DesignRect14 from '../../assets/figma/design/a02f6.svg';
import DesignRect20 from '../../assets/figma/design/f8a2e.svg';
import DesignImage14 from '../../assets/figma/design/f073a.svg';
import DesignImage20 from '../../assets/figma/design/72838.svg';
import DesignLayout from '../../assets/figma/design/e1679.svg';
import DesignPlay from '../../assets/figma/design/82dae.svg';
import DesignCursor from '../../assets/figma/design/f0e7c.svg';
import DesignPen from '../../assets/figma/design/fdf13.svg';
import DesignHand from '../../assets/figma/design/10e3c.svg';
import DesignComment from '../../assets/figma/design/121cf.svg';

import MotionDown from '../../assets/figma/motion/fc68b.svg';
import MotionPlus from '../../assets/figma/motion/d553b.svg';
import MotionFrame from '../../assets/figma/motion/87850.svg';
import MotionText from '../../assets/figma/motion/56175.svg';
import MotionTextAlt from '../../assets/figma/motion/cd7ed.svg';
import MotionEye from '../../assets/figma/motion/b21f1.svg';
import MotionRect14 from '../../assets/figma/motion/a02f6.svg';
import MotionRect13 from '../../assets/figma/motion/98927.svg';
import MotionDiamond13A from '../../assets/figma/motion/217de.svg';
import MotionDiamond13B from '../../assets/figma/motion/ab193.svg';
import MotionDiamond17 from '../../assets/figma/motion/4b922.svg';
import MotionDiamond18 from '../../assets/figma/motion/a3b2e.svg';
import MotionSkip from '../../assets/figma/motion/89d8a.svg';
import MotionPlay from '../../assets/figma/motion/556a4.svg';
import MotionStop from '../../assets/figma/motion/9694c.svg';
import MotionEasingCurveSvg from '../../assets/figma/motion/45728.svg';

type SvgComponent = ComponentType<SvgProps>;
type Asset = { Svg: SvgComponent; width: number; height: number };
type Props = {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
};

const asset = (Svg: SvgComponent, width: number, height = width): Asset => ({ Svg, width, height });

function renderAsset(item: Asset, size: number, style?: StyleProp<ViewStyle>) {
  const Svg = item.Svg;
  const scale = size / item.width;
  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center', overflow: 'visible' }, style]}>
      <Svg style={{ transform: [{ scale }] }} />
    </View>
  );
}

function designAsset(name: IconName, size: number, color?: string): Asset | null {
  switch (name) {
    case 'chevD': return size <= 12 ? asset(DesignDown12, 12) : asset(DesignDown14, 14);
    case 'search': return asset(DesignSearch, 16);
    case 'plus': return size >= 15 ? asset(DesignPlus15, 15) : size >= 14 ? asset(DesignPlus14, 14) : null;
    case 'frame': return size >= 18 ? asset(DesignFrame20, 20) : asset(DesignFrame16, 16);
    case 'text': return size >= 18 ? asset(DesignText20, 20) : asset(color === '#171717' ? DesignText14Selected : DesignText14, 14);
    case 'eye': return asset(DesignEye, 14);
    case 'rect': return size >= 18 ? asset(DesignRect20, 20) : asset(DesignRect14, 14);
    case 'image': return size >= 18 ? asset(DesignImage20, 20) : asset(DesignImage14, 14);
    case 'layout': return asset(DesignLayout, 16);
    case 'play': return asset(DesignPlay, 18);
    case 'move': return asset(DesignCursor, 20);
    case 'pen': return asset(DesignPen, 20);
    case 'hand': return asset(DesignHand, 20);
    case 'comment': return asset(DesignComment, 20);
    default: return null;
  }
}

function motionAsset(name: IconName, size: number, color?: string): Asset | null {
  switch (name) {
    case 'chevD': return size >= 14 ? asset(MotionDown, 14) : null;
    case 'plus': return size >= 14 ? asset(MotionPlus, 14) : null;
    case 'frame': return asset(MotionFrame, 16);
    case 'text': return asset(color === '#262626' ? MotionText : MotionTextAlt, 14);
    case 'eye': return asset(MotionEye, 14);
    case 'rect': return size <= 13 ? asset(MotionRect13, 13) : asset(MotionRect14, 14);
    case 'diamond':
      if (size <= 10) return null;
      if (size >= 18) return asset(MotionDiamond18, 18);
      if (size >= 16) return asset(MotionDiamond17, 17);
      return asset(color === '#262626' ? MotionDiamond13B : MotionDiamond13A, 13);
    case 'skipBack': return asset(MotionSkip, 18);
    case 'play': return asset(MotionPlay, 18);
    case 'stop': return asset(MotionStop, 18);
    default: return null;
  }
}

export function DesignIcon({ name, size = 14, color, style }: Props) {
  const item = designAsset(name, size, color);
  return item ? renderAsset(item, size, style) : (
    <View style={[{ width: size, height: size }, style]}><FallbackIcon name={name} size={size} color={color} /></View>
  );
}

export function MotionIcon({ name, size = 14, color, style }: Props) {
  const item = motionAsset(name, size, color);
  return item ? renderAsset(item, size, style) : (
    <View style={[{ width: size, height: size }, style]}><FallbackIcon name={name} size={size} color={color} /></View>
  );
}

export function MotionEasingCurve() {
  return <MotionEasingCurveSvg />;
}
