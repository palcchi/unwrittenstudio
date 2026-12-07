import type { DesignLayer } from './document';

export type LayerImage = NonNullable<DesignLayer['image']>;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 32768;
const MAX_IMAGE_URL_LENGTH = Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 64;
const svgTags = new Set(['svg', 'g', 'defs', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'title', 'desc', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'pattern', 'use', 'filter', 'feFlood', 'feBlend', 'feGaussianBlur', 'feComposite', 'feOffset', 'feColorMatrix', 'feDropShadow', 'feMerge', 'feMergeNode']);
const svgAttributes = new Set(('xmlns xmlns:xlink id version width height viewBox preserveAspectRatio x y x1 y1 x2 y2 dx dy cx cy r rx ry d points transform color fill fill-opacity fill-rule clip-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity clip-path clipPathUnits mask maskUnits maskContentUnits gradientUnits gradientTransform spreadMethod offset stop-color stop-opacity fx fy fr href xlink:href patternUnits patternContentUnits patternTransform font-family font-size font-weight font-style letter-spacing text-anchor dominant-baseline textLength lengthAdjust display visibility paint-order filter filterUnits primitiveUnits color-interpolation-filters in in2 result stdDeviation flood-color flood-opacity values type mode operator k1 k2 k3 k4 style').split(' '));
const styleAttributes = new Set(('color fill fill-opacity fill-rule clip-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity clip-path mask stop-color stop-opacity font-family font-size font-weight font-style letter-spacing text-anchor dominant-baseline display visibility paint-order filter flood-color flood-opacity color-interpolation-filters').split(' '));

/** Detect animation container chunks without decoding or changing still photos.
 * PNG acTL and WebP ANIM/ANMF are specified by W3C PNG and the WebP RIFF format. */
export function rasterNeedsSnapshot(bytes: Uint8Array, type: string): boolean {
  if (type === 'image/gif') return true;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (type === 'image/png') {
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = view.getUint32(offset);
      if (offset + 12 + length > bytes.length) break;
      if (tag(offset + 4) === 'acTL') return true;
      offset += length + 12;
    }
  }
  if (type === 'image/webp') {
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const length = view.getUint32(offset + 4, true);
      if (offset + 8 + length > bytes.length) break;
      const name = tag(offset);
      if (name === 'ANIM' || name === 'ANMF' || (name === 'VP8X' && length && (bytes[offset + 8] & 2))) return true;
      offset += length + 8 + (length % 2);
    }
  }
  return false;
}

function decodeXml(value: string): string | null {
  let valid = true;
  const decoded = value.replace(/&([^;]+);/g, (_, entity: string) => {
    const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    if (Object.hasOwn(named, entity)) return named[entity];
    const code = /^#x[0-9a-f]+$/i.test(entity) ? parseInt(entity.slice(2), 16) : /^#\d+$/.test(entity) ? Number(entity.slice(1)) : NaN;
    if (!Number.isFinite(code) || code < 32 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) { valid = false; return ''; }
    return String.fromCodePoint(code);
  });
  return valid && !/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)/i.test(value) ? decoded : null;
}

