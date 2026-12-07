// Pinning is derived geometry. Stored references keep repeated resize previews,
// component propagation and content-driven measurement deterministic.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const from = relative => require(path.resolve(__dirname, '../src', relative));
const { createLayer } = from('domain/design/document.ts');
const { captureConstraintEdits, constrainLayerToParent, constraintsApply } = from('domain/design/constraints.ts');
const { applyAutoLayout, defaultAutoLayout } = from('domain/design/layout.ts');
const { makeComponent, insertComponentInstance, resetComponentOverrides } = from('domain/design/components.ts');
const { createProject, ensureComposition } = from('domain/project/project.ts');
const { createProjectEditorStore } = from('domain/commands/projectHistory.ts');
const { designFrameToSvg, compositionFrameToSvg, projectToJson } = from('domain/export/svg.ts');
const { sanitizeProjects } = from('storage/persistence.ts');
const { setTextMeasurer } = from('domain/design/text.ts');
const { groupSelection, ungroupSelection, addAutoLayoutToSelection } = from('domain/design/hierarchy.ts');
const { worldBounds } = from('domain/design/geometry.ts');

const layer = (id, type, parentId, patch = {}) => ({ ...createLayer(type, 1, parentId), id, pageId: 'page', ...patch });
const document = layers => ({ id: 'constraints-doc', name: 'Constraints', background: '#FFFFFF', schemaVersion: 2,
  pages: [{ id: 'page', name: 'Page', background: '#FFFFFF' }], layers });
const at = (doc, id) => doc.layers.find(item => item.id === id);
const patch = (doc, id, values) => ({ ...doc, layers: doc.layers.map(item => item.id === id ? { ...item, ...values } : item) });
const box = item => [item.x, item.y, item.width, item.height];
const constraints = (horizontal = 'start', vertical = 'start') => ({ horizontal, vertical });
const initialize = doc => captureConstraintEdits(doc, doc);
const frame = layer('frame', 'frame', null, { width: 500, height: 400 });
const pinned = layer('pinned', 'rectangle', 'frame', { x: 350, y: 300, width: 100, height: 60, constraints: constraints('end', 'end') });
const initial = initialize(document([frame, pinned]));
assert.deepEqual(at(initial, 'pinned').constraintReference, { parentWidth: 500, parentHeight: 400, x: 350, y: 300, width: 100, height: 60 });
assert.equal(captureConstraintEdits(initial, initial), initial, 'prepared references keep document identity');
const large = { ...frame, width: 800, height: 600 };
const moved = constrainLayerToParent(at(initial, 'pinned'), large);
assert.deepEqual(box(moved), [650, 500, 100, 60]);
assert.equal(constrainLayerToParent(moved, large), moved, 'repeated constraint resolution is idempotent');
assert.deepEqual(box(constrainLayerToParent(moved, frame)), box(pinned), 'expanding and shrinking has no anchor drift');

const centered = { ...at(initial, 'pinned'), constraints: constraints('center', 'center') };
assert.deepEqual(box(constrainLayerToParent(centered, large)), [500, 400, 100, 60]);
const measured = constrainLayerToParent({ ...moved, width: 160, height: 100 }, large);
assert.deepEqual(box(measured), [590, 460, 160, 100], 'end anchors follow final measured text/Hug dimensions');
const centeredMeasured = constrainLayerToParent({ ...centered, width: 160, height: 100 }, large);
assert.deepEqual(box(centeredMeasured), [470, 380, 160, 100]);

const stretchDoc = initialize(document([frame, { ...pinned, x: 30, y: 40, width: 420, height: 300,
  constraints: constraints('stretch', 'stretch'), sizeLimits: { minWidth: 120, maxWidth: 600, minHeight: 100, maxHeight: 450 } }]));
assert.deepEqual(box(constrainLayerToParent(at(stretchDoc, 'pinned'), large)), [30, 40, 600, 450], 'bounded stretch gives the leading edge precedence');
assert.deepEqual(box(constrainLayerToParent(at(stretchDoc, 'pinned'), { ...frame, width: 100, height: 50 })), [30, 40, 120, 100]);

