// Cross-workspace history and explicit animation state, without a browser.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const from = relative => require(path.resolve(__dirname, '../src', relative));
const { createProjectEditorStore } = from('domain/commands/projectHistory.ts');
const { isSameProject, MOTION_HISTORY_LIMIT } = from('domain/commands/motionHistory.ts');
const { createProject, ensureComposition } = from('domain/project/project.ts');
const { createComposition, findProp, upsertKeyframe } = from('domain/motion/composition.ts');
const { editMotionProperty, makePropertyStatic, motionBaseValue, propertyState, restorePropertySource } = from('domain/motion/propertyEditing.ts');
const { evaluateMotionLayer } = from('domain/animation/evaluate.ts');
const { isUsableProject, sanitizeProjects } = from('storage/persistence.ts');

const initial = { ...createProject('Workflow', true), compositions: [] };
const frameId = initial.design.layers.find(layer => layer.type === 'frame').id;
const source = initial.design.layers.find(layer => layer.type === 'text');
const sourceId = source.id;
const store = createProjectEditorStore([initial]);
const project = () => store.getSnapshot().projects.find(item => item.id === initial.id);
const history = () => store.getSnapshot().histories[initial.id] ?? { past: [], future: [] };
const moveSource = x => current => ({ ...current, design: { ...current.design, layers: current.design.layers.map(layer => layer.id === sourceId ? { ...layer, x } : layer) } });
let notifications = 0;
const unsubscribe = store.subscribe(() => { notifications++; });

store.change(initial.id, moveSource(source.x + 40));
assert.equal(history().past.length, 1);
store.change(initial.id, current => ensureComposition(current, frameId), 'system');
assert.equal(history().past.length, 1, 'opening Motion is a system transition, not another document edit');
const compositionId = project().compositions[0].id;
const layerId = project().compositions[0].layers.find(layer => layer.sourceLayerId === sourceId).id;
const replaceMotionLayer = update => current => ({ ...current, compositions: current.compositions.map(comp => comp.id === compositionId ? {
  ...comp, layers: comp.layers.map(layer => layer.id === layerId ? update(layer) : layer),
} : comp) });
store.change(initial.id, replaceMotionLayer(layer => upsertKeyframe(upsertKeyframe(layer, 'x', 0, 20, 'linear'), 'x', 1, 80, 'linear')));
const finished = project();
const savedIds = findProp(finished.compositions[0].layers.find(layer => layer.id === layerId), 'x').keyframes.map(key => key.id);
assert.equal(history().past.length, 2);
store.undo(initial.id);
assert.equal(project().design.layers.find(layer => layer.id === sourceId).x, source.x + 40);
assert.equal(project().compositions[0].id, compositionId);
assert.equal(project().compositions[0].layers.find(layer => layer.id === layerId).properties.length, 0);
store.undo(initial.id);
assert.equal(project().design.layers.find(layer => layer.id === sourceId).x, source.x);
assert.ok(isSameProject(project(), initial));
store.redo(initial.id);
assert.equal(project().design.layers.find(layer => layer.id === sourceId).x, source.x + 40);
store.redo(initial.id);
assert.ok(isSameProject(project(), finished));
assert.deepEqual(findProp(project().compositions[0].layers.find(layer => layer.id === layerId), 'x').keyframes.map(key => key.id), savedIds);

const beforeGesture = project(), stepsBeforeGesture = history().past.length;
store.begin(initial.id);
for (let index = 1; index <= 24; index++) store.change(initial.id, moveSource(source.x + 40 + index), 'preview');
assert.equal(history().past.length, stepsBeforeGesture, 'live gesture previews do not push undo entries');
store.end(initial.id);
assert.equal(history().past.length, stepsBeforeGesture + 1, 'one completed gesture is one undo step');
const afterGesture = project();
store.undo(initial.id);
assert.ok(isSameProject(project(), beforeGesture));
const futureBeforeCancel = history().future;
store.begin(initial.id);
store.change(initial.id, moveSource(source.x + 999), 'preview');
store.end(initial.id, true);
assert.ok(isSameProject(project(), beforeGesture));
assert.deepEqual(history().future, futureBeforeCancel, 'Escape restores both the document and existing redo history');
store.redo(initial.id);
assert.ok(isSameProject(project(), afterGesture));

const beforeNoop = store.getSnapshot();
store.change(initial.id, current => ({ ...current, updatedAt: current.updatedAt + 1000 }));
assert.equal(store.getSnapshot(), beforeNoop, 'timestamp-only writes do not notify or pollute history');
store.begin(initial.id); store.end(initial.id);
assert.equal(history().past.length, stepsBeforeGesture + 1);
const beforeReturnGesture = project(), beforeReturnHistory = history();
store.change(initial.id, moveSource(source.x + 200), 'preview');
store.change(initial.id, beforeReturnGesture, 'commit');
assert.ok(isSameProject(project(), beforeReturnGesture));
assert.deepEqual(history().past, beforeReturnHistory.past, 'a gesture returning to its starting point is a no-op');

for (let index = 0; index < MOTION_HISTORY_LIMIT + 15; index++) store.change(initial.id, moveSource(1000 + index));
assert.equal(history().past.length, MOTION_HISTORY_LIMIT, 'shared history remains bounded');
const beforeImport = project();
const imported = { ...beforeImport, name: 'Imported document', design: { ...beforeImport.design, name: 'Imported artwork' } };
store.setProjects([imported]);
assert.equal(store.getSnapshot().histories[initial.id], undefined, 'import replacement clears snapshots of the previous document');
store.undo(initial.id);
assert.equal(project(), imported, 'undo cannot resurrect replaced imported content');
unsubscribe();
const notificationsBeforeUnsubscribe = notifications;
store.change(initial.id, moveSource(2000));
assert.equal(notifications, notificationsBeforeUnsubscribe);
console.log('shared editor history: Design/Motion order, IDs, system transitions, one-step previews, cancellation, no-ops, bounds and import replacement');

