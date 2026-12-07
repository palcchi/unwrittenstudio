import type { DesignLayer } from './document';

/** Text content shared by Motion preview and SVG output. An explicit Motion
 * override replaces the source content, including a styled source's runs. */
export function layerTextRuns(layer: DesignLayer, textOverride?: string) {
  if (textOverride === undefined && layer.textRuns?.length) return layer.textRuns;
  return [{
    text: textOverride ?? layer.text ?? '',
    fontSize: layer.fontSize ?? 32,
    fill: layer.fill,
    fontWeight: layer.fontWeight,
  }];
}
