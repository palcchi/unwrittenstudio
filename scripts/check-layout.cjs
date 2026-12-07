// Auto layout produces ordinary persisted Design geometry, shared by Motion,
// export, components and the project history. No DOM or storage is needed.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const from = relative => require(path.resolve(__dirname, '../src', relative));
const { createLayer } = from('domain/design/document.ts');
const { applyAutoLayout, defaultAutoLayout, layoutManagedAxes, canFillLayoutAxis, MIN_LAYOUT_SIZE } = from('domain/design/layout.ts');
const { createProject, ensureComposition, syncProject } = from('domain/project/project.ts');
const { evaluateMotionLayer } = from('domain/animation/evaluate.ts');
const { designFrameToSvg, compositionFrameToSvg } = from('domain/export/svg.ts');

const layer = (id, type, parentId, patch = {}) => ({ ...createLayer(type, 1, parentId), id, pageId: 'page', ...patch });
const document = layers => ({ id: 'layout-doc', name: 'Layout', background: '#FFFFFF', pages: [{ id: 'page', name: 'Page', background: '#FFFFFF' }], schemaVersion: 2, layers });
const at = (doc, id) => doc.layers.find(item => item.id === id);
const config = (patch = {}) => ({ ...defaultAutoLayout('horizontal'), ...patch });
const padding = { left: 20, right: 30, top: 10, bottom: 20 };
const frame = layer('frame', 'frame', null, { width: 500, height: 200, autoLayout: config({ gap: 10, padding, align: 'center' }) });
const first = layer('first', 'text', 'frame', { x: 80, y: 70, width: 100, height: 40, text: 'Custom label', textRuns: [{ text: 'Keep me', fontSize: 15, fill: '#333333' }], rotation: 12, scaleX: -1, locked: true });
const hidden = layer('hidden', 'rectangle', 'frame', { width: 600, height: 700, visible: false });
const second = layer('second', 'rectangle', 'frame', { width: 80, height: 60 });
const free = layer('free', 'rectangle', null, { width: 30, x: -90, y: 77 });
const original = document([frame, first, hidden, second, free]);
const snapshot = JSON.stringify(original);
const arranged = applyAutoLayout(original);
assert.deepEqual([at(arranged, 'first').x, at(arranged, 'first').y, at(arranged, 'second').x, at(arranged, 'second').y], [20, 75, 130, 65]);
assert.equal(at(arranged, 'hidden'), hidden, 'hidden children leave no gap and retain their own geometry');
assert.equal(at(arranged, 'free'), free, 'free-positioned artwork is untouched');
assert.equal(JSON.stringify(original), snapshot, 'normalization is immutable');
assert.equal(at(arranged, 'first').textRuns, first.textRuns);
assert.equal(at(arranged, 'first').rotation, 12);
assert.equal(at(arranged, 'first').scaleX, -1);
assert.ok(at(arranged, 'first').locked, 'locking prevents direct edits but does not break parent-driven layout');
assert.equal(applyAutoLayout(arranged), arranged, 'an already normalized document keeps its identity');
assert.deepEqual(arranged.layers.map(item => item.id), original.layers.map(item => item.id));
assert.deepEqual(layoutManagedAxes(arranged, at(arranged, 'first')), { position: true, width: false, height: false });

const vertical = applyAutoLayout({ ...original, layers: original.layers.map(item => item.id === 'frame' ? { ...item, autoLayout: config({ direction: 'vertical', gap: 8, padding, width: 'hug', height: 'hug', align: 'end' }) } : item) });
assert.deepEqual([at(vertical, 'frame').width, at(vertical, 'frame').height], [150, 138]);
assert.deepEqual([at(vertical, 'first').x, at(vertical, 'first').y, at(vertical, 'second').x, at(vertical, 'second').y], [20, 10, 40, 58]);
assert.deepEqual(layoutManagedAxes(vertical, at(vertical, 'frame')), { position: false, width: true, height: true });
assert.equal(canFillLayoutAxis(vertical, at(vertical, 'first'), 'width'), false);

const fillDoc = document([
  { ...frame, autoLayout: config({ gap: 10, padding }) },
  { ...first, locked: false, layoutSizing: { width: 'fixed', height: 'fill' } },
  { ...second, layoutSizing: { width: 'fill', height: 'fill' } },
  layer('third', 'rectangle', 'frame', { width: 30, height: 50, layoutSizing: { width: 'fill', height: 'fixed' } }),
]);
const filled = applyAutoLayout(fillDoc);
assert.deepEqual([at(filled, 'first').width, at(filled, 'first').height], [100, 170]);
assert.deepEqual([at(filled, 'second').width, at(filled, 'second').height, at(filled, 'third').width], [165, 170, 165]);
assert.deepEqual([at(filled, 'second').x, at(filled, 'third').x], [130, 305]);
assert.deepEqual(layoutManagedAxes(filled, at(filled, 'second')), { position: true, width: true, height: true });
assert.equal(canFillLayoutAxis(filled, at(filled, 'second'), 'width'), true);

