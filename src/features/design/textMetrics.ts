import { setTextMeasurer } from '../../domain/design/text';

/** Called once before mounting the editor. Load the bundled faces before
 * measuring, so first edits cannot persist fallback-font dimensions. */
export async function initializeTextMetrics() {
  if (typeof document === 'undefined') return;
  if (document.fonts) {
    const faces: FontFace[] = [];
    document.fonts.forEach(face => { if (face.family.replace(/["']/g, '') === 'Inter') faces.push(face); });
    await Promise.allSettled(faces.map(face => face.load()));
    await document.fonts.ready;
  }
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return;
  context.textBaseline = 'alphabetic';
  setTextMeasurer((text, style) => {
    context.font = `${style.fontWeight} ${style.fontSize}px ${style.fontFamily}`;
    const value = context.measureText(text);
    return {
      width: value.width,
      ascent: value.fontBoundingBoxAscent ?? value.actualBoundingBoxAscent,
      descent: value.fontBoundingBoxDescent ?? value.actualBoundingBoxDescent,
    };
  });
}
