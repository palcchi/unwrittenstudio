type ExportFace = { weight: number; range: string; source: string; format: string };
let bundledFaces: ExportFace[] | undefined;
const fontData = new Map<string, Promise<string>>();

function collectFaces(): ExportFace[] {
  if (bundledFaces) return bundledFaces;
  const faces: ExportFace[] = [];
  const visit = (rules: CSSRuleList, base: string) => {
    for (const rule of Array.from(rules)) {
      if (rule.type === CSSRule.FONT_FACE_RULE) {
        const style = (rule as CSSFontFaceRule).style;
        if (style.fontFamily.replace(/["']/g, '').trim() !== 'Inter') continue;
        const source = style.getPropertyValue('src').match(/url\(\s*["']?([^"')]+)["']?\s*\)\s*(?:format\(["']?([^"')]+)["']?\))?/);
        if (!source) continue;
        const url = new URL(source[1], base);
        // Only the font files already shipped by this app are embedded.
        if (url.origin !== window.location.origin) continue;
        faces.push({ weight: Number(style.fontWeight) || 400, range: style.getPropertyValue('unicode-range'), source: url.href, format: source[2] || 'woff2' });
      } else if ('cssRules' in rule) {
        visit((rule as CSSGroupingRule).cssRules, base);
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try { visit(sheet.cssRules, sheet.href ?? document.baseURI); }
    catch { /* Cross-origin optional styles are not font sources for export. */ }
  }
  bundledFaces = faces;
  return faces;
}

function includesCodePoint(range: string, points: number[]) {
  if (!range.trim()) return true;
  const ranges = range.split(',').flatMap(part => {
    const match = part.trim().match(/^U\+([\dA-F?]+)(?:-([\dA-F]+))?$/i);
    if (!match) return [];
    return [[parseInt(match[1].replace(/\?/g, '0'), 16), parseInt(match[2] ?? match[1].replace(/\?/g, 'F'), 16)]];
  });
  return points.some(point => ranges.some(([start, end]) => point >= start && point <= end));
}

/** CSS Fonts weight matching, including the special 400–500 search order. */
function matchedWeight(requested: number, available: number[]) {
  const order = requested >= 400 && requested <= 500
    ? [...available.filter(weight => weight >= requested && weight <= 500).sort((a, b) => a - b),
      ...available.filter(weight => weight < requested).sort((a, b) => b - a),
      ...available.filter(weight => weight > 500).sort((a, b) => a - b)]
    : requested < 400
      ? [...available.filter(weight => weight <= requested).sort((a, b) => b - a), ...available.filter(weight => weight > requested).sort((a, b) => a - b)]
      : [...available.filter(weight => weight >= requested).sort((a, b) => a - b), ...available.filter(weight => weight < requested).sort((a, b) => b - a)];
  return order[0];
}

async function sourceData(source: string) {
  let pending = fontData.get(source);
  if (!pending) {
    pending = (async () => {
      const response = await fetch(source);
      if (!response.ok) throw new Error('The bundled font could not be loaded for export. Try again.');
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = '';
      for (let start = 0; start < bytes.length; start += 32_768) binary += String.fromCharCode(...bytes.subarray(start, start + 32_768));
      return `data:font/woff2;base64,${btoa(binary)}`;
    })();
    fontData.set(source, pending);
    pending.catch(() => fontData.delete(source));
  }
  return pending;
}

/** An SVG loaded as an image cannot inherit the page's webfonts. Embed only
 * the bundled Inter weights/subsets used by its text, for SVG/PNG/JPEG/GIF.
 * System font choices keep their explicit fallback stacks. */
export async function embedExportFonts(svg: string): Promise<string> {
  if (typeof document === 'undefined' || !svg.includes('<text')) return svg;
  const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const uses = Array.from(parsed.getElementsByTagName('text')).flatMap(element => {
    const family = element.getAttribute('font-family') ?? parsed.documentElement.getAttribute('font-family') ?? '';
    if (!/^['"]?Inter(?:['"]?,|['"]?$)/.test(family)) return [];
    return [{ weight: Number(element.getAttribute('font-weight')) || 400, points: Array.from(element.textContent ?? '', character => character.codePointAt(0)!) }];
  });
  if (!uses.length) return svg;
  const faces = collectFaces();
  const weights = [...new Set(faces.map(face => face.weight))];
  if (!weights.length) throw new Error('The bundled Inter font is unavailable for export. Reload the editor and try again.');
  const needed = faces.filter(face => uses.some(use => matchedWeight(use.weight, weights) === face.weight && includesCodePoint(face.range, use.points)));
  const css = await Promise.all(needed.map(async face => `@font-face{font-family:Inter;font-style:normal;font-weight:${face.weight};font-display:block;src:url("${await sourceData(face.source)}") format("${face.format}");${face.range ? `unicode-range:${face.range};` : ''}}`));
  if (!css.length) return svg;
  return svg.replace(/(<svg\b[^>]*>)/, `$1<defs><style type="text/css">${css.join('')}</style></defs>`);
}
