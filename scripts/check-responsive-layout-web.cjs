// End-to-end responsive cards: real inspector edits and the persisted renderer.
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
const { applyAutoLayout, defaultAutoLayout } = require('../src/domain/design/layout.ts');
const { upsertKeyframe } = require('../src/domain/motion/composition.ts');
const artifacts = path.join(require('node:os').tmpdir(), 'unwritten-pages-qa');
fs.mkdirSync(artifacts, { recursive: true });
let fixture = createProject('Responsive layout QA');
const pageId = fixture.design.pages[0].id;
const make = (id, name, type, parentId, patch = {}) => ({ ...createLayer(type, 1, parentId), id, name, pageId, ...patch });
const pad = n => ({ top: n, right: n, bottom: n, left: n });
const photo = color => 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="180"><rect width="400" height="180" fill="' + color + '"/><circle cx="300" cy="55" r="95" fill="#EADBC8"/><path d="M0 180L130 45L270 180Z" fill="#FFFFFF" fill-opacity=".35"/></svg>').toString('base64');
fixture.design.layers = [
  make('board', 'Responsive board', 'frame', null, {
    x: 60, y: 60, width: 1440, height: 700, fill: '#F4F4F6', clip: true,
    autoLayout: { ...defaultAutoLayout('horizontal'), padding: pad(32), gap: 24, height: 'hug' },
  }),
  ...['#A8B7AB', '#AAAEC7', '#C5B5A5'].flatMap((color, i) => {
    const n = i + 1, id = 'card-' + n;
    return [
      make(id, 'Card ' + n, 'frame', 'board', {
        width: 320, height: 440, fill: '#FFFFFF', cornerRadius: 16, stroke: '#E5E5EA', strokeWidth: 1,
        autoLayout: { ...defaultAutoLayout('vertical'), gap: 12, padding: pad(16), height: 'hug' },
        layoutSizing: { width: 'fill', height: 'fixed' },
        ...(n > 1 ? { sizeLimits: { minWidth: 280, maxWidth: 420 } } : {}),
      }),
      make('photo-' + n, 'Photo ' + n, 'image', id, {
        width: 288, height: 160, cornerRadius: 10,
        layoutSizing: { width: 'fill', height: 'fixed' },
        image: { src: photo(color), fit: 'cover', positionX: 50, positionY: 50, naturalWidth: 400, naturalHeight: 180 },
      }),
      make('title-' + n, 'Title ' + n, 'text', id, {
        width: 288, height: 32, fontSize: 22, fontWeight: '600', text: ['Make room for ideas', 'A quieter workspace', 'Designed to adapt'][i],
        textSizing: 'auto-height', layoutSizing: { width: 'fill', height: 'fixed' },
      }),
      make('description-' + n, 'Description ' + n, 'text', id, {
        width: 288, height: 60, fontSize: 15, lineHeight: 1.5, fill: '#65656B',
        text: 'A flexible card with thoughtful spacing, a useful image, and room for a longer description.',
        textSizing: 'auto-height', layoutSizing: { width: 'fill', height: 'fixed' },
      }),
      make('button-' + n, 'Button ' + n, 'frame', id, {
        width: 150, height: 40, fill: '#242429', cornerRadius: 8,
        autoLayout: { ...defaultAutoLayout('horizontal'), gap: 0, padding: { top: 10, bottom: 10, left: 14, right: 14 }, width: 'hug', height: 'hug' },
      }),
      make('label-' + n, 'Button label ' + n, 'text', 'button-' + n, {
        text: 'View project', width: 120, height: 20, fontSize: 13, fontWeight: '500', fill: '#FFFFFF', textSizing: 'auto-width',
      }),
      ...(n === 1 ? [make('badge', 'New badge', 'rectangle', id, {
        width: 72, height: 24, fill: '#F7F3EB', cornerRadius: 6, label: 'NEW', labelFontSize: 10, labelFill: '#464038',
      })] : []),
    ];
  }),
  make('panel', 'Pinned panel', 'frame', null, { x: 1660, y: 60, width: 600, height: 240, fill: '#F6F6F8' }),
  make('panel-content', 'Pinned content', 'rectangle', 'panel', { x: 24, y: 24, width: 552, height: 192, fill: '#E5ECE8', cornerRadius: 12 }),
  make('close', 'Close control', 'rectangle', 'panel', { x: 536, y: 24, width: 40, height: 40, fill: '#28282D', cornerRadius: 8 }),
  make('center', 'Centered mark', 'ellipse', 'panel', { x: 288, y: 108, width: 24, height: 24, fill: '#A8B7AB' }),
];
fixture.design = applyAutoLayout(fixture.design);
fixture = ensureComposition(fixture, 'board');
fixture.compositions[0].layers = fixture.compositions[0].layers.map(layer => layer.sourceLayerId === 'photo-1'
  ? upsertKeyframe(upsertKeyframe(layer, 'opacity', 0, 1, 'linear'), 'opacity', 1, 0.5, 'ease-in-out') : layer);
