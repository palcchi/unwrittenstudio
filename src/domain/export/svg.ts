// Export pipeline, kept separate from editor UI (brief §11). Only formats
// that can be generated and verified in this environment are implemented:
// standalone SVG (vector, opens in any browser) and the versioned project
// JSON envelope. PNG/JPEG need a rasterizer and MP4/GIF need an encoder —
// neither exists in the Expo web bundle, so they are reported as unsupported
// instead of being faked.
import type { DesignDocument, DesignLayer } from '../design/document';
import type { Composition } from '../motion/composition';
import { anchoredPosition, evaluateCompositionAtTime } from '../animation/evaluate';
import type { Project } from '../project/project';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n: number) => Math.round(n * 100) / 100;

function layerSvg(l: DesignLayer, x: number, y: number, scaleX: number, scaleY: number, rotation: number, opacity: number): string {
  const w = num(l.width * Math.abs(scaleX));
  const h = num(l.height * Math.abs(scaleY));
  const cx = num(x + (l.width * scaleX) / 2);
  const cy = num(y + (l.height * scaleY) / 2);
  const transform = `rotate(${num(rotation)} ${cx} ${cy})`;
  const common = `opacity="${num(Math.max(0, Math.min(1, opacity)))}" transform="${transform}"`;
  if (l.type === 'text') {
    const text = (l.text ?? l.name).split('\n');
    const size = num((l.fontSize ?? 32) * Math.abs(scaleY));
    const anchor = l.textAlign === 'center' ? 'middle' : l.textAlign === 'right' ? 'end' : 'start';
    const tx = num(l.textAlign === 'center' ? x + (l.width * scaleX) / 2 : l.textAlign === 'right' ? x + l.width * scaleX : x);
    return text.map((line, i) => `<text x="${tx}" y="${num(y + size * (i + 1))}" font-family="Inter, sans-serif" font-size="${size}" font-weight="${l.fontWeight ?? '400'}" fill="${esc(l.fill)}" text-anchor="${anchor}" ${common}>${esc(line)}</text>`).join('');
  }
  if (l.type === 'ellipse') {
    return `<ellipse cx="${cx}" cy="${cy}" rx="${num(w / 2)}" ry="${num(h / 2)}" fill="${esc(l.fill)}" stroke="${esc(l.stroke)}" stroke-width="${num(l.strokeWidth)}" ${common}/>`;
  }
  if (l.type === 'line') {
    return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(Math.max(1, h))}" fill="${esc(l.fill)}" ${common}/>`;
  }
  const label = l.label
    ? `<text x="${cx}" y="${cy}" font-family="Inter, sans-serif" font-size="${num((l.labelFontSize ?? 16) * Math.abs(scaleY))}" font-weight="${l.labelFontWeight ?? '600'}" fill="${esc(l.labelFill ?? '#FFFFFF')}" text-anchor="middle" dominant-baseline="middle">${esc(l.label)}</text>`
    : '';
  return `<g ${common}><rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${num(l.cornerRadius)}" fill="${esc(l.fill)}" stroke="${esc(l.stroke)}" stroke-width="${num(l.strokeWidth)}"/>${label}</g>`;
}

const svgDoc = (width: number, height: number, background: string, body: string, title: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}" height="${num(height)}" viewBox="0 0 ${num(width)} ${num(height)}"><title>${esc(title)}</title><rect width="100%" height="100%" fill="${esc(background)}"/>${body}</svg>`;

/** Static SVG of one Design frame (its visible children, back-to-front). */
export function designFrameToSvg(doc: DesignDocument, frameId: string): string | null {
  const frame = doc.layers.find((l) => l.id === frameId && l.type === 'frame');
  if (!frame) return null;
  const body = doc.layers
    .filter((l) => l.parentId === frame.id && l.visible)
    .map((l) => layerSvg(l, l.x, l.y, l.scaleX, l.scaleY, l.rotation, l.opacity))
    .join('');
  return svgDoc(frame.width, frame.height, frame.fill, body, `${doc.name} — ${frame.name}`);
}

/** SVG of a Motion composition evaluated at `time` with the same evaluator as
 * the preview, so the exported frame matches what the user sees. 3D rotation
 * is approximated by the perspective scale only (documented limitation). */
export function compositionFrameToSvg(project: Project, comp: Composition, time: number): string {
  const sources = new Map(project.design.layers.map((l) => [l.id, l]));
  const body = evaluateCompositionAtTime(comp, sources, time)
    .map((e) => {
      if (!e.source) return '';
      const pos = anchoredPosition(e);
      return layerSvg(e.source, pos.x, pos.y, e.scaleX * e.perspectiveScale, e.scaleY * e.perspectiveScale, e.rotation, e.opacity);
    })
    .join('');
  return svgDoc(comp.width, comp.height, comp.background, body, `${project.name} — ${comp.name} @ ${time.toFixed(2)}s`);
}

/** Versioned project JSON (same envelope as persistence) for backup/transfer. */
export const projectToJson = (p: Project) => JSON.stringify({ version: 2, projects: [p] }, null, 2);
export const projectsToJson = (ps: Project[]) => JSON.stringify({ version: 2, projects: ps }, null, 2);

export type ExportFormat = 'svg' | 'json' | 'png' | 'jpeg' | 'gif' | 'mp4';
export const EXPORT_SUPPORT: Record<ExportFormat, { supported: boolean; note: string }> = {
  svg: { supported: true, note: 'Generated locally as standalone vector SVG.' },
  json: { supported: true, note: 'Versioned project envelope; re-importable from Home.' },
  png: { supported: typeof document !== 'undefined', note: 'Web canvas export at 1× or 2×.' },
  jpeg: { supported: typeof document !== 'undefined', note: 'Web canvas export at 1× or 2×.' },
  gif: { supported: false, note: 'Needs a frame encoder — not implemented.' },
  mp4: { supported: false, note: 'Needs a video encoder (FFmpeg/native) — not implemented.' },
};
