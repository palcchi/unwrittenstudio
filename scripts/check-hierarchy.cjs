// Hierarchy commands preserve world geometry, identities and existing animation.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const from = relative => require(path.resolve(__dirname, '../src', relative));
const { createLayer, selectedTree } = from('domain/design/document.ts');
const { worldMatrix } = from('domain/design/geometry.ts');
const { compose, aroundPivot, identity } = from('domain/animation/affine.ts');
const { groupSelection, frameSelection, ungroupSelection, addAutoLayoutToSelection, moveSelection, dropSelection, canWrapSelection, canUngroupSelection } = from('domain/design/hierarchy.ts');
const { applyAutoLayout } = from('domain/design/layout.ts');
const { layoutText, textScaleForLayer } = from('domain/design/text.ts');
const { makeComponent, insertComponentInstance } = from('domain/design/components.ts');
const { createProjectEditorStore } = from('domain/commands/projectHistory.ts');
const { ensureComposition, createProject, syncProject } = from('domain/project/project.ts');
const { upsertKeyframe, compositionSources } = from('domain/motion/composition.ts');
const { motionHierarchyError } = from('domain/motion/hierarchy.ts');
const { evaluateCompositionAtTime } = from('domain/animation/evaluate.ts');
const { isUsableProject } = from('storage/persistence.ts');
const make = (id, type, parentId, patch = {}) => ({ ...createLayer(type, 1, parentId), id, name: id, pageId: 'page', ...patch });
const document = layers => ({ id: 'hierarchy', name: 'Hierarchy', pages: [{ id: 'page', name: 'Page', background: '#FFFFFF' }, { id: 'other', name: 'Other', background: '#FFFFFF' }], layers, background: '#FFFFFF', schemaVersion: 2 });
const get = (doc, id) => doc.layers.find(layer => layer.id === id);
const near = (a, b, label) => { assert.equal(a.length, b.length); a.forEach((value, i) => assert.ok(Math.abs(value - b[i]) < 1e-6, `${label}: ${i}: ${value} vs ${b[i]}`)); };
const frame = make('frame', 'frame', null, { x: -300, y: 80, width: 900, height: 700, rotation: 17, scaleX: 1.5, scaleY: 0.8 });
const a = make('a', 'rectangle', frame.id, { x: 35, y: 48, width: 90, height: 60, rotation: 25, scaleX: -1 });
const middle = make('middle', 'ellipse', frame.id, { x: 120, y: 40, width: 90, height: 90 });
const b = make('b', 'group', frame.id, { x: 230, y: 120, width: 70, height: 80 });
const child = make('child', 'text', b.id, { x: 5, y: 20, width: 50, height: 20 });
const front = make('front', 'rectangle', frame.id, { x: 500, y: 500 });
const original = document([frame, a, middle, b, child, front]);
const snapshot = JSON.stringify(original);
assert.ok(canWrapSelection(original, ['a', 'b', 'child']));
const grouped = groupSelection(original, ['b', 'child', 'a']);
assert.equal(grouped.error, undefined);
const group = get(grouped.document, grouped.selectedIds[0]);
assert.equal(group.type, 'group');
assert.equal(group.fill, 'transparent');
assert.equal(group.parentId, frame.id);
assert.equal(get(grouped.document, 'child').parentId, 'b', 'a selected ancestor absorbs its selected child once');
for (const id of ['a', 'b', 'child', 'middle', 'front']) near(worldMatrix(original, get(original, id)), worldMatrix(grouped.document, get(grouped.document, id)), `group preserves ${id}`);
assert.deepEqual(grouped.document.layers.filter(layer => layer.parentId === frame.id).map(layer => layer.id), ['middle', group.id, 'front'], 'wrapper occupies the frontmost selected sibling slot');
assert.equal(JSON.stringify(original), snapshot, 'commands never mutate their input');
assert.ok(canUngroupSelection(grouped.document, [group.id]));
const ungrouped = ungroupSelection(grouped.document, [group.id]);
assert.deepEqual(ungrouped.selectedIds, ['a', 'b']);
for (const id of ['a', 'b', 'child']) near(worldMatrix(original, get(original, id)), worldMatrix(ungrouped.document, get(ungrouped.document, id)), `ungroup preserves ${id}`);
assert.deepEqual(selectedTree(ungrouped.document, ['b']).map(layer => layer.id), ['b', 'child']);
const framed = frameSelection(original, ['a', 'b']);
assert.equal(get(framed.document, framed.selectedIds[0]).type, 'frame');
assert.equal(get(framed.document, framed.selectedIds[0]).clip, false, 'wrapping never clips rotated children');
assert.ok(!canUngroupSelection(framed.document, framed.selectedIds));