function safePaintValue(value: string) {
  // No CSS escapes, imports or protocol values. The only resource references
  // accepted in SVG artwork are local fragment IDs (gradients, clips, masks).
  if (Array.from(value).some(character => character.charCodeAt(0) < 32 && !'\t\n\r'.includes(character))
    || /[\\@]|(?:javascript|data|https?|file)\s*:/i.test(value)) return false;
  return !/url\s*\(/i.test(value.replace(/url\(\s*['"]?#[a-zA-Z_][\w.-]*['"]?\s*\)/gi, ''));
}

/** A deliberately static subset of SVG. Parsing uses a small strict XML token
 * grammar so this same check runs in the browser, JSON imports and Node tests.
 * Scripts, event handlers, DTDs, foreignObject, stylesheets, external images,
 * animation and external hrefs are rejected rather than inserted into the DOM. */
export function isSafeSvg(source: string): boolean {
  if (!source || source.length > MAX_IMAGE_BYTES || /<!|<\?/.test(source)) return false;
  const tags = source.match(/<[^>]*>/g) ?? [];
  if (!tags.length || tags.length > 10000) return false;
  const stack: string[] = [];
  let cursor = 0, roots = 0;
  for (const token of tags) {
    const index = source.indexOf(token, cursor);
    const between = source.slice(cursor, index);
    if (between.includes('<') || decodeXml(between) === null || (!stack.length && between.trim())) return false;
    cursor = index + token.length;
    const close = /^<\/([A-Za-z][\w-]*)\s*>$/.exec(token);
    if (close) { if (stack.pop() !== close[1]) return false; continue; }
    const open = /^<([A-Za-z][\w-]*)((?:\s+[A-Za-z_:][\w:.-]*\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))*)\s*(\/?)>$/.exec(token);
    if (!open || !svgTags.has(open[1]) || stack.length > 64) return false;
    if (!stack.length && (open[1] !== 'svg' || ++roots > 1)) return false;
    const seen = new Set<string>();
    for (const attribute of open[2].matchAll(/([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      const name = attribute[1], value = decodeXml(attribute[2] ?? attribute[3]);
      if (!svgAttributes.has(name) || seen.has(name) || value === null) return false;
      seen.add(name);
      if (name === 'xmlns') { if (value !== 'http://www.w3.org/2000/svg') return false; }
      else if (name === 'xmlns:xlink') { if (value !== 'http://www.w3.org/1999/xlink') return false; }
      else if (name === 'href' || name === 'xlink:href') { if (!/^#[a-zA-Z_][\w.-]*$/.test(value)) return false; }
      else if (name === 'style') {
        if (!safePaintValue(value)) return false;
        for (const declaration of value.split(';').filter(item => item.trim())) {
          const colon = declaration.indexOf(':');
          if (colon < 0 || !styleAttributes.has(declaration.slice(0, colon).trim())) return false;
        }
      } else if (!safePaintValue(value)) return false;
    }
    if (!open[3]) stack.push(open[1]);
  }
  return roots === 1 && !stack.length && !source.slice(cursor).trim();
}

const sourceCache = new Map<string, boolean>();
/** Only portable embedded images enter documents; remote/blob URLs would break
 * backup transfer and could taint raster export. MIME signatures are checked. */
export function isSafeImageSource(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_IMAGE_URL_LENGTH) return false;
  const cached = sourceCache.get(value);
  if (cached !== undefined) return cached;
  let valid = false;
  const match = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (match && match[2].length % 4 === 0) {
    try {
      const raw = atob(match[2]);
      if (raw.length <= MAX_IMAGE_BYTES) {
        if (match[1] === 'png') valid = raw.startsWith('\x89PNG\r\n\x1a\n');
        else if (match[1] === 'jpeg') valid = raw.startsWith('\xff\xd8\xff');
        else if (match[1] === 'gif') valid = /^GIF8[79]a/.test(raw);
        else if (match[1] === 'webp') valid = raw.startsWith('RIFF') && raw.slice(8, 12) === 'WEBP';
        else valid = isSafeSvg(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, char => char.charCodeAt(0))));
      }
    } catch { /* invalid base64/UTF-8 cannot be an image */ }
  }
  if (sourceCache.size >= 16) sourceCache.delete(sourceCache.keys().next().value!);
  sourceCache.set(value, valid);
  return valid;
}

export function isUsableImage(value: unknown): value is LayerImage {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const image = value as LayerImage;
  return isSafeImageSource(image.src) && (image.fit === 'cover' || image.fit === 'contain')
    && ['naturalWidth', 'naturalHeight'].every(key => {
      const n = image[key as 'naturalWidth' | 'naturalHeight'];
      return typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= MAX_IMAGE_DIMENSION;
    }) && image.naturalWidth * image.naturalHeight <= 100_000_000
    && [image.positionX, image.positionY].every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100);
}

/** Shared crop geometry used by Design, Motion, prototype and SVG export. */
export function imagePlacement(image: LayerImage, width: number, height: number) {
  const ratio = image.fit === 'contain'
    ? Math.min(width / image.naturalWidth, height / image.naturalHeight)
    : Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const w = image.naturalWidth * ratio, h = image.naturalHeight * ratio;
  return { x: (width - w) * image.positionX / 100 || 0, y: (height - h) * image.positionY / 100 || 0, width: w, height: h };
}