const afterParentResize = patch(initial, 'frame', { width: 800, height: 600 });
assert.equal(captureConstraintEdits(initial, afterParentResize), afterParentResize, 'parent-only edits never recapture anchors');
const settled = patch(afterParentResize, 'pinned', moved);
const manual = captureConstraintEdits(settled, patch(settled, 'pinned', { x: 670 }));
assert.equal(at(manual, 'pinned').constraintReference.x, 670);
assert.equal(at(manual, 'pinned').constraintReference.parentWidth, 800);
assert.deepEqual(box(constrainLayerToParent(at(manual, 'pinned'), frame)), [370, 300, 100, 60], 'explicit move creates a new trailing margin');
const toggled = captureConstraintEdits(settled, patch(settled, 'pinned', { constraints: constraints('center', 'start') }));
assert.deepEqual(box(constrainLayerToParent(at(toggled, 'pinned'), large)), box(moved), 'changing pin modes has no immediate visual jump');

const imported = document([frame, pinned]);
const importedResize = captureConstraintEdits(imported, patch(imported, 'frame', { width: 800 }));
assert.equal(at(importedResize, 'pinned').constraintReference.parentWidth, 500, 'legacy/imported optional metadata uses the pre-resize box');
const other = layer('other', 'frame', null, { width: 300, height: 200 });
const reparented = captureConstraintEdits(initial, { ...patch(initial, 'pinned', { parentId: 'other', x: 40, y: 50 }), layers: [...patch(initial, 'pinned', { parentId: 'other', x: 40, y: 50 }).layers, other] });
assert.deepEqual(box(constrainLayerToParent(at(reparented, 'pinned'), other)), [40, 50, 100, 60], 'reparent captures geometry in the new local space');
const removed = captureConstraintEdits(initial, patch(initial, 'pinned', { constraints: undefined }));
assert.equal(at(removed, 'pinned').constraintReference, undefined);

const autoParent = { ...frame, autoLayout: defaultAutoLayout() };
assert.equal(constraintsApply(pinned, autoParent), false, 'normal Auto Layout flow takes precedence');
assert.equal(constrainLayerToParent(pinned, autoParent), pinned);
assert.equal(constraintsApply({ ...pinned, layoutPosition: 'absolute' }, autoParent), true);
const flowDoc = document([autoParent, { ...pinned, layoutPosition: 'flow' }]);
const absoluteDoc = captureConstraintEdits(flowDoc, patch(flowDoc, 'pinned', { layoutPosition: 'absolute' }));
assert.deepEqual(box(constrainLayerToParent(at(absoluteDoc, 'pinned'), autoParent)), box(pinned));
assert.deepEqual(box(constrainLayerToParent({ ...at(initial, 'pinned'), visible: false, locked: true, rotation: 30, scaleX: -1 }, large)), [650, 500, 100, 60], 'pinning follows parent resize for hidden/locked artwork without altering its transforms');
console.log('constraints: stable edge/center references, stretch limits, explicit edit capture, no resize drift, optional metadata, reparent and absolute eligibility');

// Integration: nested constrained containers reflow text before resolving end
// anchors, including absolute children of a content-sized Auto Layout frame.
setTextMeasurer((text, style) => ({ width: Array.from(text).length * style.fontSize * 0.5, ascent: style.fontSize * 0.8, descent: style.fontSize * 0.2 }));
const nested = initialize(document([
  frame,
  layer('inner', 'frame', 'frame', { x: 20, y: 20, width: 460, height: 360, constraints: constraints('stretch', 'stretch') }),
  layer('nested-pin', 'rectangle', 'inner', { x: 390, y: 300, width: 50, height: 40, constraints: constraints('end', 'end'), locked: true }),
  layer('hidden-pin', 'rectangle', 'inner', { x: 400, y: 10, width: 40, height: 30, constraints: constraints('end'), visible: false }),
  layer('description', 'text', 'inner', { x: 20, y: 40, width: 420, height: 40, text: 'A responsive card has a title and description that wrap together.', fontSize: 20, textSizing: 'auto-height', constraints: constraints('stretch') }),
]));
const nestedSmall = applyAutoLayout(captureConstraintEdits(nested, patch(nested, 'frame', { width: 280, height: 240 })));
assert.deepEqual(box(at(nestedSmall, 'inner')), [20, 20, 240, 200]);
assert.deepEqual(box(at(nestedSmall, 'nested-pin')), [170, 140, 50, 40]);
assert.equal(at(nestedSmall, 'hidden-pin').x, 180);
assert.equal(at(nestedSmall, 'description').width, 200);
assert.ok(at(nestedSmall, 'description').height > 40, 'stretch allocation is used before wrapping text');
assert.equal(applyAutoLayout(nestedSmall), nestedSmall);

