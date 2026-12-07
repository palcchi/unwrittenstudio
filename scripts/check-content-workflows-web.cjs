// End-to-end acceptance for reusable content: hierarchy, text, images and preview.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const { createProject, ensureComposition } = require('../src/domain/project/project.ts');
const { createLayer } = require('../src/domain/design/document.ts');
const { upsertKeyframe } = require('../src/domain/motion/composition.ts');
const artifacts = path.join(require('node:os').tmpdir(), 'unwritten-pages-qa');
fs.mkdirSync(artifacts, { recursive: true });
let fixture = createProject('Content workflow QA');
const pageId = fixture.design.pages[0].id;
const make = (id, name, type, parentId, patch = {}) => ({ ...createLayer(type, 1, parentId), id, name, pageId, ...patch });
fixture.design.layers = [
  make('board', 'Card board', 'frame', null, { x: 60, y: 60, width: 900, height: 700 }),
  make('badge', 'Badge', 'rectangle', 'board', { x: 40, y: 50, width: 80, height: 40, fill: '#BFD9CE' }),
  make('label', 'Button label', 'text', 'board', { x: 160, y: 50, width: 100, height: 32, text: 'Buy', fontSize: 20, textSizing: 'fixed' }),
  make('card-body', 'Card body', 'group', 'board', { x: 350, y: 80, width: 400, height: 450, fill: 'transparent' }),
  make('detail', 'Detail screen', 'frame', null, { x: 1100, y: 60, width: 600, height: 500, fill: '#E5F1EB' }),
  make('detail-text', 'Detail title', 'text', 'detail', { x: 40, y: 40, text: 'Destination reached', fontSize: 24, width: 400, height: 60 }),
];
fixture = ensureComposition(fixture, 'board');
fixture.compositions[0].layers = fixture.compositions[0].layers.map(layer => layer.sourceLayerId === 'badge'
  ? upsertKeyframe(upsertKeyframe(layer, 'x', 0, 40, 'linear'), 'x', 1, 120, 'linear') : layer);
