import type { DesignLayer } from '../../domain/design/document';
import { imagePlacement, isUsableImage } from '../../domain/design/images';
import { layoutText } from '../../domain/design/text';

/** An embedded image has one crop calculation across all workspace surfaces. */
export function ImageArtwork({ layer }: { layer: DesignLayer }) {
  const image = layer.image;
  if (layer.type !== 'image' || !isUsableImage(image)) return null;
  const placement = imagePlacement(image, layer.width, layer.height);
  return <svg aria-hidden="true" focusable="false" width="100%" height="100%" viewBox={`0 0 ${layer.width} ${layer.height}`}
    style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', borderRadius: layer.cornerRadius }}>
    <image href={image.src} {...placement} preserveAspectRatio="none" />
  </svg>;
}

/** The shared text layout supplies exact line breaks/baselines to Design,
 * Motion and prototype. SVG text also avoids browser-specific line box shifts. */
export function TextArtwork({ layer, textScale = 1, fillOverride, textOverride }: {
  layer: DesignLayer; textScale?: number; fillOverride?: string; textOverride?: string;
}) {
  if (layer.type !== 'text') return null;
  const layout = layoutText(layer, { scale: textScale, textOverride });
  const top = (layer.height - layout.height) / 2;
  const anchor = layer.textAlign === 'right' ? 'end' : layer.textAlign === 'center' ? 'middle' : 'start';
  const x = anchor === 'end' ? layer.width : anchor === 'middle' ? layer.width / 2 : 0;
  return <svg width="100%" height="100%" focusable="false" viewBox={`0 0 ${layer.width} ${layer.height}`}
    style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible', fontFamily: layout.fontFamily }}>
    {layout.lines.map((line, index) => <text key={index} x={x} y={top + line.baseline} textAnchor={anchor}
      fontSize={line.fontSize} fontWeight={line.fontWeight} letterSpacing={layout.letterSpacing}
      fill={fillOverride ?? line.fill} xmlSpace="preserve" style={{ whiteSpace: 'pre' }}>{line.text}</text>)}
  </svg>;
}