const transformed = document([
  make('outer', 'frame', null, { x: 40, y: 80, rotation: -12, width: 900, height: 700 }),
  make('group', 'group', 'outer', { x: 80, y: 60, width: 300, height: 200, rotation: 35, scaleX: -2, scaleY: 2, opacity: 0.4 }),
  make('inner', 'rectangle', 'group', { x: 25, y: 15, width: 100, height: 30, rotation: 10, opacity: 0.5, locked: true }),
]);
const expanded = ungroupSelection(transformed, ['group']);
assert.equal(expanded.error, undefined);
near(worldMatrix(transformed, get(transformed, 'inner')), worldMatrix(expanded.document, get(expanded.document, 'inner')), 'rotated flipped uniform-scale ungroup');
assert.equal(get(expanded.document, 'inner').opacity, 0.2);
assert.equal(get(expanded.document, 'inner').locked, true);
const sheared = { ...transformed, layers: transformed.layers.map(layer => layer.id === 'group' ? { ...layer, scaleX: 2, scaleY: 1 } : layer) };
assert.equal(ungroupSelection(sheared, ['group']).document, sheared, 'unrepresentable shear is rejected atomically');

const moving = document([
  make('page-frame', 'frame', null, { x: 80, y: 50, width: 800, height: 600 }),
  make('left', 'group', 'page-frame', { x: 20, y: 25, rotation: 25, scaleX: 1.4, scaleY: 1.4 }),
  make('card', 'rectangle', 'left', { x: 35, y: 50, rotation: -10 }),
  make('right', 'group', 'page-frame', { x: 400, y: 150, rotation: -20, scaleX: 0.8, scaleY: 0.8 }),
  make('first', 'rectangle', 'right'), make('last', 'rectangle', 'right'),
  make('other-frame', 'frame', null, { pageId: 'other' }),
]);
const moved = moveSelection(moving, ['card'], 'right', 1);
assert.equal(moved.error, undefined);
near(worldMatrix(moving, get(moving, 'card')), worldMatrix(moved.document, get(moved.document, 'card')), 'reparent preserves world transform');
assert.deepEqual(moved.document.layers.filter(layer => layer.parentId === 'right').map(layer => layer.id), ['first', 'card', 'last']);
const reordered = dropSelection(moved.document, ['card'], 'last', 'before');
assert.deepEqual(reordered.document.layers.filter(layer => layer.parentId === 'right').map(layer => layer.id), ['first', 'last', 'card'], 'before follows top-to-bottom sidebar order');
const after = dropSelection(reordered.document, ['card'], 'first', 'after');
assert.deepEqual(after.document.layers.filter(layer => layer.parentId === 'right').map(layer => layer.id), ['card', 'first', 'last']);
assert.equal(dropSelection(moving, ['left'], 'card', 'inside').document, moving, 'a subtree cannot contain itself');
assert.equal(moveSelection(moving, ['card'], 'other-frame').document, moving, 'cross-page moves need a deliberate page command');
assert.equal(groupSelection(moving, ['card', 'right']).document, moving, 'wrapping mixed parents is explicit, never silently flattened');
const locked = { ...moving, layers: moving.layers.map(layer => layer.id === 'left' ? { ...layer, locked: true } : layer) };
assert.equal(moveSelection(locked, ['card'], 'right').document, locked, 'ancestor locks are respected');
assert.equal(groupSelection(locked, ['card']).document, locked);
const cycle = document([make('cycle-a', 'group', 'cycle-b'), make('cycle-b', 'group', 'cycle-a')]);
assert.equal(groupSelection(cycle, ['cycle-a']).document, cycle);
assert.equal(moveSelection(cycle, ['cycle-a'], null).document, cycle);