const hug = applyAutoLayout(initialize(document([
  layer('hug', 'frame', null, { width: 300, height: 100, autoLayout: { ...defaultAutoLayout(), width: 'fixed', height: 'hug' } }),
  layer('body', 'rectangle', 'hug', { width: 100, height: 200 }),
  layer('badge', 'rectangle', 'hug', { x: 230, y: 60, width: 50, height: 20, layoutPosition: 'absolute', constraints: constraints('end', 'end') }),
])));
assert.equal(at(hug, 'hug').height, 232, 'absolute badge does not inflate Hug');
assert.deepEqual(box(at(hug, 'badge')), [230, 192, 50, 20], 'absolute badge pins to the final Hug dimensions');
assert.equal(applyAutoLayout(hug), hug);

// A free-positioned component also adapts after source propagation. Child
// geometry stays derived; only explicit changes become component overrides.
let components = applyAutoLayout(initialize(document([
  layer('board', 'frame', null, { width: 1400, height: 800 }),
  layer('card', 'frame', 'board', { x: 30, y: 20, width: 500, height: 300 }),
  layer('photo', 'rectangle', 'card', { x: 20, y: 20, width: 460, height: 180, constraints: constraints('stretch') }),
  layer('card-badge', 'rectangle', 'card', { x: 430, y: 20, width: 50, height: 24, constraints: constraints('end') }),
])));
components = makeComponent(components, 'card');
const inserted = insertComponentInstance(components, 'card', { parentId: 'board', x: 600, y: 20 });
const project = ensureComposition({ ...createProject('Responsive constraints'), design: initialize(inserted.doc) }, 'board');
const store = createProjectEditorStore([project]);
const current = () => store.getSnapshot().projects[0];
const edit = (id, values, phase = 'commit') => store.change(project.id, value => ({ ...value, design: patch(value.design, id, values) }), phase);
const instanceId = inserted.instanceId;
const instancePhoto = at(project.design, instanceId).component.layerIds.photo;
const instanceBadge = at(project.design, instanceId).component.layerIds['card-badge'];
const sourceLinks = project.compositions[0].layers.map(item => [item.id, item.sourceLayerId]);
store.begin(project.id);
edit(instanceId, { width: 400 }, 'preview');
edit(instanceId, { width: 320 }, 'preview');
store.end(project.id);
assert.equal(at(current().design, instancePhoto).width, 280);
assert.equal(at(current().design, instanceBadge).x, 250);
assert.deepEqual(at(current().design, instanceId).component.overrides[instanceBadge], undefined, 'derived pin geometry is not a local override');
assert.equal(store.getSnapshot().histories[project.id].past.length, 1);
const resized = current();
store.undo(project.id); assert.deepEqual(current().design, project.design);
store.redo(project.id); assert.deepEqual(current().design, resized.design);
edit('card-badge', { x: 420 });
assert.equal(at(current().design, instanceBadge).x, 240, 'changing source anchor propagates into resized instance');
edit(instanceBadge, { x: 230 });
assert.ok(at(current().design, instanceId).component.overrides[instanceBadge].includes('constraintReference'));
edit(instanceId, { width: 400 });
assert.equal(at(current().design, instanceBadge).x, 310, 'explicit local margin follows subsequent instance resize');
edit('card-badge', { fill: '#123456' });
assert.equal(at(current().design, instanceBadge).x, 310);
assert.equal(at(current().design, instanceBadge).fill, '#123456');
edit('card', { width: 600 });
assert.equal(at(current().design, 'card-badge').x, 520);
assert.equal(at(current().design, instanceId).width, 400);
assert.equal(at(current().design, instanceBadge).x, 310);
store.change(project.id, value => ({ ...value, design: resetComponentOverrides(value.design, instanceId) }));
assert.equal(at(current().design, instanceId).width, 600);
assert.equal(at(current().design, instanceBadge).x, 520);
assert.deepEqual(current().compositions[0].layers.map(item => [item.id, item.sourceLayerId]), sourceLinks);
const body = svg => svg.replace(/<title>[\s\S]*?<\/title>/, '');
assert.equal(body(designFrameToSvg(current().design, 'board')), body(compositionFrameToSvg(current(), current().compositions[0], 0)), 'unanimated Motion and Design export use identical constrained geometry');
const backup = JSON.parse(projectToJson(current()));
assert.deepEqual(sanitizeProjects(backup.projects)[0].design, current().design, 'anchor references and limits survive JSON round trip');
console.log('constraints integration: nested/hidden/locked descendants, absolute Hug badges, measured text, component size overrides and resets, shared undo, stable Motion IDs and matching export');

