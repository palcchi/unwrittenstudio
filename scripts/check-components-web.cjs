// Reusable component UI regression; all mutations go through real editor controls.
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
const fixture = createProject('Component workflow QA');
const make = (id, name, type, parentId, patch) => ({ ...createLayer(type, 1, parentId), id, name, pageId: fixture.design.pages[0].id, ...patch });
fixture.design.layers = [
  make('main', 'Button', 'frame', null, { x: 60, y: 60, width: 300, height: 180 }),
  make('shape', 'Surface', 'rectangle', 'main', { x: 20, y: 20, width: 220, height: 100, fill: '#C8DEFA' }),
  make('title', 'Label', 'text', 'main', { x: 32, y: 46, width: 180, height: 40, text: 'Main label', fill: '#171717', fontSize: 20 }),
];
const layer = (project, id) => project.design.layers.find(item => item.id === id);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ['--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const dragDiagnostics = [];
  const field = name => page.getByLabel(name, { exact: true });
  const saved = () => page.evaluate(id => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects.find(project => project.id === id), fixture.id);
  const waitLayer = (id, values) => page.waitForFunction(({ projectId, id, values }) => {
    const current = JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.find(layer => layer.id === id);
    return current && Object.entries(values).every(([key, value]) => JSON.stringify(current[key]) === JSON.stringify(value));
  }, { projectId: fixture.id, id, values });
  const waitDesign = design => page.waitForFunction(({ id, design }) => JSON.stringify(JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === id)?.design) === JSON.stringify(design), { id: fixture.id, design });
  const waitGeometry = (id, x, y) => page.waitForFunction(({ projectId, id, x, y }) => {
    const current = JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === projectId)?.design.layers.find(layer => layer.id === id);
    return current && Math.abs(current.x - x) < 0.05 && Math.abs(current.y - y) < 0.05;
  }, { projectId: fixture.id, id, x, y });
  const edit = async (name, value) => { await field(name).fill(String(value)); await field(name).press('Tab'); };
  try {
    await page.addInitScript(project => {
      if (!localStorage.getItem('unwritten.projects.v2')) localStorage.setItem('unwritten.projects.v2', JSON.stringify({ version: 2, projects: [project] }));
    }, fixture);
    const url = new URL(process.env.URL || 'http://localhost:8081');
    url.hash = `/project/${fixture.id}/design`;
    await page.goto(url.href);
    await field('Design canvas').waitFor();
    await field('Select layer Button').click();
    await field('Make component').click();
    await page.locator('[data-component-context="main"]').waitFor();
    await waitLayer('main', { component: { kind: 'main' } });
    await field('Insert instance').click();
    await page.locator('[data-component-context="instance"]').waitFor();
    await page.waitForFunction(id => JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === id)?.design.layers.length === 6, fixture.id);
    let current = await saved();
    const instance = current.design.layers.find(item => item.component?.kind === 'instance');
    assert.ok(instance);
    const instanceId = instance.id, titleId = instance.component.layerIds.title, shapeId = instance.component.layerIds.shape;
    assert.equal(current.design.layers.length, 6);
    await edit('Layer name', 'Button instance');
    await waitLayer(instanceId, { name: 'Button instance' });
    await field('Select layer Surface').first().click();
    await field('View').click();
    await page.getByRole('menuitem', { name: 'Fit page', exact: true }).click();
    const beforeCancel = await saved();
    const startDrag = async () => {
      // Fit page updates the viewport in a React effect. Sample the layer bounds
      // and zoom together after its real hit target reaches the canvas; a box
      // read before the fit and zoom read after it can point into the inspector.
      const geometry = await page.waitForFunction(id => {
        const { document } = globalThis;
        const canvas = document.querySelector('[aria-label="Design canvas"]');
        const target = document.querySelector(`[data-layer-id="${id}"]`);
        if (!canvas || !target) return false;
        const box = target.getBoundingClientRect(), viewport = canvas.getBoundingClientRect();
        const start = { x: box.x + box.width * 0.15, y: box.y + box.height * 0.85 };
        const zoom = Number(canvas.getAttribute('data-zoom'));
        const hit = document.elementFromPoint(start.x, start.y)?.closest('[data-layer-id]')?.getAttribute('data-layer-id');
        return zoom > 0 && start.x > viewport.left && start.x < viewport.right && start.y > viewport.top && start.y < viewport.bottom && hit === id
          ? { start, zoom, hit, box: { x: box.x, y: box.y, width: box.width, height: box.height } } : false;
      }, shapeId);
      const { start, zoom, ...details } = await geometry.jsonValue();
      await geometry.dispose();
      dragDiagnostics.push({ start, zoom, ...details });
      await page.keyboard.down('Alt');
      await page.mouse.move(start.x, start.y); await page.mouse.down();
      await page.mouse.move(start.x + 10 * zoom, start.y + 5 * zoom, { steps: 3 });
      await waitGeometry(shapeId, 30, 25);
      return { start, zoom };
    };
    await startDrag();
    await page.keyboard.press('Escape');
    await page.mouse.up(); await page.keyboard.up('Alt');
    await waitDesign(beforeCancel.design);
    assert.equal(layer(await saved(), instanceId).component.overrides[shapeId], undefined, 'Escape removes transient geometry overrides');
    const drag = await startDrag();
    await page.mouse.move(drag.start.x + 30 * drag.zoom, drag.start.y + 15 * drag.zoom, { steps: 5 });
    await waitGeometry(shapeId, 50, 35);
    await page.mouse.up(); await page.keyboard.up('Alt');
    const dragged = await saved();
    assert.deepEqual(new Set(layer(dragged, instanceId).component.overrides[shapeId]), new Set(['x', 'y']), 'every pointer preview retains explicit geometry overrides');
    await field('Select layer Label').first().click();
    await edit('Text content', 'Local label');
    await edit('Fill color hex', '#EE3355');
    await waitLayer(titleId, { text: 'Local label', fill: '#EE3355' });

    await field('Go to main component').click();
    await page.locator('[data-component-context="main"]').waitFor();
    await field('Select layer Label').last().click();
    await edit('Text content', 'Updated source');
    await edit('Fill color hex', '#227744');
    await edit('Font size', 28);
    await waitLayer(titleId, { text: 'Local label', fill: '#EE3355', fontSize: 28 });
    await field('Select layer Surface').last().click();
    await edit('Position X', 70);
    await edit('Position Y', 40);
    await edit('Width', 240);
    await waitLayer(shapeId, { width: 240 });
    current = await saved();
    assert.equal(layer(current, shapeId).x, layer(dragged, shapeId).x, 'source geometry cannot overwrite a dragged instance child');
    assert.equal(layer(current, shapeId).y, layer(dragged, shapeId).y);
    assert.equal(layer(current, instanceId).component.layerIds.title, titleId);
    assert.equal(layer(current, instanceId).component.layerIds.shape, shapeId);
    assert.equal(layer(current, 'title').text, 'Updated source');
    await field('Select layer Button instance').click();
    const beforeReset = await saved();
    await page.screenshot({ path: path.join(artifacts, 'design-components.png') });
    await field('Reset overrides').click();
    await waitLayer(titleId, { text: 'Updated source', fill: '#227744' });
    await waitLayer(instanceId, { name: 'Button' });
    const afterReset = await saved();
    assert.deepEqual(layer(afterReset, instanceId).component.overrides, {});
    await field('Undo').click();
    await waitDesign(beforeReset.design);
    await field('Redo').click();
    await waitDesign(afterReset.design);
    console.log('Component UI: main/instance creation, repeated drag previews, Escape cancellation, stable IDs, propagation, overrides and undoable reset');

    await field('Select layer Button').first().click();
    await page.keyboard.press('Control+d');
    await page.waitForFunction(id => JSON.parse(localStorage.getItem('unwritten.projects.v2') || '{}').projects?.find(project => project.id === id)?.design.layers.length === 9, fixture.id);
    const duplicated = await saved();
    const copy = duplicated.design.layers.find(item => item.component?.kind === 'instance' && item.id !== instanceId);
    assert.ok(copy);
    assert.notEqual(copy.component.layerIds.title, titleId);
    assert.ok(layer(duplicated, copy.component.layerIds.title));
    await field('Undo').click();
    await waitDesign(afterReset.design);
    await field('Select layer Button').first().click();
    await field('Detach instance').click();
    await waitLayer(instanceId, { component: undefined });
    const detached = await saved();
    assert.equal(detached.design.layers.length, afterReset.design.layers.length);
    for (const id of [instanceId, titleId, shapeId]) {
      assert.deepEqual({ ...layer(detached, id), component: undefined }, { ...layer(afterReset, id), component: undefined });
    }
    await field('Undo').click();
    await waitDesign(afterReset.design);
    await field('Redo').click();
    await waitDesign(detached.design);
    await page.reload();
    await field('Design canvas').waitFor();
    await waitDesign(detached.design);
    assert.equal(layer(await saved(), instanceId).component, undefined);
    assert.deepEqual(errors, []);
    console.log('Component UI: duplication remaps child links; detach, shared undo/redo and reload preserve artwork');
  } catch (error) {
    await page.screenshot({ path: path.join(artifacts, 'components-fail.png') });
    fs.writeFileSync(path.join(artifacts, 'components-fail-state.json'), JSON.stringify({
      project: await saved(), dragDiagnostics,
      focus: await page.evaluate(() => {
        const { document } = globalThis;
        return { tag: document.activeElement?.tagName, label: document.activeElement?.getAttribute('aria-label'),
          zoom: document.querySelector('[aria-label="Design canvas"]')?.getAttribute('data-zoom') };
      }),
    }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