const nested = document([
  layer('outer', 'frame', null, { width: 400, height: 500, autoLayout: config({ direction: 'vertical', width: 'fixed', height: 'hug', padding: { top: 10, right: 10, bottom: 10, left: 10 }, gap: 7 }) }),
  layer('inner', 'group', 'outer', { width: 999, height: 999, autoLayout: config({ width: 'hug', height: 'hug', gap: 6, padding: { top: 5, right: 5, bottom: 5, left: 5 } }), layoutSizing: { width: 'fill', height: 'fixed' } }),
  layer('nested-a', 'rectangle', 'inner', { width: 80, height: 20 }),
  layer('nested-b', 'text', 'inner', { width: 60, height: 40 }),
  layer('outer-b', 'rectangle', 'outer', { width: 20, height: 30 }),
]);
const nestedResult = applyAutoLayout(nested);
assert.deepEqual([at(nestedResult, 'inner').width, at(nestedResult, 'inner').height], [380, 50]);
assert.deepEqual([at(nestedResult, 'outer').width, at(nestedResult, 'outer').height], [400, 107]);
assert.deepEqual([at(nestedResult, 'nested-a').x, at(nestedResult, 'nested-b').x, at(nestedResult, 'outer-b').y], [5, 91, 67]);
assert.equal(at(nestedResult, 'inner').autoLayout.width, 'fixed', 'a nested Fill axis overrides its own incompatible Hug mode');
assert.equal(applyAutoLayout(nestedResult), nestedResult);

const invalidFill = applyAutoLayout({ ...vertical, layers: vertical.layers.map(item => item.id === 'first' ? { ...item, layoutSizing: { width: 'fill', height: 'fill' } } : item) });
assert.deepEqual(at(invalidFill, 'first').layoutSizing, { width: 'fixed', height: 'fixed' }, 'a Hug parent never forms a circular Fill dependency');
assert.equal(applyAutoLayout(invalidFill), invalidFill);
const disabled = { ...arranged, layers: arranged.layers.map(item => item.id === 'frame' ? { ...item, autoLayout: undefined } : item) };
assert.equal(applyAutoLayout(disabled), disabled, 'removing layout leaves computed positions and dimensions intact');
assert.deepEqual(layoutManagedAxes(disabled, at(disabled, 'first')), { position: false, width: false, height: false });
const reordered = applyAutoLayout({ ...arranged, layers: [frame, second, first, hidden, free] });
assert.deepEqual([at(reordered, 'second').x, at(reordered, 'first').x], [20, 110], 'flow follows document order deterministically');

const malformed = applyAutoLayout(document([
  layer('bounds', 'frame', null, { width: Infinity, height: -1, autoLayout: config({ gap: NaN, padding: { top: -2, left: Infinity, bottom: 2e9, right: NaN } }) }),
  layer('tiny', 'rectangle', 'bounds', { width: NaN, height: -50, layoutSizing: { width: 'fill', height: 'fill' } }),
]));
for (const item of malformed.layers) {
  assert.ok(['x', 'y', 'width', 'height'].every(key => Number.isFinite(item[key])));
  assert.ok(item.width >= MIN_LAYOUT_SIZE && item.height >= MIN_LAYOUT_SIZE);
}
assert.equal(at(malformed, 'bounds').autoLayout.gap, 0);
const cycle = document([
  layer('cycle-a', 'group', 'cycle-b', { autoLayout: config() }),
  layer('cycle-b', 'group', 'cycle-a', { autoLayout: config() }),
]);
assert.equal(applyAutoLayout(cycle), cycle, 'cyclic imported ancestry is ignored without recursion or destructive geometry edits');
const deep = document(Array.from({ length: 300 }, (_, index) => layer(`depth-${index}`, 'group', index ? `depth-${index - 1}` : null, { autoLayout: config() })));
assert.equal(applyAutoLayout(deep), deep, 'excessive ancestry is bounded without overflowing the stack');
console.log('auto layout: local stack flow, gaps, padding, alignment, nested Hug/Fill, hidden/locked children, immutability, IDs, min sizes and cycle safety');

const project = ensureComposition({ ...createProject('Layout history'), design: arranged }, 'frame');
const comp = project.compositions[0];
const sourceLinks = comp.layers.map(item => [item.id, item.sourceLayerId]);
const body = svg => svg.replace(/<title>[\s\S]*?<\/title>/, '');
assert.equal(body(compositionFrameToSvg(project, comp, 0)), body(designFrameToSvg(arranged, 'frame')), 'unanimated export matches the normalized Design frame');
const { createProjectEditorStore } = from('domain/commands/projectHistory.ts');
const store = createProjectEditorStore([project]);
const current = () => store.getSnapshot().projects[0];
store.begin(project.id);
for (const gap of [11, 17, 24]) store.change(project.id, value => ({ ...value, design: applyAutoLayout({
  ...value.design, layers: value.design.layers.map(item => item.id === 'frame' ? { ...item, autoLayout: { ...item.autoLayout, gap } } : item),
}) }), 'preview');
assert.equal(store.getSnapshot().histories[project.id].past.length, 0);
store.end(project.id);
const final = current();
assert.equal(store.getSnapshot().histories[project.id].past.length, 1, 'editing layout fields is one shared undo transaction');
assert.equal(at(final.design, 'second').x, 144);
assert.deepEqual(final.compositions[0].layers.map(item => [item.id, item.sourceLayerId]), sourceLinks);
const secondMotion = final.compositions[0].layers.find(item => item.sourceLayerId === 'second');
assert.equal(evaluateMotionLayer(secondMotion, at(final.design, 'second'), 0).x, 144, 'Motion consumes the reflowed live source base');
store.undo(project.id);
assert.deepEqual(current().design, project.design, 'undo restores settings and every affected child together');
store.redo(project.id);
assert.deepEqual(current().design, final.design);
const hugProject = syncProject({ ...final, design: vertical });
assert.equal(hugProject.compositions[0].id, comp.id);
assert.deepEqual([hugProject.compositions[0].width, hugProject.compositions[0].height], [150, 138]);
assert.equal(body(compositionFrameToSvg(hugProject, hugProject.compositions[0], 0)), body(designFrameToSvg(vertical, 'frame')));
console.log('auto layout integration: shared undo/redo, stable Motion links, live source bases, composition resize and matching SVG export');
