// Real browser checks for multi-selection, precision drawing and auto layout.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const { createProject } = require('../src/domain/project/project.ts');
const { createLayer } = require('../src/domain/design/document.ts');
const artifacts = path.join(require('node:os').tmpdir(), 'unwritten-pages-qa');
fs.mkdirSync(artifacts, { recursive: true });
const fixture = createProject('Design workflow QA');
const pageId = fixture.design.pages[0].id;
const make = (id, name, type, parentId, patch) => ({ ...createLayer(type, 1, parentId), id, name, pageId, ...patch });
fixture.design.layers = [
  make('qa-frame', 'Layout Frame', 'frame', null, { x: 80, y: 80, width: 600, height: 420 }),
  make('qa-a', 'Card A', 'rectangle', 'qa-frame', { x: 40, y: 50, width: 80, height: 40, fill: '#F3C890' }),
  make('qa-b', 'Card B', 'rectangle', 'qa-frame', { x: 220, y: 150, width: 120, height: 60, fill: '#CAD9F5' }),
  make('qa-text', 'Caption', 'text', 'qa-frame', { x: 40, y: 280, width: 200, height: 40, text: 'Keep this caption', fill: '#454545',
    textRuns: [{ text: 'Keep this ', fontSize: 16, fill: '#454545', fontWeight: '400' }, { text: 'caption', fontSize: 18, fill: '#767676', fontWeight: '600' }] }),
];
const item = (project, id) => project.design.layers.find(layer => layer.id === id);
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 0.01, `${message}: expected ${expected}, received ${actual}`);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ['--disable-dev-shm-usage'] });
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', error => errors.push(error.message));
  p.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const f = label => p.getByLabel(label, { exact: true });
  const saved = () => p.evaluate(id => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects.find(project => project.id === id), fixture.id);
  const waitLayer = (id, values) => p.waitForFunction(({ projectId, id, values }) => {
    const layer = JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.find(layer => layer.id === id);
    return layer && Object.entries(values).every(([key, value]) => JSON.stringify(layer[key]) === JSON.stringify(value));
  }, { projectId: fixture.id, id, values });
  const waitDesign = design => p.waitForFunction(({ id, design }) => {
    const current = JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === id)?.design;
    return JSON.stringify(current) === JSON.stringify(design);
  }, { id: fixture.id, design });
  const waitPosition = (id, x) => p.waitForFunction(({ projectId, id, x }) => {
    const layer = JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.find(layer => layer.id === id);
    return layer && Math.abs(layer.x - x) < 0.01;
  }, { projectId: fixture.id, id, x });
  const expectVerticalSnapGuide = async () => {
    const guide = p.locator('[data-snap-guide="x"]').first();
    // An SVG line has zero-width geometry even when its stroke is painted.
    // Check its actual stroke and clipped screen-space length instead of
    // Playwright's rectangular visibility heuristic.
    await guide.waitFor({ state: 'attached' });
    const rendered = await guide.evaluate(line => {
      const viewport = line.closest('[aria-label="Design canvas"]')?.getBoundingClientRect();
      const matrix = line.getScreenCTM();
      if (!viewport || !matrix) return { painted: false, visibleLength: 0, vertical: false };
      const point = (x, y) => ({ x: matrix.a * x + matrix.c * y + matrix.e, y: matrix.b * x + matrix.d * y + matrix.f });
      const start = point(Number.parseFloat(line.getAttribute('x1')), Number.parseFloat(line.getAttribute('y1')));
      const end = point(Number.parseFloat(line.getAttribute('x2')), Number.parseFloat(line.getAttribute('y2')));
      const style = line.ownerDocument.defaultView.getComputedStyle(line);
      let painted = style.stroke !== 'none' && style.stroke !== 'transparent' && !/rgba\([^)]*,\s*0(?:\.0*)?\)/.test(style.stroke)
        && Number.parseFloat(style.strokeWidth) > 0 && Number(style.strokeOpacity) > 0;
      for (let element = line; element; element = element.parentElement) {
        const ancestor = line.ownerDocument.defaultView.getComputedStyle(element);
        if (ancestor.display === 'none' || ancestor.visibility === 'hidden' || ancestor.visibility === 'collapse' || Number(ancestor.opacity) === 0) painted = false;
      }
      const finite = [start.x, start.y, end.x, end.y].every(Number.isFinite);
      const vertical = finite && Math.abs(start.x - end.x) < 0.01;
      const insideX = start.x > viewport.left && start.x < viewport.right;
      const visibleLength = vertical && insideX ? Math.max(0, Math.min(Math.max(start.y, end.y), viewport.bottom) - Math.max(Math.min(start.y, end.y), viewport.top)) : 0;
      return { painted, vertical, visibleLength, stroke: style.stroke, strokeWidth: style.strokeWidth };
    });
    assert.ok(rendered.painted, `snap guide must have a visible stroke: ${JSON.stringify(rendered)}`);
    assert.ok(rendered.vertical && rendered.visibleLength > 1, `snap guide must span visible canvas pixels: ${JSON.stringify(rendered)}`);
  };
  const editNumber = async (label, value) => { await f(label).fill(String(value)); await f(label).press('Tab'); };
  const dragNearLeftEdge = async (alt = false) => {
    await f('Select layer Card B').click();
    const zoom = Number(await f('Design canvas').getAttribute('data-zoom'));
    const box = await f('Canvas layer Card B').boundingBox();
    assert.ok(box && zoom > 0);
    const source = item(await saved(), 'qa-b');
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (alt) await p.keyboard.down('Alt');
    await p.mouse.move(start.x, start.y);
    await p.mouse.down();
    await p.mouse.move(start.x + (40 - source.x) * zoom + 3, start.y, { steps: 8 });
    return { zoom, expectedX: 40 + 3 / zoom };
  };
  try {
    await p.addInitScript(project => {
      if (!localStorage.getItem('unwritten.projects.v2')) localStorage.setItem('unwritten.projects.v2', JSON.stringify({ version: 2, projects: [project] }));
    }, fixture);
    const url = new URL(process.env.URL || 'http://localhost:8081');
    url.hash = `/project/${fixture.id}/design`;
    await p.goto(url.href);
    await f('Design canvas').waitFor();
    await f('Layout Frame canvas').waitFor();
    const initial = await saved();

    await f('Select layer Card A').click();
    await f('Select layer Caption').click({ modifiers: ['Shift'] });
    await f('Selection summary').waitFor();
    assert.equal(await f('Width').getAttribute('placeholder'), 'Mixed');
    assert.equal(await f('Width').inputValue(), '');
    assert.equal(await f('Fill color hex').getAttribute('placeholder'), 'Mixed');
    assert.equal(await f('Text content').count(), 0, 'a heterogeneous selection must not expose one layer’s text editor');
    await p.screenshot({ path: path.join(artifacts, 'design-mixed.png') });
    await f('Fill color hex').fill('#2870FF');
    await f('Fill color hex').press('Tab');
    await waitLayer('qa-a', { fill: '#2870FF' });
    await waitLayer('qa-text', { fill: '#2870FF' });
    const colored = await saved();
    assert.equal(item(colored, 'qa-b').fill, item(initial, 'qa-b').fill, 'unselected layers retain their fill');
    assert.equal(item(colored, 'qa-text').text, item(initial, 'qa-text').text);
    assert.deepEqual(item(colored, 'qa-text').textRuns, item(initial, 'qa-text').textRuns.map(run => ({ ...run, fill: '#2870FF' })), 'multi-fill changes color without replacing rich text content or typography');
    await f('Undo').click();
    await waitDesign(initial.design);
    console.log('Design multi-select: Mixed fields, shared fill, rich text preservation and one-step undo');

    await dragNearLeftEdge();
    await expectVerticalSnapGuide();
    await waitLayer('qa-b', { x: 40 });
    await p.screenshot({ path: path.join(artifacts, 'design-snap.png') });
    await f('Design canvas').dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true });
    await p.mouse.up();
    await waitDesign(initial.design);
    assert.equal(await p.locator('[data-snap-guide]').count(), 0, 'cancelled dragging clears alignment guides');

    const bypass = await dragNearLeftEdge(true);
    await p.mouse.up();
    await p.keyboard.up('Alt');
    await waitPosition('qa-b', bypass.expectedX);
    assert.equal(await p.locator('[data-snap-guide]').count(), 0);
    const bypassed = await saved();
    close(item(bypassed, 'qa-b').x, bypass.expectedX, 'Alt preserves the unsnapped pointer position');
    await f('Undo').click();
    await waitDesign(initial.design);
    await dragNearLeftEdge();
    await expectVerticalSnapGuide();
    await p.mouse.up();
    await waitLayer('qa-b', { x: 40 });
    await f('Undo').click();
    await waitDesign(initial.design);
    console.log('Design precision: visible alignment guide, pointer cancellation, Alt bypass and one-step gesture undo');

    await f('Select layer Layout Frame').click();
    await f('Add auto layout').click();
    await f('Auto layout gap').waitFor();
    await waitLayer('qa-a', { x: 16, y: 16 });
    const defaultLayout = await saved();
    assert.equal(item(defaultLayout, 'qa-frame').autoLayout.direction, 'vertical');
    assert.equal(item(defaultLayout, 'qa-b').y, 72);
    await f('Auto layout gap').fill('2');
    await f('Auto layout gap').fill('24');
    await f('Auto layout gap').press('Tab');
    await waitLayer('qa-b', { y: 80 });
    const spaced = await saved();
    await f('Undo').click();
    await waitDesign(defaultLayout.design);
    await f('Redo').click();
    await waitDesign(spaced.design);
    await editNumber('Auto layout padding left', 32);
    await editNumber('Auto layout padding top', 12);
    await waitLayer('qa-a', { x: 32, y: 12 });
    await f('Auto layout width sizing').selectOption('hug');
    await waitLayer('qa-frame', { width: 248 });
    await f('Auto layout height sizing').selectOption('hug');
    await waitLayer('qa-frame', { height: 216 });
    assert.equal(await f('Width').isEditable(), false, 'Hug width is computed from its children');
    assert.equal(await f('Height').isEditable(), false);

    await f('Select layer Card B').click();
    assert.equal(await f('Position X').isEditable(), false, 'auto-layout children cannot accept unrelated free positions');
    assert.equal(await f('Auto layout width sizing').locator('option[value="fill"]').isDisabled(), true, 'Hug and Fill cannot form a circular dependency');
    await f('Select layer Layout Frame').click();
    await f('Auto layout width sizing').selectOption('fixed');
    await f('Select layer Card B').click();
    await f('Auto layout width sizing').selectOption('fill');
    await waitLayer('qa-b', { width: 200, layoutSizing: { width: 'fill', height: 'fixed' } });
    assert.equal(await f('Width').isEditable(), false, 'Fill width is computed from its parent');
    const beforeFillUndo = await saved();
    await f('Undo').click();
    await waitLayer('qa-b', { width: 120 });
    await f('Redo').click();
    await waitDesign(beforeFillUndo.design);
    await p.screenshot({ path: path.join(artifacts, 'design-auto-layout.png') });

    await f('Select layer Layout Frame').click();
    await f('Remove auto layout').click();
    await f('Add auto layout').waitFor();
    const expectedWithoutLayout = { ...beforeFillUndo.design, layers: beforeFillUndo.design.layers.map(layer => layer.id === 'qa-frame' ? { ...layer, autoLayout: undefined } : layer) };
    await waitDesign(expectedWithoutLayout);
    const withoutLayout = await saved();
    for (const id of ['qa-a', 'qa-b', 'qa-text']) {
      const before = item(beforeFillUndo, id), after = item(withoutLayout, id);
      assert.deepEqual([after.x, after.y, after.width, after.height], [before.x, before.y, before.width, before.height]);
    }
    assert.equal(item(withoutLayout, 'qa-frame').autoLayout, undefined);
    await f('Undo').click();
    await waitDesign(beforeFillUndo.design);
    await p.reload();
    await f('Design canvas').waitFor();
    await waitDesign(beforeFillUndo.design);
    assert.deepEqual((await saved()).design.layers.map(layer => layer.id), initial.design.layers.map(layer => layer.id));
    assert.equal(item(await saved(), 'qa-text').text, item(initial, 'qa-text').text);
    console.log('Auto layout UI: gap/padding, Hug/Fill constraints, disabled managed fields, one-step undo, off preserves geometry and reload persistence');
    assert.deepEqual(errors, []);
  } catch (error) {
    await p.screenshot({ path: path.join(artifacts, 'design-workflows-fail.png') });
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