const button = document([make('label', 'text', null, { x: 100, y: 80, width: 90, height: 24 })]);
const wrapped = addAutoLayoutToSelection(button, ['label']);
const laidOut = applyAutoLayout(wrapped.document);
const wrapper = get(laidOut, wrapped.selectedIds[0]);
assert.equal(wrapper.autoLayout.width, 'hug');
assert.equal(wrapper.autoLayout.height, 'hug');
assert.deepEqual([wrapper.width, wrapper.height, get(laidOut, 'label').x, get(laidOut, 'label').y], [122, 56, 16, 16], 'Shift+A wraps a label with content-driven padding');
const existing = addAutoLayoutToSelection(original, ['b']);
assert.deepEqual(existing.selectedIds, ['b']);
assert.equal(existing.document.layers.length, original.layers.length, 'single container gets layout in place');
assert.equal(addAutoLayoutToSelection(existing.document, ['b']).document, existing.document);
const legacy = document([
  make('legacy-frame', 'frame', null, { width: 1920, height: 1080 }),
  make('legacy-copy', 'text', 'legacy-frame', { width: 1000, height: 500, renderAtFitScale: true, fontSize: 32, lineHeight: 1.4, letterSpacing: 0.5,
    textRuns: [{ text: 'A heading', fontSize: 40, fill: '#333333' }, { text: 'A caption', fontSize: 16, fill: '#555555' }] }),
  make('legacy-button', 'rectangle', 'legacy-frame', { label: 'Button', labelFontSize: 14, renderAtFitScale: true }),
]);
const legacyWrapped = frameSelection(legacy, ['legacy-copy', 'legacy-button']);
const beforeLayout = layoutText(get(legacy, 'legacy-copy'), { scale: textScaleForLayer(legacy, get(legacy, 'legacy-copy')) });
const baked = get(legacyWrapped.document, 'legacy-copy');
const afterLayout = layoutText(baked, { scale: textScaleForLayer(legacyWrapped.document, baked) });
assert.equal(baked.renderAtFitScale, false);
assert.equal(baked.lineHeight, 1.4, 'line height stays a dimensionless multiplier');
assert.equal(baked.textRunGap, 16 * 1920 / 672);
near([beforeLayout.width, beforeLayout.height, beforeLayout.letterSpacing], [afterLayout.width, afterLayout.height, afterLayout.letterSpacing], 'legacy text metrics remain unchanged in a nested frame');
for (let i = 0; i < beforeLayout.lines.length; i++) near([beforeLayout.lines[i].fontSize, beforeLayout.lines[i].top, beforeLayout.lines[i].baseline], [afterLayout.lines[i].fontSize, afterLayout.lines[i].top, afterLayout.lines[i].baseline], 'legacy text line positions');
assert.equal(get(legacyWrapped.document, 'legacy-button').labelFontSize, 14 * 1920 / 672);
const legacyAuto = addAutoLayoutToSelection(legacy, ['legacy-copy']);
assert.equal(get(legacyAuto.document, 'legacy-copy').renderAtFitScale, false, 'Hug wrapping cannot create a font-size feedback loop');
console.log('hierarchy: wrapping, transformed geometry, sibling order, atomic shear/cycle/lock/page guards, inherited appearance and auto-layout wrapping');

