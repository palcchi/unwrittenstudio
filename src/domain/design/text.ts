import type { DesignDocument, DesignLayer } from './document';

export const FONT_OPTIONS = [
  { value: 'Inter', label: 'Inter', css: 'Inter, sans-serif' },
  { value: 'Arial', label: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  { value: 'Georgia', label: 'Georgia', css: 'Georgia, "Times New Roman", serif' },
  { value: 'Courier New', label: 'Courier New', css: '"Courier New", Courier, monospace' },
] as const;
export const fontFamilyCss = (family?: string) => FONT_OPTIONS.find(font => font.value === family)?.css ?? FONT_OPTIONS[0].css;
const finite = (value: number | undefined, fallback: number) => value !== undefined && Number.isFinite(value) ? value : fallback;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const textLineHeight = (layer: DesignLayer) => clamp(finite(layer.lineHeight, 1.15), 0.5, 4);
export const textLetterSpacing = (layer: DesignLayer) => clamp(finite(layer.letterSpacing, 0), -100, 1000);
export const textAutoSizes = (layer: DesignLayer) => layer.type === 'text' && (layer.textSizing === 'auto-width' || layer.textSizing === 'auto-height');

export type TextMeasureStyle = { fontFamily: string; fontSize: number; fontWeight: string };
export type MeasuredText = { width: number; ascent: number; descent: number };
export type TextMeasurer = (text: string, style: TextMeasureStyle) => MeasuredText;
/** Non-browser callers get deterministic estimates. The browser injects real
 * font metrics once at boot, keeping document operations free of DOM access. */
const fallbackMeasurer: TextMeasurer = (text, style) => ({
  width: Array.from(text).reduce((sum, character) => sum + (/\s/.test(character) ? 0.3 : /[ilI.,'!|]/.test(character) ? 0.28 : /[MW@]/.test(character) ? 0.85 : (character.codePointAt(0) ?? 0) > 0x024f ? 1 : 0.56), 0) * style.fontSize,
  ascent: style.fontSize * 0.8, descent: style.fontSize * 0.2,
});
let measureText: TextMeasurer = fallbackMeasurer;
export function setTextMeasurer(measurer?: TextMeasurer) { measureText = measurer ?? fallbackMeasurer; }

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined;
const graphemes = (value: string) => segmenter ? Array.from(segmenter.segment(value), part => part.segment) : Array.from(value);

export type TextLine = { text: string; fontSize: number; fontWeight: string; fill: string; width: number; top: number; height: number; baseline: number };
export type TextLayout = { lines: TextLine[]; width: number; height: number; fontFamily: string; letterSpacing: number };

/** One line-breaking algorithm for canvas, prototype, Motion and SVG. Explicit
 * newlines, empty lines and long unbroken words all contribute to sizing. */
export function layoutText(layer: DesignLayer, options: { scale?: number; width?: number; textOverride?: string } = {}): TextLayout {
  const scale = clamp(finite(options.scale, 1), 0.001, 100_000);
  const fontFamily = fontFamilyCss(layer.fontFamily);
  const letterSpacing = textLetterSpacing(layer) * scale;
  const available = options.width === Infinity ? Infinity : Math.max(1, finite(options.width, layer.width));
  const lines: TextLine[] = [];
  let top = 0, widest = 0;
  const runs = layerTextRuns(layer, options.textOverride);
  for (const [index, run] of runs.entries()) {
    const fontSize = clamp(finite(run.fontSize, 32), 1, 10_000) * scale;
    const fontWeight = String(clamp(Number(run.fontWeight) || 400, 100, 900));
    const style = { fontFamily, fontSize, fontWeight };
    const height = fontSize * textLineHeight(layer);
    const widths = new Map<string, MeasuredText>();
    const metrics = (text: string): MeasuredText => {
      const cached = widths.get(text);
      if (cached) return cached;
      const measured = measureText(text, style);
      const value = {
        width: Math.max(0, finite(measured.width, 0) + Math.max(0, graphemes(text).length - 1) * letterSpacing),
        ascent: Math.max(0, finite(measured.ascent, fontSize * 0.8)),
        descent: Math.max(0, finite(measured.descent, fontSize * 0.2)),
      };
      widths.set(text, value); return value;
    };
    const append = (text: string) => {
      const measured = metrics(text);
      const face = text ? measured : metrics('Mg');
      lines.push({ text, fontSize, fontWeight, fill: run.fill, width: measured.width, top, height,
        baseline: top + (height - face.ascent - face.descent) / 2 + face.ascent });
      widest = Math.max(widest, measured.width); top += height;
    };
    if (index) top += clamp(finite(layer.textRunGap, 16), 0, 1_000_000) * scale;
    for (const paragraph of run.text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')) {
      if (!paragraph || available === Infinity || metrics(paragraph).width <= available) { append(paragraph); continue; }
      let line = '';
      const startLine = lines.length;
      for (const token of paragraph.match(/\s+|\S+/gu) ?? []) {
        if (metrics(line + token).width <= available) { line += token; continue; }
        if (line.trim()) { append(line.trimEnd()); line = ''; }
        if (!token.trim()) { if (line) line += token; continue; }
        if (metrics(token).width <= available) { line = token; continue; }
        // Split a word only when it cannot fit on an otherwise empty line.
        // Grapheme boundaries keep emoji and combining marks intact.
        for (const character of graphemes(token)) {
          if (line && metrics(line + character).width > available) { append(line); line = ''; }
          line += character;
        }
      }
      if (line) append(line.trimEnd());
      else if (lines.length === startLine) append('');
    }
  }
  return { lines, width: widest, height: top, fontFamily, letterSpacing };
}

export function textScaleForLayer(doc: DesignDocument, layer: DesignLayer) {
  if (!layer.renderAtFitScale) return 1;
  const byId = new Map(doc.layers.map(item => [item.id, item]));
  const seen = new Set<string>();
  let parent = byId.get(layer.parentId ?? '');
  while (parent && !seen.has(parent.id) && seen.size < 256) {
    if (parent.type === 'frame') return Math.max(0.001, parent.width / 672);
    seen.add(parent.id); parent = byId.get(parent.parentId ?? '');
  }
  return 1;
}

/** Only explicit autosizing opts a layer in. Existing saved text keeps its
 * geometry until the user changes Text sizing in the inspector. */
export function measureTextLayer(layer: DesignLayer, scale = 1, forcedWidth?: number) {
  if (!textAutoSizes(layer)) return { width: layer.width, height: layer.height };
  const naturalWidth = layer.textSizing === 'auto-width' && forcedWidth === undefined;
  const width = naturalWidth ? Infinity : forcedWidth ?? layer.width;
  const result = layoutText(layer, { scale, width });
  return {
    width: naturalWidth ? Math.max(4, Math.ceil(result.width * 100) / 100) : Math.max(4, width),
    height: Math.max(4, Math.ceil(result.height * 100) / 100),
  };
}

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
