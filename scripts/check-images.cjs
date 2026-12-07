const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const root = path.resolve(__dirname, '../src');
const { isSafeSvg, isSafeImageSource, isUsableImage, imagePlacement, rasterNeedsSnapshot, MAX_IMAGE_BYTES } = require(path.join(root, 'domain/design/images.ts'));
const { createLayer } = require(path.join(root, 'domain/design/document.ts'));
const { createProject } = require(path.join(root, 'domain/project/project.ts'));
const { designFrameToSvg, compositionFrameToSvg, projectToJson } = require(path.join(root, 'domain/export/svg.ts'));
const { createComposition } = require(path.join(root, 'domain/motion/composition.ts'));
const { isUsableProject, sanitizeProjects } = require(path.join(root, 'storage/persistence.ts'));
const { makeComponent, insertComponentInstance, syncComponents, markComponentOverrides } = require(path.join(root, 'domain/design/components.ts'));

const svgUrl = svg => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBwwAAAAASUVORK5CYII=';
const logo = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><defs><linearGradient id="gradient"><stop offset="0" stop-color="#00f"/><stop offset="1" stop-color="#f00"/></linearGradient></defs><rect width="200" height="100" fill="url(#gradient)"/><text x="10" y="20">A &amp; B</text></svg>';
assert.equal(isSafeSvg(logo), true);
assert.equal(isSafeImageSource(svgUrl(logo)), true);
assert.equal(isSafeImageSource(png), true);
assert.equal(rasterNeedsSnapshot(Buffer.from(png.split(',')[1], 'base64'), 'image/png'), false, 'ordinary PNG bytes remain unchanged');
assert.equal(rasterNeedsSnapshot(new Uint8Array(), 'image/jpeg'), false, 'JPEG does not require a lossy re-encode');
assert.equal(rasterNeedsSnapshot(Buffer.from('GIF89a'), 'image/gif'), true, 'GIF becomes a static bitmap');
const apngHeader = Buffer.concat([Buffer.from(png.split(',')[1], 'base64').subarray(0, 33), Buffer.from([0, 0, 0, 8]), Buffer.from('acTL'), Buffer.alloc(12)]);
assert.equal(rasterNeedsSnapshot(apngHeader, 'image/png'), true, 'APNG animation control is detected');
const webpHeader = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8X'), Buffer.from([10, 0, 0, 0, 2]), Buffer.alloc(9)]);
assert.equal(rasterNeedsSnapshot(webpHeader, 'image/webp'), true, 'animated WebP feature flag is detected');
webpHeader[20] = 0;
assert.equal(rasterNeedsSnapshot(webpHeader, 'image/webp'), false, 'still WebP bytes remain unchanged');
assert.equal(isSafeSvg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L8 8" style="fill:none;stroke:#222;stroke-width:2"/></svg>'), true);
assert.equal(isSafeSvg('<svg xmlns="http://www.w3.org/2000/svg"><defs><filter id="shadow" color-interpolation-filters="sRGB"><feFlood flood-opacity="0"/><feOffset dy="2"/><feGaussianBlur stdDeviation="3"/><feBlend in="SourceGraphic" in2="shadow" mode="normal"/></filter></defs><rect width="20" height="10" filter="url(#shadow)"/></svg>'), true, 'static SVG shadows from design exports are supported');
const unsafe = [
  '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>',
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>Hi</div></foreignObject></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.test/photo.png"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://example.test/a.svg#x"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><path fill="url(https://example.test/a.svg#x)"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><path fill="url(&#104;ttps://example.test/a.svg#x)"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><path style="fill:u\\72l(https://example.test/a.svg)"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><style>@import "https://example.test/a.css";</style></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="href" values="https://example.test/"/></svg>',
  '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///private">]><svg xmlns="http://www.w3.org/2000/svg">&x;</svg>',
  '<?xml-stylesheet href="https://example.test/a.css"?><svg xmlns="http://www.w3.org/2000/svg"/>',
  '<svg xmlns="http://www.w3.org/2000/svg"><g xmlns="http://www.w3.org/1999/xhtml"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"><g></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg"/><svg xmlns="http://www.w3.org/2000/svg"/>',
];
for (const source of unsafe) {
  assert.equal(isSafeSvg(source), false, `reject unsafe SVG: ${source}`);
  assert.equal(isSafeImageSource(svgUrl(source)), false, 'JSON-imported SVG passes the same validation as uploads');
}
for (const source of ['https://example.test/image.png', 'blob:local-photo', 'data:text/html;base64,PHNjcmlwdD4=', 'data:image/png;base64,PHN2Zz48L3N2Zz4=', 'data:image/svg+xml,%3Csvg%3E', `data:image/png;base64,${'A'.repeat(Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 64)}`]) {
  assert.equal(isSafeImageSource(source), false, 'only portable validated embedded assets are allowed');
}

const image = { src: svgUrl(logo), fit: 'cover', positionX: 50, positionY: 50, naturalWidth: 200, naturalHeight: 100 };
assert.equal(isUsableImage(image), true);
assert.deepEqual(imagePlacement(image, 100, 100), { x: -50, y: 0, width: 200, height: 100 });
assert.deepEqual(imagePlacement({ ...image, positionX: 0 }, 100, 100), { x: 0, y: 0, width: 200, height: 100 });
assert.deepEqual(imagePlacement({ ...image, positionX: 100 }, 100, 100), { x: -100, y: 0, width: 200, height: 100 });
assert.deepEqual(imagePlacement({ ...image, fit: 'contain' }, 100, 100), { x: 0, y: 25, width: 100, height: 50 });
for (const patch of [{ fit: 'stretch' }, { positionX: NaN }, { positionY: -1 }, { positionX: 101 }, { naturalWidth: 0 }, { naturalHeight: Infinity }, { naturalWidth: 32769 }, { naturalWidth: 20000, naturalHeight: 20000 }, { src: 'https://example.test/a.png' }]) {
  assert.equal(isUsableImage({ ...image, ...patch }), false);
}

const project = createProject('Image card', true);
const frame = project.design.layers.find(layer => layer.type === 'frame');
const photo = { ...createLayer('image', 1, frame.id), id: 'photo', name: 'Photo', x: 20, y: 40, width: 100, height: 100, image, cornerRadius: 12, strokeWidth: 2 };
project.design.layers.push(photo);
project.compositions = [createComposition(project.design, frame.id, 30, 2, false)];
const restored = sanitizeProjects(JSON.parse(projectToJson(project)).projects)[0];
assert.deepEqual(restored.design.layers.find(layer => layer.id === photo.id).image, image, 'backup includes image bytes and crop geometry');
assert.ok(isUsableProject(restored));
const svg = designFrameToSvg(project.design, frame.id);
assert.ok(svg.includes(`<image href="${image.src}" x="-50" y="0" width="200" height="100"`), 'SVG export embeds the same cropped image geometry');
assert.ok(svg.includes('rx="12"'), 'rounded image clipping is part of export');
assert.ok(compositionFrameToSvg(project, project.compositions[0], 0).includes(image.src), 'Motion export retains the embedded image');
const bad = structuredClone(project);
bad.design.layers.find(layer => layer.id === photo.id).image.src = svgUrl(unsafe[0]);
assert.equal(isUsableProject(bad), false, 'unsafe image backups are rejected');
assert.ok(!designFrameToSvg(bad.design, frame.id).includes('onload'), 'export cannot inject unsafe image content even before persistence');

let doc = makeComponent(project.design, frame.id);
const inserted = insertComponentInstance(doc, frame.id);
doc = inserted.doc;
const instance = doc.layers.find(layer => layer.id === inserted.instanceId);
const instancePhoto = instance.component.layerIds[photo.id];
const next = { ...doc, layers: doc.layers.map(layer => layer.id === photo.id ? { ...layer, image: { ...image, positionX: 80 } } : layer) };
doc = syncComponents(markComponentOverrides(doc, next));
assert.equal(doc.layers.find(layer => layer.id === instancePhoto).image.positionX, 80, 'component instances inherit source image and crop changes');
assert.equal(doc.layers.find(layer => layer.id === instancePhoto).id, instancePhoto, 'image updates keep instance identity');

console.log('Image checks passed: safe embedded raster/SVG, crop geometry, backup transfer, export and component propagation.');