const at = (project, id) => project.design.layers.find(layer => layer.id === id);
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 0.02, message + ': ' + actual + ' != ' + expected);
const geom = project => project.design.layers.map(layer => [layer.id, layer.x, layer.y, layer.width, layer.height]);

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
  const waitDesign = design => p.waitForFunction(({ id, design }) => JSON.stringify(JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === id)?.design) === JSON.stringify(design), { id: fixture.id, design });
  const edit = async (label, value) => { await f(label).fill(String(value)); await f(label).press('Tab'); };
  const select = name => f('Select layer ' + name).click();
  const fit = async () => { await select('Responsive board'); await p.keyboard.press('Shift+2'); };
  const expectBadge = project => {
    const card = at(project, 'card-1'), badge = at(project, 'badge');
    near(card.width - badge.x - badge.width, 20, 'absolute badge right margin');
    near(badge.y, 20, 'absolute badge top margin');
  };
  try {
    await p.addInitScript(project => {
      if (!localStorage.getItem('unwritten.projects.v2')) localStorage.setItem('unwritten.projects.v2', JSON.stringify({ version: 2, projects: [project] }));
    }, fixture);
    const url = new URL(process.env.URL || 'http://localhost:8081');
    url.hash = '/project/' + fixture.id + '/design?frame=board';
    await p.goto(url.href);
    await f('Design canvas').waitFor();
    await select('Responsive board');
    await f('Auto layout wrap').click();
    await edit('Auto layout line gap', 32);
    await f('Auto layout main-axis distribution').selectOption('space-between');
    await p.waitForFunction(id => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects.find(p => p.id === id).design.layers.find(l => l.id === 'board').autoLayout.justify === 'space-between', fixture.id);
    assert.equal(await f('Auto layout width sizing').locator('option[value="hug"]').isDisabled(), true, 'wrapped main axis cannot create a Hug cycle');

    await select('Card 1');
    await f('Size limits').click();
    await edit('Minimum width', 280);
    await edit('Maximum width', 420);
    await waitLayer('card-1', { sizeLimits: { minWidth: 280, maxWidth: 420 }, width: 420 });
    await f('Remove maximum width').click();
    await waitLayer('card-1', { sizeLimits: { minWidth: 280 } });
    await f('Undo').click();
    await waitLayer('card-1', { sizeLimits: { minWidth: 280, maxWidth: 420 } });

    await select('New badge');
    assert.equal(await f('Position X').isEditable(), false);
    await f('Layout position').selectOption('absolute');
    await waitLayer('badge', { layoutPosition: 'absolute' });
    assert.equal(await f('Position X').isEditable(), true, 'absolute children are free to position');
    await edit('Position X', 328);
    await edit('Position Y', 20);
    await f('Horizontal constraint').selectOption('end');
    await f('Vertical constraint').selectOption('start');
    await waitLayer('badge', { constraints: { horizontal: 'end', vertical: 'start' } });
    let project = await saved();
    expectBadge(project);
    const wide = project;
    near(at(wide, 'card-1').y, at(wide, 'card-3').y, 'wide cards share a row');
    await fit();
    await p.screenshot({ path: path.join(artifacts, 'responsive-wide.png') });

    await edit('Width', 768);
    await waitLayer('board', { width: 768 });
    const medium = await saved();
    near(at(medium, 'card-1').width, 340, 'two cards share tablet space');
    near(at(medium, 'card-1').y, at(medium, 'card-2').y, 'tablet first row');
    assert.ok(at(medium, 'card-3').y >= at(medium, 'card-1').y + at(medium, 'card-1').height + 32);
    expectBadge(medium);
    await edit('Width', 390);
    await waitLayer('board', { width: 390 });
    const narrow = await saved();
    for (const id of ['card-1', 'card-2', 'card-3']) near(at(narrow, id).width, 326, 'narrow card fills inner width');
    assert.ok(at(narrow, 'card-2').y >= at(narrow, 'card-1').y + at(narrow, 'card-1').height + 32);
    assert.ok(at(narrow, 'card-3').y >= at(narrow, 'card-2').y + at(narrow, 'card-2').height + 32);
    assert.ok(at(narrow, 'description-1').height >= at(wide, 'description-1').height);
    expectBadge(narrow);
    await f('Undo').click();
    await waitDesign(medium.design);
    await f('Redo').click();
    await waitDesign(narrow.design);
    await fit();
    await p.screenshot({ path: path.join(artifacts, 'responsive-narrow.png') });
    await edit('Width', 1440);
    await waitLayer('board', { width: 1440 });
    assert.deepEqual(geom(await saved()), geom(wide), 'round-trip resize has no anchor or line-packing drift');
    console.log('Responsive layout: real min/max, wrap, distribution, absolute badge, 1440/768/390, undo and deterministic round trip');

    await select('Description 1');
    await edit('Text content', 'A longer description should make this card taller while preserving its spacing and the small badge pinned to its top corner. The neighboring cards remain independent and the next wrapped row must clear the tallest card.');
    await waitLayer('description-1', { text: 'A longer description should make this card taller while preserving its spacing and the small badge pinned to its top corner. The neighboring cards remain independent and the next wrapped row must clear the tallest card.' });
    project = await saved();
    assert.ok(at(project, 'card-1').height > at(wide, 'card-1').height);
    expectBadge(project);
    await select('Close control');
    await f('Horizontal constraint').selectOption('end');
    await f('Vertical constraint').selectOption('start');
    await select('Centered mark');
    await f('Horizontal constraint').selectOption('center');
    await f('Vertical constraint').selectOption('center');
    await select('Pinned content');
    await f('Horizontal constraint').selectOption('stretch');
    await f('Vertical constraint').selectOption('stretch');
    await select('Pinned panel');
    await edit('Width', 340);
    await edit('Height', 300);
    await waitLayer('panel', { width: 340, height: 300 });
    project = await saved();
    near(at(project, 'panel-content').width, 292, 'stretch preserves side margins');
    near(at(project, 'panel-content').height, 252, 'stretch preserves vertical margins');
    near(at(project, 'close').x, 276, 'right pinned control');
    near(at(project, 'center').x, 158, 'centered control x');
    near(at(project, 'center').y, 138, 'centered control y');
    console.log('Responsive constraints: free frame anchors, stretch, center, text-driven Hug and pinned overlay');

    await select('Card 1');
    await f('Make component').click();
    await f('Insert instance').click();
    await f('Go to main component').waitFor();
    await f('Auto layout width sizing').selectOption('fixed');
    await edit('Width', 300);
    await p.waitForFunction(id => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects.find(p => p.id === id).design.layers.some(l => l.component?.kind === 'instance' && l.component.sourceId === 'card-1' && l.width === 300), fixture.id);
    project = await saved();
    const instance = project.design.layers.find(l => l.component?.kind === 'instance' && l.component.sourceId === 'card-1');
    const instanceBadge = at(project, instance.component.layerIds.badge);
    near(instance.width - instanceBadge.x - instanceBadge.width, 20, 'component instance respects its own width');
    assert.equal(instance.component.overrides[instanceBadge.id], undefined, 'derived badge geometry is not an explicit component override');
    const originalTrack = fixture.compositions[0].layers.find(l => l.sourceLayerId === 'photo-1');
    const currentTrack = project.compositions.find(c => c.sourceFrameId === 'board').layers.find(l => l.sourceLayerId === 'photo-1');
    assert.equal(currentTrack.id, originalTrack.id);
    assert.deepEqual(currentTrack.properties, originalTrack.properties, 'responsive edits preserve animation keys');

    await fit();
    await edit('Width', 768);
    await waitLayer('board', { width: 768 });
    project = await saved();
    await p.getByRole('button', { name: 'Preview prototype', exact: true }).first().click();
    await f('Prototype frame Responsive board').waitFor();
    const prototypeBox = await p.locator('[data-prototype-layer="card-1"]').evaluate(el => ({ width: parseFloat(el.style.width), height: parseFloat(el.style.height) }));
    near(prototypeBox.width, at(project, 'card-1').width, 'prototype card width matches Design');
    near(prototypeBox.height, at(project, 'card-1').height, 'prototype card height matches Design');
    await p.getByRole('button', { name: 'Close preview', exact: true }).click();
    await p.getByRole('tab', { name: 'Open in Motion', exact: true }).press('Space');
    await f('Motion canvas').waitFor();
    const motionBox = await p.locator('[data-source-layer-id="card-1"]').evaluate(el => ({ width: parseFloat(el.style.width), height: parseFloat(el.style.height) }));
    near(motionBox.width, at(project, 'card-1').width, 'Motion card width matches Design');
    near(motionBox.height, at(project, 'card-1').height, 'Motion card height matches Design');
    await p.getByRole('tab', { name: 'Back to Design', exact: true }).press('Space');
    await f('Design canvas').waitFor();
    await select('Responsive board');
    await f('Export frame').click();
    const download = p.waitForEvent('download');
    await p.getByRole('button', { name: 'SVG', exact: true }).click();
    const svg = fs.readFileSync(await (await download).path(), 'utf8');
    assert.match(svg, /width="768"/);
    assert.ok(svg.includes('data:image/svg+xml;base64,'), 'responsive SVG includes nested images');
    await f('Close export').click();
    const persisted = await saved();
    await p.reload();
    await f('Design canvas').waitFor();
    assert.deepEqual((await saved()).design, persisted.design, 'responsive metadata and computed geometry survive reload');
    await fit();
    await p.screenshot({ path: path.join(artifacts, 'responsive-complete.png') });
    assert.deepEqual(errors, [], 'responsive workflow should have no browser errors');
    console.log('Responsive integration: component anchors, stable Motion keys, prototype/Motion geometry, export and reload');
  } catch (error) {
    await p.screenshot({ path: path.join(artifacts, 'responsive-fail.png') }).catch(() => {});
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