const design = document([
  make('scene', 'frame', null, { x: 20, y: 20, width: 800, height: 600 }),
  make('animated', 'rectangle', 'scene', { x: 160, y: 120, width: 100, height: 80 }),
  make('caption', 'text', 'scene', { x: 320, y: 120, width: 200, height: 50 }),
  make('target', 'group', 'scene', { x: 600, y: 200, width: 100, height: 100 }),
]);
let project = ensureComposition({ ...createProject('Hierarchy history'), design }, 'scene');
const originalMotion = project.compositions[0].layers.find(layer => layer.sourceLayerId === 'animated');
let animated = upsertKeyframe(originalMotion, 'x', 0, 160, 'bezier', 30, { x1: 0.2, y1: 0.1, x2: 0.6, y2: 1 });
animated = upsertKeyframe(animated, 'x', 1, 260, 'linear', 30);
animated.baseValues = { y: 145 };
project = { ...project, compositions: project.compositions.map(comp => ({ ...comp, layers: comp.layers.map(layer => layer.id === animated.id ? animated : layer) })) };
function motionWorld(project, id, time) {
  const comp = project.compositions[0], doc = project.design;
  const values = new Map(evaluateCompositionAtTime(comp, new Map(doc.layers.map(layer => [layer.id, layer])), time).map(value => [value.source.id, value]));
  function visit(layer) {
    if (layer.id === comp.sourceFrameId) return identity;
    const value = values.get(layer.id);
    const matrix = value?.matrix ?? aroundPivot(layer.x, layer.y, layer.rotation, layer.scaleX, layer.scaleY, layer.width / 2, layer.height / 2);
    const parent = get(doc, layer.parentId);
    return parent ? compose(visit(parent), matrix) : matrix;
  }
  return visit(get(doc, id));
}
const store = createProjectEditorStore([project]);
const current = () => store.getSnapshot().projects[0];
const groupedMotion = groupSelection(design, ['animated', 'caption']);
assert.equal(motionHierarchyError(project, groupedMotion.document), undefined);
store.change(project.id, value => ({ ...value, design: groupedMotion.document }));
const now = current();
const retained = now.compositions[0].layers.find(layer => layer.sourceLayerId === 'animated');
assert.equal(retained.id, animated.id);
assert.equal(retained.orphaned, false);
assert.deepEqual(retained.properties[0].keyframes.map(key => [key.id, key.time, key.interpolation, key.bezier]), animated.properties[0].keyframes.map(key => [key.id, key.time, key.interpolation, key.bezier]));
assert.deepEqual(retained.properties[0].keyframes.map(key => key.value), [0, 100]);
assert.equal(retained.baseValues.y, 25);
for (const time of [0, 0.2, 0.7, 1]) near(motionWorld(project, 'animated', time), motionWorld(now, 'animated', time), `animation path after grouping at ${time}`);
assert.equal(syncProject(now), now, 'nested sync remains idempotent');
assert.ok(isUsableProject(JSON.parse(JSON.stringify(now))), 'hierarchy and nested Motion links round-trip in schema v2');
store.undo(project.id);
assert.deepEqual(current().design, project.design);
assert.deepEqual(current().compositions, project.compositions, 'one undo restores geometry and animation together');
store.redo(project.id);
assert.deepEqual(current().design, now.design);
const frameWrapped = frameSelection(current().design, [groupedMotion.selectedIds[0]]);
store.change(project.id, value => ({ ...value, design: frameWrapped.document }));
assert.ok(compositionSources(current().design, 'scene').some(layer => layer.id === 'animated'));
assert.equal(current().compositions[0].layers.find(layer => layer.id === animated.id).orphaned, false, 'nested frame wrapping keeps original outer-composition tracks');
for (const time of [0, 0.4, 1]) near(motionWorld(project, 'animated', time), motionWorld(current(), 'animated', time), `nested frame motion path ${time}`);
const asGroup = current();
const targetRotated = { ...asGroup.design, layers: asGroup.design.layers.map(layer => layer.id === 'target' ? { ...layer, rotation: 30 } : layer) };
store.change(project.id, value => ({ ...value, design: targetRotated }));
const beforeBlocked = current(), invalid = moveSelection(beforeBlocked.design, ['animated'], 'target');
assert.equal(invalid.error, undefined, 'static world geometry can represent the proposed move');
assert.ok(motionHierarchyError(beforeBlocked, invalid.document), 'animated coordinate basis changes are explained before commit');
store.change(project.id, value => ({ ...value, design: invalid.document }));
assert.equal(current(), beforeBlocked, 'the shared store also rejects unsupported animation rewrites');
const movedRoot = moveSelection(beforeBlocked.design, ['animated'], null);
assert.ok(motionHierarchyError(beforeBlocked, movedRoot.document), 'an animated layer cannot silently leave its composition');
const removed = { ...beforeBlocked.design, layers: beforeBlocked.design.layers.filter(layer => layer.id !== 'animated') };
store.change(project.id, value => ({ ...value, design: removed }));
assert.equal(current().compositions[0].layers.find(layer => layer.id === animated.id).orphaned, true, 'ordinary source deletion preserves its existing orphan track');
assert.deepEqual(current().compositions[0].layers.find(layer => layer.id === animated.id).properties, beforeBlocked.compositions[0].layers.find(layer => layer.id === animated.id).properties);
const groupWithMotion = now.compositions[0].layers.find(layer => layer.sourceLayerId === groupedMotion.selectedIds[0]);
const parentAnimated = { ...now, compositions: now.compositions.map(comp => ({ ...comp, layers: comp.layers.map(layer => layer.id === groupWithMotion.id ? upsertKeyframe(layer, 'rotation', 0, 10) : layer) })) };
assert.ok(motionHierarchyError(parentAnimated, ungroupSelection(parentAnimated.design, [groupedMotion.selectedIds[0]]).document), 'ungrouping cannot silently remove a container animation');
const droppedTree = new Set(selectedTree(parentAnimated.design, [groupedMotion.selectedIds[0]]).map(layer => layer.id));
assert.equal(motionHierarchyError(parentAnimated, { ...parentAnimated.design, layers: parentAnimated.design.layers.filter(layer => !droppedTree.has(layer.id)) }), undefined, 'intentionally deleting the entire animated subtree is still allowed');
console.log('hierarchy motion: nested source links, preserved world path/key IDs/timing/easing, static override offsets, shared undo/redo, atomic unsupported-animation guards and orphan recovery');