// Component root placement belongs to each instance. Switching the source's
// pin mode must capture that local placement at the current parent size.
const rootDoc = makeComponent(initialize(document([
  layer('surface', 'frame', null, { width: 1000, height: 600 }),
  layer('root-main', 'frame', 'surface', { x: 100, y: 100, width: 200, height: 100, constraints: constraints() }),
])), 'root-main');
const rootProject = { ...createProject('Root anchors'), design: rootDoc };
const rootStore = createProjectEditorStore([rootProject]);
const rootCurrent = () => rootStore.getSnapshot().projects[0];
const placedRoot = insertComponentInstance(rootDoc, 'root-main', { parentId: 'surface', x: 500, y: 100 });
rootStore.change(rootProject.id, value => ({ ...value, design: placedRoot.doc }));
const rootEdit = (id, values) => rootStore.change(rootProject.id, value => ({ ...value, design: patch(value.design, id, values) }));
rootEdit('surface', { width: 1200 });
assert.equal(at(rootCurrent().design, placedRoot.instanceId).x, 500);
rootEdit('root-main', { constraints: constraints('end') });
assert.equal(at(rootCurrent().design, 'root-main').x, 100);
assert.equal(at(rootCurrent().design, placedRoot.instanceId).x, 500, 'source pin mode changes preserve instance placement');
rootEdit('surface', { width: 1400 });
assert.equal(at(rootCurrent().design, placedRoot.instanceId).x, 700);
rootEdit('root-main', { constraints: undefined });
assert.equal(at(rootCurrent().design, placedRoot.instanceId).constraintReference, undefined);
assert.equal(at(rootCurrent().design, placedRoot.instanceId).x, 700, 'removing source constraints retains the current instance placement');
console.log('constraints component roots: independent placement, inherited mode changes, later parent resize and source removal');