const comp = createComposition(initial.design, frameId);
const baseLayer = comp.layers.find(layer => layer.sourceLayerId === sourceId);
const options = { autoKey: false, frameRate: 30, interpolation: 'linear' };
const stat = editMotionProperty(baseLayer, 'x', 2, 93, options);
assert.equal(stat.properties.length, 0, 'ordinary static edits do not silently create animation');
assert.equal(stat.baseValues.x, 93);
assert.equal(propertyState(stat, 'x', 2, 30), 'static');
assert.equal(evaluateMotionLayer(stat, source, 0).x, 93);
assert.equal(evaluateMotionLayer(stat, source, 8).x, 93);
assert.equal(source.x, initial.design.layers.find(layer => layer.id === sourceId).x, 'Motion base overrides do not change Design sources');

const manual = upsertKeyframe(stat, 'x', 0, motionBaseValue(stat, source, 'x'), 'linear', 30);
assert.equal(propertyState(manual, 'x', 0, 30), 'keyed');
assert.equal(propertyState(manual, 'x', 0.5, 30), 'animated');
const animated = editMotionProperty(manual, 'x', 1, 173, options);
assert.equal(findProp(animated, 'x').keyframes.length, 2, 'an enabled property records subsequent timed edits');
assert.equal(evaluateMotionLayer(animated, source, 0.5).x, 133);
const oldKeyframeId = findProp(animated, 'x').keyframes[1].id;
const updated = editMotionProperty(animated, 'x', 1, 178, options);
assert.equal(findProp(updated, 'x').keyframes[1].id, oldKeyframeId, 'editing an existing frame preserves selection identity');
assert.equal(findProp(updated, 'x').keyframes.length, 2);
const auto = editMotionProperty(stat, 'opacity', 2, 0.4, { ...options, autoKey: true });
assert.equal(findProp(auto, 'opacity').keyframes.length, 1);
assert.equal(findProp(auto, 'opacity').keyframes[0].time, 2);
assert.equal(findProp(auto, 'x'), undefined);
const handles = { x1: 0.2, y1: -0.5, x2: 0.8, y2: 1.25 };
const curved = upsertKeyframe(stat, 'x', 0, 20, 'bezier', 30, handles);
const curvedEdit = editMotionProperty(curved, 'x', 0, 50, options);
assert.equal(findProp(curvedEdit, 'x').keyframes[0].interpolation, 'bezier');
assert.deepEqual(findProp(curvedEdit, 'x').keyframes[0].bezier, handles);

const freezeValue = evaluateMotionLayer(updated, source, 0.5).x;
const frozen = makePropertyStatic(updated, source, 'x', 0.5);
assert.equal(findProp(frozen, 'x'), undefined);
assert.equal(frozen.baseValues.x, freezeValue);
assert.equal(evaluateMotionLayer(frozen, source, 0).x, freezeValue);
assert.equal(evaluateMotionLayer(frozen, source, 9).x, freezeValue);
const restored = restorePropertySource(frozen, 'x');
assert.equal(restored.baseValues.x, undefined);
assert.equal(evaluateMotionLayer(restored, source, 5).x, source.x);
for (const disabled of [{ ...updated, locked: true }, { ...updated, orphaned: true }]) {
  assert.equal(editMotionProperty(disabled, 'x', 2, 50, options), disabled);
  assert.equal(makePropertyStatic(disabled, source, 'x', 1), disabled);
}
assert.equal(editMotionProperty(stat, 'x', 0, NaN, options), stat);
assert.equal(editMotionProperty(stat, 'x', 0, Infinity, options), stat);

const animationProject = { ...initial, compositions: [{ ...comp, layers: comp.layers.map(layer => layer.id === baseLayer.id ? updated : layer) }] };
const animationStore = createProjectEditorStore([animationProject]);
animationStore.change(initial.id, current => ({ ...current, compositions: current.compositions.map(value => ({ ...value, layers: value.layers.map(layer => layer.id === baseLayer.id ? frozen : layer) })) }));
assert.equal(animationStore.getSnapshot().projects[0].compositions[0].layers.find(layer => layer.id === baseLayer.id).baseValues.x, freezeValue);
animationStore.undo(initial.id);
assert.deepEqual(animationStore.getSnapshot().projects[0].compositions[0].layers.find(layer => layer.id === baseLayer.id), updated, 'making static restores its complete track on undo');

const persisted = sanitizeProjects(JSON.parse(JSON.stringify([animationProject])));
assert.equal(persisted.length, 1);
assert.equal(persisted[0].compositions[0].layers.find(layer => layer.id === baseLayer.id).baseValues.x, 93);
for (const invalid of [{ x: NaN }, { x: Infinity }, { x: '93' }, { unsupported: 12 }]) {
  const bad = { ...animationProject, compositions: [{ ...animationProject.compositions[0], layers: animationProject.compositions[0].layers.map(layer => layer.id === baseLayer.id ? { ...layer, baseValues: invalid } : layer) }] };
  assert.equal(isUsableProject(bad), false);
  assert.equal(sanitizeProjects([bad]).length, 0, 'invalid Motion values must not reach the evaluator');
}
console.log('explicit animation properties: static overrides, manual/auto keys, stable IDs, easing retention, freeze/restore, undo and finite persistence');