let components = makeComponent(grouped.document, group.id);
const inserted = insertComponentInstance(components, group.id, { parentId: frame.id, x: 600, y: 100 });
components = inserted.doc;
const instance = get(components, inserted.instanceId);
const oldChildIds = Object.values(instance.component.layerIds);
const componentProject = { ...createProject('Component hierarchy'), design: components };
const componentStore = createProjectEditorStore([componentProject]);
const sourceGroup = groupSelection(components, ['a', 'b']);
componentStore.change(componentProject.id, value => ({ ...value, design: sourceGroup.document }));
const componentResult = componentStore.getSnapshot().projects[0].design;
const updatedInstance = get(componentResult, inserted.instanceId);
assert.equal(updatedInstance.component.kind, 'instance');
assert.ok(oldChildIds.every(id => componentResult.layers.some(layer => layer.id === id)), 'source hierarchy changes preserve existing instance child identities');
const instanceChild = updatedInstance.component.layerIds.a;
const userGroup = groupSelection(componentResult, [instanceChild]);
componentStore.change(componentProject.id, value => ({ ...value, design: userGroup.document }));
const detached = componentStore.getSnapshot().projects[0].design;
assert.equal(get(detached, inserted.instanceId).component, undefined, 'structural instance edits detach through the existing boundary rule');
assert.ok(get(detached, instanceChild), 'detachment never removes edited artwork');
console.log('hierarchy components: source structure propagates with stable child IDs; direct instance structure edits safely detach');