// Grouping an overlay must not turn it into normal flow or let its old absolute
// flag hide the children from the measurement of a new Auto Layout wrapper.
const absoluteSource = applyAutoLayout(initialize(document([
  layer('absolute-card', 'frame', null, { width: 300, height: 100, autoLayout: { ...defaultAutoLayout(), height: 'hug' } }),
  layer('flow-body', 'rectangle', 'absolute-card', { width: 120, height: 100 }),
  layer('overlay-a', 'rectangle', 'absolute-card', { x: 220, y: 80, width: 50, height: 20, layoutPosition: 'absolute', constraints: constraints('end', 'end') }),
  layer('overlay-b', 'rectangle', 'absolute-card', { x: 160, y: 80, width: 40, height: 20, layoutPosition: 'absolute', constraints: constraints('end', 'end') }),
])));
const overlayIds = ['overlay-a', 'overlay-b'];
const absoluteBounds = overlayIds.map(id => worldBounds(absoluteSource, at(absoluteSource, id)));
const cardBox = box(at(absoluteSource, 'absolute-card'));
const flowBox = box(at(absoluteSource, 'flow-body'));
const absoluteProject = ensureComposition({ ...createProject('Absolute hierarchy'), design: absoluteSource }, 'absolute-card');
const absoluteStore = createProjectEditorStore([absoluteProject]);
const absoluteCurrent = () => absoluteStore.getSnapshot().projects[0];
const groupResult = groupSelection(absoluteSource, overlayIds);
assert.equal(groupResult.error, undefined);
absoluteStore.change(absoluteProject.id, value => ({ ...value, design: groupResult.document }));
const groupedAbsolute = absoluteCurrent().design;
const groupId = groupResult.selectedIds[0];
assert.equal(at(groupedAbsolute, groupId).layoutPosition, 'absolute', 'an all-absolute selection keeps its wrapper outside flow');
assert.deepEqual(overlayIds.map(id => at(groupedAbsolute, id).layoutPosition), [undefined, undefined], 'children no longer carry a placement mode from their old parent');
assert.deepEqual(overlayIds.map(id => worldBounds(groupedAbsolute, at(groupedAbsolute, id))), absoluteBounds, 'grouping preserves overlay world geometry');
assert.deepEqual(box(at(groupedAbsolute, 'absolute-card')), cardBox, 'the absolute group does not expand parent Hug');
assert.deepEqual(box(at(groupedAbsolute, 'flow-body')), flowBox, 'normal-flow siblings do not move');
const ungroupResult = ungroupSelection(groupedAbsolute, [groupId]);
assert.equal(ungroupResult.error, undefined);
absoluteStore.change(absoluteProject.id, value => ({ ...value, design: ungroupResult.document }));
const ungroupedAbsolute = absoluteCurrent().design;
assert.equal(at(ungroupedAbsolute, groupId), undefined);
assert.deepEqual(overlayIds.map(id => at(ungroupedAbsolute, id).layoutPosition), ['absolute', 'absolute'], 'ungrouping promotes overlay children as absolute');
assert.deepEqual(overlayIds.map(id => worldBounds(ungroupedAbsolute, at(ungroupedAbsolute, id))), absoluteBounds);
assert.deepEqual(box(at(ungroupedAbsolute, 'absolute-card')), cardBox);
absoluteStore.undo(absoluteProject.id); assert.deepEqual(absoluteCurrent().design, groupedAbsolute, 'undo restores the complete absolute group and references');
absoluteStore.undo(absoluteProject.id); assert.deepEqual(absoluteCurrent().design, absoluteSource, 'undo grouping restores exact placement and anchor metadata');

const autoResult = addAutoLayoutToSelection(absoluteSource, overlayIds);
assert.equal(autoResult.error, undefined);
absoluteStore.change(absoluteProject.id, value => ({ ...value, design: autoResult.document }));
const autoAbsolute = absoluteCurrent().design;
const autoId = autoResult.selectedIds[0];
assert.equal(at(autoAbsolute, autoId).layoutPosition, 'absolute');
assert.deepEqual(box(at(autoAbsolute, autoId)), [160, 112, 138, 52], 'Shift+A keeps the overlay wrapper origin while measuring both children and padding');
assert.deepEqual(box(at(autoAbsolute, 'overlay-b')), [16, 16, 40, 20]);
assert.deepEqual(box(at(autoAbsolute, 'overlay-a')), [72, 16, 50, 20], 'previously absolute objects become normal flow inside their new wrapper');
assert.deepEqual(box(at(autoAbsolute, 'absolute-card')), cardBox);
assert.deepEqual(box(at(autoAbsolute, 'flow-body')), flowBox);
assert.equal(applyAutoLayout(autoAbsolute), autoAbsolute);
absoluteStore.undo(absoluteProject.id); assert.deepEqual(absoluteCurrent().design, absoluteSource, 'Shift+A plus derived reflow is one exact undo');
console.log('constraints hierarchy: grouping/ungrouping absolute overlays preserves world geometry, Shift+A measures its children, parent Hug and flow remain stable, exact undo');
