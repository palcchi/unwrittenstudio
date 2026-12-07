// Acceptance cases for resizing actual nested content, not a second layout engine.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const from = relative => require(path.resolve(__dirname, '../src', relative));
const { createLayer } = from('domain/design/document.ts');
const { applyAutoLayout, defaultAutoLayout, canFillLayoutAxis, layoutManagedAxes } = from('domain/design/layout.ts');
const { captureConstraintEdits } = from('domain/design/constraints.ts');
const { setTextMeasurer } = from('domain/design/text.ts');
const { createProject, ensureComposition } = from('domain/project/project.ts');
const { createProjectEditorStore } = from('domain/commands/projectHistory.ts');
const { designFrameToSvg, compositionFrameToSvg, projectToJson } = from('domain/export/svg.ts');
const { sanitizeProjects } = from('storage/persistence.ts');
const { upsertKeyframe } = from('domain/motion/composition.ts');
const make = (id, type, parentId, patch = {}) => ({ ...createLayer(type, 1, parentId), id, pageId: 'page', ...patch });
const document = layers => ({ id: 'responsive-doc', name: 'Responsive', schemaVersion: 2, background: '#FFFFFF',
  pages: [{ id: 'page', name: 'Page', background: '#FFFFFF' }], layers });
const at = (doc, id) => doc.layers.find(layer => layer.id === id);
const config = (patch = {}) => ({ ...defaultAutoLayout('horizontal'), padding: { top: 10, right: 10, bottom: 10, left: 10 }, gap: 10, ...patch });
const edit = (doc, id, patch) => ({ ...doc, layers: doc.layers.map(layer => layer.id === id ? { ...layer, ...patch } : layer) });
const fill = { width: 'fill', height: 'fixed' };
const bounds = document([
  make('row', 'frame', null, { width: 600, height: 100, autoLayout: config() }),
  make('fixed', 'rectangle', 'row', { width: 100, height: 40 }),
  make('capped', 'rectangle', 'row', { width: 300, height: 40, layoutSizing: fill, sizeLimits: { minWidth: 50, maxWidth: 120 } }),
  make('flexible', 'rectangle', 'row', { width: 40, height: 40, layoutSizing: fill, sizeLimits: { minWidth: 100 } }),
]);
const allocated = applyAutoLayout(bounds);
assert.deepEqual(['fixed', 'capped', 'flexible'].map(id => [at(allocated, id).x, at(allocated, id).width]), [[10, 100], [120, 120], [250, 340]], 'a capped Fill child returns unused width to its sibling');
assert.equal(applyAutoLayout(allocated), allocated);
const overflow = applyAutoLayout(edit(allocated, 'row', { width: 200 }));
assert.deepEqual([at(overflow, 'capped').width, at(overflow, 'flexible').width], [50, 100], 'insufficient space respects minimums instead of generating negative dimensions');
const limited = applyAutoLayout(document([
  make('box', 'rectangle', null, { width: 20, height: 900, sizeLimits: { minWidth: 80, maxWidth: 40, maxHeight: 200 } }),
]));
assert.deepEqual([at(limited, 'box').width, at(limited, 'box').height], [80, 200], 'limits also apply to free-positioned fixed-size artwork; minimum wins contradictory input');

for (const [justify, expected] of [['start', [20, 130]], ['center', [155, 265]], ['end', [290, 400]], ['space-between', [20, 400]]]) {
  const justified = applyAutoLayout(document([
    make('row', 'frame', null, { width: 500, height: 100, autoLayout: config({ justify, padding: { top: 10, right: 20, bottom: 10, left: 20 } }) }),
    make('left', 'rectangle', 'row', { width: 100, height: 30 }),
    make('right', 'rectangle', 'row', { width: 80, height: 30 }),
  ]));
  assert.deepEqual([at(justified, 'left').x, at(justified, 'right').x], expected, `${justify} distributes the remaining main-axis space`);
  assert.equal(applyAutoLayout(justified), justified);
}
const vertical = applyAutoLayout(document([
  make('columns', 'frame', null, { width: 500, height: 300, autoLayout: config({ direction: 'vertical', width: 'hug', wrap: true, gap: 20, lineGap: 30 }) }),
  make('a', 'rectangle', 'columns', { width: 80, height: 120 }),
  make('b', 'rectangle', 'columns', { width: 100, height: 120 }),
  make('c', 'rectangle', 'columns', { width: 60, height: 120 }),
]));
assert.deepEqual(['a', 'b', 'c'].map(id => [at(vertical, id).x, at(vertical, id).y]), [[10, 10], [10, 150], [140, 10]]);
assert.equal(at(vertical, 'columns').width, 210, 'vertical wrap hugs the widths of its columns and the inter-column gap');
assert.equal(applyAutoLayout(vertical), vertical);
const verticalFill = applyAutoLayout({ ...vertical, layers: vertical.layers.map(layer => layer.id === 'columns'
  ? { ...layer, width: 500, autoLayout: { ...layer.autoLayout, width: 'fixed' } }
  : { ...layer, layoutSizing: { width: 'fill', height: 'fixed' } }) });