const at = (project, id) => project.design.layers.find(layer => layer.id === id);
const svg = color => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><rect width="240" height="120" fill="${color}"/><circle cx="180" cy="60" r="40" fill="#E6B97F"/></svg>`);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ['--disable-dev-shm-usage'] });
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  p.setDefaultTimeout(20000);
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  p.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const f = label => p.getByLabel(label, { exact: true });
  const saved = () => p.evaluate(id => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects.find(project => project.id === id), fixture.id);
  const waitLayer = (id, patch) => p.waitForFunction(({ projectId, id, patch }) => {
    const layer = JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.find(layer => layer.id === id);
    return layer && Object.entries(patch).every(([key, value]) => JSON.stringify(layer[key]) === JSON.stringify(value));
  }, { projectId: fixture.id, id, patch });
  const waitParentChange = (id, parentId) => p.waitForFunction(({ projectId, id, parentId }) => {
    const layer = JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.find(layer => layer.id === id);
    return layer && layer.parentId !== parentId;
  }, { projectId: fixture.id, id, parentId });
  const select = name => f(`Select layer ${name}`).click();
  const edit = async (label, value) => { await f(label).fill(String(value)); await f(label).press('Tab'); };
  try {
    await p.addInitScript(project => {
      if (!localStorage.getItem('unwritten.projects.v2')) localStorage.setItem('unwritten.projects.v2', JSON.stringify({ version: 2, projects: [project] }));
    }, fixture);
    const url = new URL(process.env.URL || 'http://localhost:8081');
    url.hash = `/project/${fixture.id}/design?frame=board`;
    await p.goto(url.href);
    await f('Design canvas').waitFor();
    await select('Badge');
    const before = await f('Canvas layer Badge').boundingBox();
    await f('Select layer Button label').click({ modifiers: ['Shift'] });
    await p.keyboard.press('Control+g');
    await waitParentChange('badge', 'board');
    let project = await saved();
    const groupId = at(project, 'badge').parentId;
    assert.equal(at(project, 'label').parentId, groupId);
    assert.equal(at(project, groupId).type, 'group');
    const grouped = await f('Canvas layer Badge').boundingBox();
    assert.ok(Math.abs(before.x - grouped.x) < 1 && Math.abs(before.y - grouped.y) < 1, 'grouping keeps artwork in place');
    const originalTrack = fixture.compositions[0].layers.find(layer => layer.sourceLayerId === 'badge');
    const groupedTrack = project.compositions[0].layers.find(layer => layer.sourceLayerId === 'badge');
    assert.equal(groupedTrack.id, originalTrack.id);
    assert.equal(groupedTrack.orphaned, false);
    assert.deepEqual(groupedTrack.properties[0].keyframes.map(key => [key.id, key.time, key.interpolation]), originalTrack.properties[0].keyframes.map(key => [key.id, key.time, key.interpolation]));
    await p.keyboard.press('Control+Shift+g');
    await waitLayer('badge', { parentId: 'board' });
    await f('Undo').click();
    await waitLayer('badge', { parentId: groupId });
    await f('Redo').click();
    await waitLayer('badge', { parentId: 'board' });
    console.log('Content hierarchy: keyboard grouping/ungrouping, same geometry, stable animation IDs and undo/redo');

    await select('Button label');
    await p.keyboard.press('Control+Alt+g');
    await waitParentChange('label', 'board');
    project = await saved();
    assert.equal(at(project, at(project, 'label').parentId).type, 'frame');
    await f('Undo').click();
    await waitLayer('label', { parentId: 'board' });
    await select('Button label');
    await f('Text sizing').selectOption('auto-width');
    await waitLayer('label', { textSizing: 'auto-width' });
    // Put focus back on a layer before using document shortcuts.
    await select('Button label');
    await p.keyboard.press('Shift+a');
    await waitParentChange('label', 'board');
    project = await saved();
    const buttonId = at(project, 'label').parentId;
    await edit('Layer name', 'Buy button');
    await waitLayer(buttonId, { name: 'Buy button' });
    const oldWidth = at(await saved(), buttonId).width;
    await select('Button label');
    await edit('Text content', 'Continue to checkout');
    await waitLayer('label', { text: 'Continue to checkout' });
    project = await saved();
    assert.ok(at(project, buttonId).width > oldWidth + 80, 'Hug button grows with its label using real browser font metrics');
    assert.ok(Math.abs(at(project, buttonId).width - at(project, 'label').width - 32) < 0.1);
    await f('Undo').click();
    await waitLayer('label', { text: 'Buy' });
    assert.equal(at(await saved(), buttonId).width, oldWidth);
    await f('Redo').click();
    await waitLayer('label', { text: 'Continue to checkout' });
    await f('Export frame').click();
    const svgDownload = p.waitForEvent('download');
    await p.getByRole('button', { name: 'SVG', exact: true }).click();
    const exportedSvg = fs.readFileSync(await (await svgDownload).path(), 'utf8');
    assert.match(exportedSvg, /@font-face/);
    assert.match(exportedSvg, /data:font\/woff2;base64,/);
    await f('Close export').click();
    await f('Font family').selectOption('Georgia');
    await edit('Line height percent', 140);
    await edit('Letter spacing', 1);
    await waitLayer('label', { fontFamily: 'Georgia', lineHeight: 1.4, letterSpacing: 1 });
    assert.match(await f('Canvas layer Button label').locator('svg').evaluate(node => node.ownerDocument.defaultView.getComputedStyle(node).fontFamily), /Georgia/);
    console.log('Content typography: measured text, label-driven Hug, fonts/spacing and atomic undo');

    await select('Buy button');
    await f('Move selection to container').selectOption('card-body');
    await waitLayer(buttonId, { parentId: 'card-body' });
    const beforeDrag = await f('Canvas layer Badge').boundingBox();
    await p.locator('[data-layer-row="badge"]').dragTo(p.locator('[data-layer-row="card-body"]'));
    await waitLayer('badge', { parentId: 'card-body' });
    const afterDrag = await f('Canvas layer Badge').boundingBox();
    assert.ok(Math.abs(beforeDrag.x - afterDrag.x) < 1 && Math.abs(beforeDrag.y - afterDrag.y) < 1, 'sidebar reparenting keeps artwork in place');
    await f('Undo').click();
    await waitLayer('badge', { parentId: 'board' });

    await select('Card body');
    await p.getByRole('button', { name: 'File', exact: true }).click();
    await p.getByRole('menuitem', { name: 'Place image…', exact: true }).click();
    await f('Import image file').setInputFiles({ name: 'GIF still.gif', mimeType: 'image/gif', buffer: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') });
    await p.waitForFunction(projectId => JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.some(layer => layer.name === 'GIF still' && layer.image?.src.startsWith('data:image/png;base64,')), fixture.id);
    await f('Undo').click();
    await p.waitForFunction(projectId => !JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.some(layer => layer.name === 'GIF still'), fixture.id);
    await select('Card body');
    await p.getByRole('button', { name: 'File', exact: true }).click();
    await p.getByRole('menuitem', { name: 'Place image…', exact: true }).click();
    await f('Import image file').setInputFiles({ name: 'Card photo.svg', mimeType: 'image/svg+xml', buffer: svg('#345B4E') });
    await f('Select layer Card photo').waitFor();
    await p.waitForFunction(projectId => JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.some(layer => layer.name === 'Card photo' && layer.image), fixture.id);
    project = await saved();
    const image = project.design.layers.find(layer => layer.name === 'Card photo');
    assert.ok(image?.image?.src.startsWith('data:image/svg+xml;base64,'));
    assert.equal(image.parentId, 'card-body');
    const imageId = image.id;
    await edit('Width', 180);
    await edit('Height', 180);
    await f('Image fit').selectOption('contain');
    await edit('Image focal X percent', 25);
    await p.waitForFunction(({ projectId, id }) => {
      const image = JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.find(layer => layer.id === id)?.image;
      return image?.fit === 'contain' && image.positionX === 25;
    }, { projectId: fixture.id, id: imageId });
    project = await saved();
    assert.equal(at(project, imageId).image.fit, 'contain');
    assert.equal(at(project, imageId).image.positionX, 25);
    const source = at(project, imageId).image.src;
    await f('Replace image').click();
    await f('Import image file').setInputFiles({ name: 'Replacement.svg', mimeType: 'image/svg+xml', buffer: svg('#6E7BA8') });
    await p.waitForFunction(({ projectId, id, source }) => {
      const layer = JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(p => p.id === projectId)?.design.layers.find(l => l.id === id);
      return layer?.image?.src !== source;
    }, { projectId: fixture.id, id: imageId, source });
    project = await saved();
    assert.equal(at(project, imageId).width, 180);
    assert.equal(at(project, imageId).height, 180);
    assert.equal(at(project, imageId).image.fit, 'contain');
    assert.equal(at(project, imageId).image.positionX, 25);
    await f('Image fit').selectOption('cover');

    // Sidebar order is front-to-back; dropping after the button makes the image
    // the first child in the Auto Layout stacking order.
    await p.locator(`[data-layer-row="${imageId}"]`).dragTo(p.locator(`[data-layer-row="${buttonId}"]`), { targetPosition: { x: 80, y: 32 } });
    // Put the image above the nested button in a reusable card container.
    await select('Card body');
    await p.keyboard.press('Shift+a');
    await f('Auto layout height sizing').selectOption('hug');
    await f('Make component').click();
    await f('Insert instance').click();
    await f('Go to main component').waitFor();
    await p.waitForFunction(projectId => JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.some(layer => layer.component?.kind === 'instance' && layer.component.sourceId === 'card-body'), fixture.id);
    project = await saved();
    const instance = project.design.layers.find(layer => layer.component?.kind === 'instance' && layer.component.sourceId === 'card-body');
    assert.ok(instance);
    assert.equal(at(project, instance.component.layerIds[imageId]).image.src, at(project, imageId).image.src);
    assert.equal(at(project, instance.component.layerIds.label).fontFamily, 'Georgia');
    await p.screenshot({ path: path.join(artifacts, 'content-reusable-card.png') });

    await p.locator('[data-layer-row="label"]').getByRole('button', { name: 'Select layer Button label', exact: true }).click();
    await p.getByRole('tab', { name: 'Prototype', exact: true }).click();
    await f('Destination: Detail screen').click();
    await waitLayer('label', { prototypeTargetId: 'detail' });
    await select('Card board');
    await p.getByRole('button', { name: 'Preview prototype', exact: true }).first().click();
    await f('Prototype frame Card board').waitFor();
    assert.equal(await p.locator(`[data-prototype-layer="${imageId}"] image`).count(), 1, 'nested image renders in prototype');
    assert.equal(await p.locator('[data-prototype-layer="label"] text').textContent(), 'Continue to checkout');
    assert.ok(await p.locator(`[data-prototype-layer="${instance.id}"] [data-prototype-layer]`).count() >= 3, 'instance descendants render in prototype');
    await p.locator('[data-prototype-layer="label"]').press('Enter');
    await f('Prototype frame Detail screen').waitFor();
    assert.equal(await f('Preview layer Detail title').textContent(), 'Destination reached');
    await p.getByRole('button', { name: 'Close preview', exact: true }).click();
    console.log('Content assets: import/crop/replace, component reuse and interactive recursive prototype');

    await p.getByRole('tab', { name: 'Design', exact: true }).click();
    await select('Card board');
    await f('Export frame').click();
    const pngDownload = p.waitForEvent('download');
    await p.getByRole('button', { name: 'PNG', exact: true }).click();
    const png = fs.readFileSync(await (await pngDownload).path());
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png.readUInt32BE(16), 900);
    assert.equal(png.readUInt32BE(20), 700);
    const imagePixels = await p.evaluate(async data => {
      const image = new globalThis.Image(); image.src = data; await image.decode();
      const canvas = globalThis.document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
      const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let found = 0;
      for (let i = 0; i < pixels.length; i += 4) if (Math.abs(pixels[i] - 110) < 3 && Math.abs(pixels[i + 1] - 123) < 3 && Math.abs(pixels[i + 2] - 168) < 3 && pixels[i + 3] > 250) found++;
      return found;
    }, `data:image/png;base64,${png.toString('base64')}`);
    assert.ok(imagePixels > 100, 'exported PNG paints the embedded nested SVG image');
    await f('Close export').click();
    await p.getByRole('tab', { name: 'Open in Motion', exact: true }).press('Space');
    await f('Motion canvas').waitFor();
    assert.ok(await p.locator(`[data-source-layer-id="${imageId}"] image`).count());
    await p.getByRole('tab', { name: 'Back to Design', exact: true }).press('Space');
    await f('Design canvas').waitFor();
    const persisted = await saved();
    await p.reload();
    await f('Design canvas').waitFor();
    assert.deepEqual((await saved()).design, persisted.design, 'images, fonts, hierarchy and component metadata survive reload');
    await p.screenshot({ path: path.join(artifacts, 'content-workflow-complete.png') });
    assert.deepEqual(errors, [], `browser errors: ${errors.join('\n')}`);
    console.log('Content persistence: embedded assets and nested design render in Motion and survive reload');
  } catch (error) {
    await p.screenshot({ path: path.join(artifacts, 'content-workflow-fail.png') }).catch(() => {});
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
