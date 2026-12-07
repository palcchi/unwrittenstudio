const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const from = relative => require(path.resolve(__dirname, '../src', relative));
const { createLayer } = from('domain/design/document.ts');
const { layoutText, setTextMeasurer, measureTextLayer, fontFamilyCss } = from('domain/design/text.ts');
const { applyAutoLayout, defaultAutoLayout, layoutManagedAxes } = from('domain/design/layout.ts');
const { makeComponent, insertComponentInstance } = from('domain/design/components.ts');
const { createProject, ensureComposition } = from('domain/project/project.ts');
const { createProjectEditorStore } = from('domain/commands/projectHistory.ts');
const { designFrameToSvg, compositionFrameToSvg, projectToJson } = from('domain/export/svg.ts');
const { sanitizeProjects } = from('storage/persistence.ts');

// An injected metric makes geometry assertions deterministic while exercising
// the same contract as the browser's real CanvasRenderingContext2D metrics.
setTextMeasurer((text, style) => ({
  width: Array.from(text).length * style.fontSize * (style.fontFamily.startsWith('Georgia') ? 0.7 : 0.5),
  ascent: style.fontSize * 0.8, descent: style.fontSize * 0.2,
}));
const layer = (id, type, parentId, patch = {}) => ({ ...createLayer(type, 1, parentId), id, pageId: 'page', ...patch });
const document = layers => ({ id: 'text-doc', name: 'Typography', background: '#FFFFFF', schemaVersion: 2,
  pages: [{ id: 'page', name: 'Page', background: '#FFFFFF' }], layers });
const at = (doc, id) => doc.layers.find(item => item.id === id);
const text = layer('label', 'text', null, { text: 'Buy', width: 200, height: 70, fontSize: 20, lineHeight: 1.2, textSizing: 'auto-width' });
assert.deepEqual(measureTextLayer(text), { width: 30, height: 24 });
assert.deepEqual(measureTextLayer({ ...text, text: 'Buy\nnow\n', letterSpacing: 2 }), { width: 34, height: 72 });
assert.equal(measureTextLayer({ ...text, fontFamily: 'Georgia' }).width, 42);
assert.equal(fontFamilyCss('url(evil-font)'), 'Inter, sans-serif', 'unsupported families cannot inject CSS');
const wrapped = layoutText({ ...text, text: 'One two three', textSizing: 'auto-height', width: 70 });
assert.deepEqual(wrapped.lines.map(line => line.text), ['One two', 'three']);
assert.equal(wrapped.height, 48);
assert.deepEqual(layoutText({ ...text, text: 'ABCDEFGHI', width: 30 }).lines.map(line => line.text), ['ABC', 'DEF', 'GHI']);
assert.deepEqual(layoutText({ ...text, text: 'e\u0301e\u0301', width: 10 }).lines.map(line => line.text), ['e\u0301', 'e\u0301'], 'long-word wrapping keeps grapheme clusters together');
assert.equal(layoutText({ ...text, text: 'A\r\n\r\nB' }).lines.length, 3);
assert.equal(layoutText({ ...text, text: 'x', textRuns: [{ text: 'Top', fontSize: 10, fill: '#111' }, { text: 'Body', fontSize: 20, fill: '#222' }] }).height, 52);

const legacy = document([{ ...text, textSizing: undefined }]);
assert.equal(applyAutoLayout(legacy), legacy, 'legacy text keeps its saved dimensions without a migration');
assert.equal(applyAutoLayout(document([{ ...text, textSizing: 'fixed' }])).layers[0].width, 200);
const natural = applyAutoLayout(document([text]));
assert.deepEqual([natural.layers[0].width, natural.layers[0].height], [30, 24]);
assert.equal(applyAutoLayout(natural), natural, 'autosizing is idempotent');
assert.deepEqual(layoutManagedAxes(natural, natural.layers[0]), { position: false, width: true, height: true });