assert.deepEqual(['a', 'b', 'c'].map(id => [at(verticalFill, id).x, at(verticalFill, id).width]), [[10, 225], [10, 225], [265, 225]], 'cross Fill shares fixed cross-space between wrapped columns');
assert.equal(applyAutoLayout(verticalFill), verticalFill);
const hugLimits = applyAutoLayout(document([
  make('hug', 'frame', null, { autoLayout: config({ width: 'hug', height: 'hug' }), sizeLimits: { minWidth: 160, maxHeight: 70 } }),
  make('content', 'rectangle', 'hug', { width: 80, height: 120 }),
  make('hidden', 'rectangle', 'hug', { width: 900, height: 900, visible: false }),
]));
assert.deepEqual([at(hugLimits, 'hug').width, at(hugLimits, 'hug').height], [160, 70], 'Hug respects both minimum and maximum bounds without counting hidden content');
assert.equal(at(hugLimits, 'content').height, 120, 'a constrained Hug maximum does not silently squash fixed content');
assert.equal(applyAutoLayout(hugLimits), hugLimits);
const noCircularWrap = applyAutoLayout(edit(vertical, 'columns', { autoLayout: { ...at(vertical, 'columns').autoLayout, height: 'hug' } }));
assert.equal(at(noCircularWrap, 'columns').autoLayout.height, 'fixed', 'wrapping normalizes its main axis to a definite length');

setTextMeasurer((text, style) => ({ width: Array.from(text).length * style.fontSize * 0.5, ascent: style.fontSize * 0.8, descent: style.fontSize * 0.2 }));
const words = 'A flexible card with a useful description that wraps as the available space becomes smaller.';
const cardLayers = n => [
  make(`card-${n}`, 'frame', 'page-frame', { width: 320, height: 300, autoLayout: config({ direction: 'vertical', height: 'hug', padding: { top: 16, right: 16, bottom: 16, left: 16 }, gap: 12 }), layoutSizing: fill, sizeLimits: { minWidth: 280, maxWidth: 450 } }),
  make(`photo-${n}`, 'rectangle', `card-${n}`, { width: 288, height: 120, layoutSizing: fill }),
  make(`title-${n}`, 'text', `card-${n}`, { width: 288, height: 30, text: `Card ${n}`, fontSize: 24, textSizing: 'auto-height', layoutSizing: fill }),
  make(`body-${n}`, 'text', `card-${n}`, { width: 288, height: 80, text: words, fontSize: 16, lineHeight: 1.5, textSizing: 'auto-height', layoutSizing: fill }),
  make(`button-${n}`, 'frame', `card-${n}`, { width: 80, height: 40, autoLayout: config({ width: 'hug', height: 'hug', padding: { top: 8, right: 16, bottom: 8, left: 16 } }) }),
  make(`label-${n}`, 'text', `button-${n}`, { text: 'Read more', fontSize: 16, textSizing: 'auto-width' }),
  make(`badge-${n}`, 'rectangle', `card-${n}`, { x: 240, y: 12, width: 64, height: 20, layoutPosition: 'absolute', constraints: { horizontal: 'end', vertical: 'start' } }),
];
let cards = document([
  make('page-frame', 'frame', null, { width: 1440, height: 900, autoLayout: config({ wrap: true, height: 'hug', gap: 24, lineGap: 32, padding: { top: 24, right: 24, bottom: 24, left: 24 } }) }),
  ...cardLayers(1), ...cardLayers(2), ...cardLayers(3),
]);
cards = applyAutoLayout(captureConstraintEdits(document([]), cards));
const desktop = cards;
assert.deepEqual([1, 2, 3].map(n => [at(cards, `card-${n}`).width, at(cards, `card-${n}`).x, at(cards, `card-${n}`).y]), [[448, 24, 24], [448, 496, 24], [448, 968, 24]]);
assert.equal(at(cards, 'badge-1').x, 368, 'absolute badge remains 16px from the card right edge after Fill sizing');
assert.equal(layoutManagedAxes(cards, at(cards, 'badge-1')).position, false);
assert.equal(canFillLayoutAxis(cards, at(cards, 'badge-1'), 'width'), false);
const desktopBodyHeight = at(cards, 'body-1').height;
const originalHeight = at(cards, 'card-1').height;
const movedBadge = applyAutoLayout(edit(cards, 'badge-1', { y: 900, constraints: undefined, constraintReference: undefined }));
assert.equal(at(movedBadge, 'card-1').height, originalHeight, 'absolute content contributes no Hug size or flow gap');
for (const width of [768, 390, 1440]) {
  cards = applyAutoLayout(edit(cards, 'page-frame', { width }));
  assert.equal(applyAutoLayout(cards), cards, `width ${width} is normalized in one transaction`);
  assert.equal(at(cards, 'badge-1').x + at(cards, 'badge-1').width + 16, at(cards, 'card-1').width);
  if (width === 768) {
    assert.deepEqual([1, 2, 3].map(n => at(cards, `card-${n}`).width), [348, 348, 450]);
    assert.equal(at(cards, 'card-1').y, at(cards, 'card-2').y);
    assert.ok(at(cards, 'card-3').y > at(cards, 'card-2').y);
  } else if (width === 390) {
    assert.deepEqual([1, 2, 3].map(n => at(cards, `card-${n}`).width), [342, 342, 342]);
    assert.ok(at(cards, 'card-1').y < at(cards, 'card-2').y && at(cards, 'card-2').y < at(cards, 'card-3').y);
    assert.ok(at(cards, 'body-1').height > desktopBodyHeight);
    assert.equal(at(cards, 'card-2').y, at(cards, 'card-1').y + at(cards, 'card-1').height + 32);
  }
}
assert.deepEqual(cards, desktop, 'a full desktop/tablet/mobile/desktop resize cycle restores exact layout without history-dependent Fill bases');
let implicitMin = applyAutoLayout({ ...bounds, layers: bounds.layers.map(layer => layer.id === 'row'
  ? { ...layer, autoLayout: { ...layer.autoLayout, wrap: true } }
  : { ...layer, sizeLimits: undefined, layoutSizing: fill }) });
