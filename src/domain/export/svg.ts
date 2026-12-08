import { aroundPivot, type Affine } from '../animation/affine';
import type { DesignDocument, DesignLayer } from '../design/document';
import { layoutText } from '../design/text';
import { imagePlacement, isUsableImage } from '../design/images';
import type { Composition } from '../motion/composition';
import { motionEffectsSvg } from '../motion/effects';
import { evaluateCompositionAtTime } from '../animation/evaluate';
import type { Project } from '../project/project';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n: number) => Math.round(n * 100) / 100;

function layerContentSvg(layer: DesignLayer, fitScale: number, fillOverride?: string, textOverride?: string, imageClipId = 'image-clip') {
  const { width, height } = layer;
  const fill = esc(fillOverride ?? layer.fill);
  const style = `fill="${fill}" stroke="${esc(layer.stroke)}" stroke-width="${num(layer.strokeWidth)}"`;
  const textScale = layer.renderAtFitScale ? 1 / fitScale : 1;
  let body: string;
  if (layer.type === 'text') {
    const layout = layoutText(layer, { scale: textScale, textOverride });
    const top = (height - layout.height) / 2;
    const anchor = layer.textAlign === 'right' ? 'end' : layer.textAlign === 'center' ? 'middle' : 'start';
    const x = anchor === 'end' ? width : anchor === 'middle' ? width / 2 : 0;
    body = layout.lines.map(line => `<text x="${num(x)}" y="${num(top + line.baseline)}" font-family="${esc(layout.fontFamily)}" font-size="${num(line.fontSize)}" font-weight="${esc(line.fontWeight)}" letter-spacing="${num(layout.letterSpacing)}" fill="${esc(fillOverride ?? line.fill)}" text-anchor="${anchor}" xml:space="preserve" style="white-space:pre">${esc(line.text)}</text>`).join('');
  } else {
    body = layer.type === 'group'
      ? (layer.strokeWidth > 0 ? `<rect width="${width}" height="${height}" rx="${num(layer.cornerRadius)}" fill="none" stroke="${esc(layer.stroke)}" stroke-width="${num(layer.strokeWidth)}"/>` : '')
      : layer.type === 'ellipse'
      ? `<ellipse cx="${width/2}" cy="${height/2}" rx="${width/2}" ry="${height/2}" ${style}/>`
      : `<rect width="${width}" height="${height}" rx="${num(layer.cornerRadius)}" ${style}/>`;
    if (layer.type === 'image' && isUsableImage(layer.image)) {
      const box = imagePlacement(layer.image, width, height);
      body += `<defs><clipPath id="${imageClipId}"><rect width="${num(width)}" height="${num(height)}" rx="${num(layer.cornerRadius)}"/></clipPath></defs><g clip-path="url(#${imageClipId})"><image href="${esc(layer.image.src)}" x="${num(box.x)}" y="${num(box.y)}" width="${num(box.width)}" height="${num(box.height)}" preserveAspectRatio="none"/></g>`;
      if (layer.strokeWidth) body += `<rect width="${num(width)}" height="${num(height)}" rx="${num(layer.cornerRadius)}" fill="none" stroke="${esc(layer.stroke)}" stroke-width="${num(layer.strokeWidth)}"/>`;
    }
    if (layer.label) body += `<text x="${width/2}" y="${height/2}" text-anchor="middle" dominant-baseline="middle" font-size="${num((layer.labelFontSize ?? 16) * textScale)}" font-weight="${esc(layer.labelFontWeight ?? '600')}" fill="${esc(layer.labelFill ?? '#fff')}">${esc(layer.label)}</text>`;
  }
  return body;
}

const svgDoc = (width: number, height: number, body: string, title: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}" height="${num(height)}" viewBox="0 0 ${num(width)} ${num(height)}" overflow="hidden" font-family="Inter, sans-serif"><title>${esc(title)}</title>${body}</svg>`;

type Evaluated = ReturnType<typeof evaluateCompositionAtTime>[number];

/** Render the source hierarchy in parent-local space. A Motion track replaces
 * a source layer's transform/appearance; untracked layers remain part of the
 * frame and inherit their Design parent's transform, visibility and opacity. */
