import { aroundPivot, type Affine } from '../animation/affine';
import type { DesignDocument, DesignLayer } from '../design/document';
import type { Composition } from '../motion/composition';
import { evaluateCompositionAtTime } from '../animation/evaluate';
import type { Project } from '../project/project';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n: number) => Math.round(n * 100) / 100;

function layerSvg(layer: DesignLayer, matrix: Affine, opacity: number, fitScale: number, fillOverride?: string, textOverride?: string) {
  const { width, height } = layer;
  const fill = esc(fillOverride ?? layer.fill);
  const style = `fill="${fill}" stroke="${esc(layer.stroke)}" stroke-width="${num(layer.strokeWidth)}"`;
  const textScale = layer.renderAtFitScale ? 1 / fitScale : 1;
  let body: string;
  if (layer.type === 'text') {
    const runs = layer.textRuns?.length ? layer.textRuns : [{ text: textOverride ?? layer.text ?? layer.name, fontSize: layer.fontSize ?? 32, fill: layer.fill, fontWeight: layer.fontWeight }];
    const blocks = runs.map(run => ({ ...run, size: run.fontSize * textScale, lines: run.text.split('\n') }));
    const gap = 16 * textScale;
    const contentHeight = blocks.reduce((sum, run) => sum + run.size * 1.15 * run.lines.length, 0) + gap * (blocks.length - 1);
    let top = (height - contentHeight) / 2;
    const anchor = layer.textAlign === 'right' ? 'end' : layer.textAlign === 'center' ? 'middle' : 'start';
    const x = anchor === 'end' ? width : anchor === 'middle' ? width / 2 : 0;
    body = blocks.map(run => {
      const text = run.lines.map(line => {
        const y = top + run.size * 0.9;
        top += run.size * 1.15;
        return `<text x="${num(x)}" y="${num(y)}" font-size="${num(run.size)}" font-weight="${esc(run.fontWeight ?? '400')}" fill="${esc(fillOverride ?? run.fill)}" text-anchor="${anchor}">${esc(line)}</text>`;
      }).join('');
      top += gap;
      return text;
    }).join('');
  } else {
    body = layer.type === 'ellipse'
      ? `<ellipse cx="${width/2}" cy="${height/2}" rx="${width/2}" ry="${height/2}" ${style}/>`
      : `<rect width="${width}" height="${height}" rx="${num(layer.cornerRadius)}" ${style}/>`;
    if (layer.label) body += `<text x="${width/2}" y="${height/2}" text-anchor="middle" dominant-baseline="middle" font-size="${num((layer.labelFontSize ?? 16) * textScale)}" font-weight="${esc(layer.labelFontWeight ?? '600')}" fill="${esc(layer.labelFill ?? '#fff')}">${esc(layer.label)}</text>`;
  }
  return `<g font-family="Inter, sans-serif" opacity="${num(opacity)}" transform="matrix(${matrix.join(' ')})">${body}</g>`;
}

const svgDoc = (width: number, height: number, background: string, body: string, title: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}" height="${num(height)}" viewBox="0 0 ${num(width)} ${num(height)}"><title>${esc(title)}</title><rect width="100%" height="100%" fill="${esc(background)}"/>${body}</svg>`;

/** Static SVG of one Design frame (its visible children, back-to-front). */
export function designFrameToSvg(doc: DesignDocument, frameId: string): string | null {
  const frame = doc.layers.find((l) => l.id === frameId && l.type === 'frame');
  if (!frame) return null;
  const body = doc.layers
    .filter((l) => l.parentId === frame.id && l.visible)
    .map((l) => layerSvg(l, aroundPivot(l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.width/2,l.height/2), l.opacity, 672 / frame.width))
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
      return layerSvg(e.source, e.matrix, e.opacity, Math.min(560 / comp.width, 315 / comp.height), e.motion.fillOverride, e.motion.textOverride);
    })
    .join('');
  return svgDoc(comp.width, comp.height, comp.background, body, `${project.name} — ${comp.name} @ ${time.toFixed(2)}s`);
}

/** Versioned project JSON (same envelope as persistence) for backup/transfer. */
export const projectToJson = (p: Project) => JSON.stringify({ version: 2, projects: [p] }, null, 2);
export const projectsToJson = (ps: Project[]) => JSON.stringify({ version: 2, projects: ps }, null, 2);