const implicitDesktop = implicitMin;
for (const width of [300, 120, 600]) implicitMin = applyAutoLayout(edit(implicitMin, 'row', { width }));
assert.deepEqual(implicitMin, implicitDesktop, 'Fill without an explicit minimum does not use the previous allocated box as its wrapping basis');
const cappedText = applyAutoLayout(document([
  make('long', 'text', null, { text: 'One two three four', fontSize: 20, lineHeight: 1.2, textSizing: 'auto-width', sizeLimits: { maxWidth: 70 } }),
]));
assert.deepEqual([at(cappedText, 'long').width, at(cappedText, 'long').height], [70, 72], 'max width remeasures Auto width text into matching wrapped height');
assert.equal(applyAutoLayout(cappedText), cappedText);
console.log('responsive layout: bounded Fill, min/max, distribution, horizontal/vertical wrap, measured card resizing, absolute exclusion, anchored badges and idempotence');

const project = ensureComposition({ ...createProject('Responsive history'), design: desktop }, 'page-frame');
const store = createProjectEditorStore([project]);
const current = () => store.getSnapshot().projects[0];
const ids = project.compositions[0].layers.map(layer => [layer.id, layer.sourceLayerId]);
store.begin(project.id);
for (const width of [1000, 768, 390]) store.change(project.id, value => ({ ...value, design: edit(value.design, 'page-frame', { width }) }), 'preview');
store.end(project.id);
const mobile = current();
assert.equal(store.getSnapshot().histories[project.id].past.length, 1);
assert.deepEqual(mobile.compositions[0].layers.map(layer => [layer.id, layer.sourceLayerId]), ids);
assert.equal(mobile.compositions[0].width, 390);
const body = svg => svg.replace(/<title>[\s\S]*?<\/title>/, '');
assert.equal(body(designFrameToSvg(mobile.design, 'page-frame')), body(compositionFrameToSvg(mobile, mobile.compositions[0], 0)), 'Motion and export consume exactly the persisted responsive geometry');
assert.deepEqual(sanitizeProjects(JSON.parse(projectToJson(mobile)).projects)[0].design, mobile.design);
store.undo(project.id); assert.deepEqual(current().design, project.design);
store.redo(project.id); assert.deepEqual(current().design, mobile.design);
const animated = { ...project, compositions: project.compositions.map(composition => ({ ...composition, layers: composition.layers.map(layer => layer.sourceLayerId === 'badge-1'
  ? upsertKeyframe(upsertKeyframe(layer, 'opacity', 0, 0, 'linear'), 'opacity', 1, 1, 'ease-in-out') : layer) })) };
const animatedStore = createProjectEditorStore([animated]);
const motion = animated.compositions[0].layers.find(layer => layer.sourceLayerId === 'badge-1');
animatedStore.change(animated.id, value => ({ ...value, design: edit(value.design, 'page-frame', { width: 390 }) }));
assert.deepEqual(animatedStore.getSnapshot().projects[0].compositions[0].layers.find(layer => layer.id === motion.id).props, motion.props, 'layout changes preserve existing animation keys and easing');
setTextMeasurer();
console.log('responsive integration: shared gesture undo/redo, stable composition/source IDs and keys, JSON reload, and matching Design/Motion SVG');