function frameContentSvg(doc: DesignDocument, frame: DesignLayer, comp?: Composition, time = 0) {
  const children = new Map<string, DesignLayer[]>();
  for (const layer of doc.layers) {
    if (!layer.parentId) continue;
    const siblings = children.get(layer.parentId) ?? [];
    siblings.push(layer);
    children.set(layer.parentId, siblings);
  }
  const sources = new Map(doc.layers.map(layer => [layer.id, layer]));
  const values = new Map<string, Evaluated>(comp
    ? evaluateCompositionAtTime(comp, sources, time).map(value => [value.motion.sourceLayerId, value])
    : []);
  // Unlinked tracks retain keyframes, but no longer control their live source.
  const tracked = new Set(comp?.layers.filter(layer => !layer.orphaned).map(layer => layer.sourceLayerId) ?? []);
  let clipId = 0;

  function renderChildren(parent: DesignLayer, owner: DesignLayer, active: boolean, ancestors: Set<string>) {
    const siblings = [...(children.get(parent.id) ?? [])];
    // Stable sort preserves source stacking when no depth override is applied.
    if (active) siblings.sort((a, b) => (values.get(a.id)?.z ?? 0) - (values.get(b.id)?.z ?? 0));
    return siblings.map(layer => renderLayer(layer, owner, active, ancestors)).join('');
  }

  function renderLayer(layer: DesignLayer, owner: DesignLayer, active: boolean, ancestors: Set<string>): string {
    if (!layer.visible || ancestors.has(layer.id) || ancestors.size > 50) return '';
    const value = active ? values.get(layer.id) : undefined;
    if (active && tracked.has(layer.id) && !value) return '';
    const isFrame = layer.type === 'frame';
    const nextOwner = isFrame ? layer : owner;
    const insideActive = active || layer.id === comp?.sourceFrameId;
    const matrix: Affine = value?.matrix ?? aroundPivot(layer.x, layer.y, layer.rotation,
      layer.scaleX, layer.scaleY, layer.width / 2, layer.height / 2);
    const path = new Set(ancestors).add(layer.id);
    const own = layerContentSvg(layer, 672 / Math.max(1, nextOwner.width), value?.motion.fillOverride, value?.motion.textOverride, `image-clip-${clipId++}`);
    let nested = renderChildren(layer, nextOwner, insideActive, path);
    if (isFrame && layer.clip && nested) {
      const id = `frame-clip-${clipId++}`;
      nested = `<defs><clipPath id="${id}"><rect width="${num(layer.width)}" height="${num(layer.height)}" rx="${num(layer.cornerRadius)}"/></clipPath></defs><g clip-path="url(#${id})">${nested}</g>`;
    }
    const fx = motionEffectsSvg(value?.motion.effects, `motion-fx-${clipId++}`);
    return `${fx.defs}<g data-layer-id="${esc(layer.id)}" opacity="${num(value?.opacity ?? layer.opacity)}" transform="matrix(${matrix.join(' ')})"${fx.attribute}>${own}${nested}</g>`;
  }

  if (!frame.visible) return '';
  const background = layerContentSvg(frame, 672 / Math.max(1, frame.width));
  let body = renderChildren(frame, frame, !!comp, new Set([frame.id]));
  if (frame.clip && body) {
    const id = `frame-clip-${clipId++}`;
    body = `<defs><clipPath id="${id}"><rect width="${num(frame.width)}" height="${num(frame.height)}" rx="${num(frame.cornerRadius)}"/></clipPath></defs><g clip-path="url(#${id})">${body}</g>`;
  }
  return `<g opacity="${num(frame.opacity)}">${background}${body}</g>`;
}

/** Static SVG of one Design frame (its visible children, back-to-front). */
export function designFrameToSvg(doc: DesignDocument, frameId: string): string | null {
  const frame = doc.layers.find((l) => l.id === frameId && l.type === 'frame');
  if (!frame) return null;
  return svgDoc(frame.width, frame.height, frameContentSvg(doc, frame), `${doc.name} — ${frame.name}`);
}

/** SVG of a Motion composition evaluated at `time` with the same evaluator as
 * the preview, so the exported frame matches what the user sees. 3D rotation
 * is approximated by the perspective scale only (documented limitation). */
export function compositionFrameToSvg(project: Project, comp: Composition, time: number): string {
  const frame = project.design.layers.find(layer => layer.id === comp.sourceFrameId && layer.type === 'frame');
  const body = frame ? frameContentSvg(project.design, frame, comp, time)
    : `<rect width="${num(comp.width)}" height="${num(comp.height)}" fill="${esc(comp.background)}"/>`;
  return svgDoc(frame?.width ?? comp.width, frame?.height ?? comp.height, body, `${project.name} — ${comp.name} @ ${time.toFixed(2)}s`);
}

/** Versioned project JSON (same envelope as persistence) for backup/transfer. */
export const projectToJson = (p: Project) => JSON.stringify({ version: 2, projects: [p] }, null, 2);
export const projectsToJson = (ps: Project[]) => JSON.stringify({ version: 2, projects: ps }, null, 2);