const stack = patch => ({ ...defaultAutoLayout('horizontal'), padding: { left: 12, right: 12, top: 8, bottom: 8 }, gap: 8, width: 'hug', height: 'hug', ...patch });
const frame = layer('frame', 'frame', null, { width: 800, height: 600 });
const button = layer('button', 'group', 'frame', { x: 20, y: 40, width: 300, height: 100, autoLayout: stack() });
const buttonDoc = applyAutoLayout(document([frame, button, { ...text, parentId: button.id }]));
assert.deepEqual([at(buttonDoc, 'button').width, at(buttonDoc, 'button').height], [54, 40]);
assert.deepEqual([at(buttonDoc, 'label').x, at(buttonDoc, 'label').y], [12, 8]);
const longDoc = applyAutoLayout({ ...buttonDoc, layers: buttonDoc.layers.map(item => item.id === 'label' ? { ...item, text: 'Buy tickets' } : item) });
assert.equal(at(longDoc, 'button').width, 134, 'changing a label expands its Hug parent in the same action');
assert.equal(at(longDoc, 'button').x, 20);

const card = applyAutoLayout(document([
  layer('card', 'frame', null, { width: 124, autoLayout: stack({ direction: 'vertical', width: 'fixed' }) }),
  layer('inner', 'group', 'card', { autoLayout: stack({ direction: 'vertical', width: 'fixed', padding: { top: 0, right: 0, bottom: 0, left: 0 } }), layoutSizing: { width: 'fill', height: 'fixed' } }),
  { ...text, parentId: 'inner', text: 'One two three four', textSizing: 'auto-height', width: 999, layoutSizing: { width: 'fill', height: 'fixed' } },
  layer('footer', 'rectangle', 'card', { width: 40, height: 20 }),
]));
assert.equal(at(card, 'label').width, 100, 'text wraps to the allocated Fill width, not its stale saved width');
assert.equal(at(card, 'label').height, 48);
assert.equal(at(card, 'inner').height, 48);
assert.equal(at(card, 'footer').y, 64);
assert.equal(at(card, 'card').height, 92, 'nested Hug height incorporates wrapped text in one pass');
assert.equal(applyAutoLayout(card), card);
const narrower = applyAutoLayout({ ...card, layers: card.layers.map(item => item.id === 'card' ? { ...item, width: 84 } : item) });
assert.ok(at(narrower, 'label').height > at(card, 'label').height);
assert.ok(at(narrower, 'footer').y > at(card, 'footer').y);

const main = makeComponent(buttonDoc, 'button');
const placed = insertComponentInstance(main, 'button', { parentId: 'frame', x: 200, y: 100 });
const initial = ensureComposition({ ...createProject('Typography history'), design: applyAutoLayout(placed.doc) }, 'frame');
const store = createProjectEditorStore([initial]);
const current = () => store.getSnapshot().projects[0];
const instanceId = placed.instanceId;
const instanceLabel = at(initial.design, instanceId).component.layerIds.label;
const motionIds = initial.compositions[0].layers.map(item => [item.id, item.sourceLayerId]);
store.begin(initial.id);
store.change(initial.id, project => ({ ...project, design: { ...project.design, layers: project.design.layers.map(item => item.id === 'label'
  ? { ...item, text: 'Continue to checkout', fontFamily: 'Georgia', letterSpacing: 1, lineHeight: 1.5 } : item) } }), 'preview');
store.end(initial.id);
const edited = current();
assert.equal(at(edited.design, instanceLabel).fontFamily, 'Georgia');
assert.equal(at(edited.design, instanceLabel).letterSpacing, 1);
assert.equal(at(edited.design, instanceId).width, at(edited.design, 'button').width);
assert.equal(store.getSnapshot().histories[initial.id].past.length, 1);
assert.deepEqual(edited.compositions[0].layers.map(item => [item.id, item.sourceLayerId]), motionIds);
store.undo(initial.id);
assert.deepEqual(current().design, initial.design, 'undo restores label, font metrics and both component geometries together');
store.redo(initial.id);
assert.deepEqual(current().design, edited.design);
const backup = JSON.parse(projectToJson(edited));
assert.deepEqual(sanitizeProjects(backup.projects)[0].design, edited.design);
const body = svg => svg.replace(/<title>[\s\S]*?<\/title>/, '');
assert.equal(body(designFrameToSvg(edited.design, 'frame')), body(compositionFrameToSvg(edited, edited.compositions[0], 0)), 'static Motion and Design use identical typography output');
assert.match(designFrameToSvg(edited.design, 'frame'), /font-family="Georgia/);

setTextMeasurer();
console.log('Typography checks passed: font metrics, wrapping/graphemes, legacy geometry, nested Hug/Fill, components, undo/redo, JSON and matching Motion/SVG.');
