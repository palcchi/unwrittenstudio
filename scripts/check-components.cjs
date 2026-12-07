// Component identity/override oracles: source edits must not rewrite Motion links.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const root = path.resolve(__dirname, '../src');
const { createLayer, selectedTree } = require(path.join(root, 'domain/design/document.ts'));
const { makeComponent, insertComponentInstance, syncComponents, markComponentOverrides, resetComponentOverrides,
  detachComponentInstance, cloneComponentLayers, componentContext } = require(path.join(root, 'domain/design/components.ts'));
const { createComposition } = require(path.join(root, 'domain/motion/composition.ts'));
const { syncProject } = require(path.join(root, 'domain/project/project.ts'));
const { applyAutoLayout, defaultAutoLayout } = require(path.join(root, 'domain/design/layout.ts'));
const { isUsableProject, sanitizeProjects } = require(path.join(root, 'storage/persistence.ts'));
const make = (id, type, parentId = null, patch = {}) => ({ ...createLayer(type, 1, parentId), id, pageId: parentId ? undefined : 'page', ...patch });
const get = (doc, id) => doc.layers.find(layer => layer.id === id);
const patch = (doc, id, values) => ({ ...doc, layers: doc.layers.map(layer => layer.id === id ? { ...layer, ...values } : layer) });
const edit = (doc, id, values) => syncComponents(markComponentOverrides(doc, patch(doc, id, values)));
const base = { id: 'doc', name: 'Components', schemaVersion: 2, background: '#FFFFFF', pages: [{ id: 'page', name: 'Page', background: '#FFFFFF' }], layers: [
  make('main', 'frame', null, { x: -400, y: -80, width: 300, height: 200, fill: '#FFFFFF' }),
  make('title', 'text', 'main', { x: 16, y: 20, text: 'Main title', fill: '#101010', fontSize: 24 }),
  make('shape', 'rectangle', 'main', { x: 16, y: 80, width: 100, height: 60, fill: '#0088FF' }),
] };
const original = JSON.stringify(base);
let doc = makeComponent(base, 'main');
assert.deepEqual(doc.layers.map(layer => layer.id), base.layers.map(layer => layer.id), 'making a main preserves every source ID');
assert.equal(JSON.stringify(base), original, 'component creation does not mutate the source document');
const created = insertComponentInstance(doc, 'main', { x: -40, y: -80 });
doc = created.doc;
const instanceId = created.instanceId;
assert.ok(instanceId);
const meta = get(doc, instanceId).component;
const titleId = meta.layerIds.title, shapeId = meta.layerIds.shape;
assert.notEqual(titleId, 'title'); assert.notEqual(shapeId, 'shape');
assert.equal(get(doc, titleId).parentId, instanceId);
assert.equal(get(doc, instanceId).x, -40, 'instance placement supports negative coordinates');
assert.equal(componentContext(doc, titleId).root.id, instanceId, 'child inspector identifies its outer instance');
assert.equal(syncComponents(doc), doc, 'reconciliation is referentially idempotent');
const snapshot = JSON.stringify(doc);
const snapshotDoc = doc;

doc = edit(doc, titleId, { text: 'Local label', fill: '#FF0066' });
doc = edit(doc, 'title', { text: 'Updated main title', fill: '#00AA55', fontSize: 32 });
doc = edit(doc, 'shape', { fill: '#8844CC', width: 132 });
assert.equal(get(doc, titleId).text, 'Local label');
assert.equal(get(doc, titleId).fill, '#FF0066');
assert.equal(get(doc, titleId).fontSize, 32, 'an unmodified property continues following the main');
assert.equal(get(doc, shapeId).fill, '#8844CC');
assert.equal(get(doc, shapeId).width, 132);
assert.deepEqual(new Set(get(doc, instanceId).component.overrides[titleId]), new Set(['text', 'fill']));
assert.equal(get(doc, instanceId).component.layerIds.title, titleId, 'updates retain the original cloned child ID');
doc = edit(doc, instanceId, { x: -200, y: 170 });
doc = edit(doc, 'main', { x: 500, y: 400 });
assert.equal(get(doc, instanceId).x, -200); assert.equal(get(doc, instanceId).y, 170);
assert.equal(get(doc, instanceId).component.overrides[instanceId], undefined, 'placement is local without a visual override');

const addedSource = make('new-child', 'ellipse', 'main', { width: 30, height: 30 });
doc = syncComponents({ ...doc, layers: [...doc.layers, addedSource] });
const addedId = get(doc, instanceId).component.layerIds['new-child'];
assert.ok(get(doc, addedId));
assert.equal(get(doc, instanceId).component.layerIds.title, titleId, 'adding a child leaves sibling IDs intact');
const withAdded = doc;
doc = syncComponents({ ...doc, layers: doc.layers.filter(layer => layer.id !== 'new-child') });
assert.equal(get(doc, addedId), undefined, 'deleted main children disappear from the instance');
assert.equal(get(doc, instanceId).component.layerIds['new-child'], addedId, 'deleted source mappings remain available for restored IDs');
doc = syncComponents({ ...doc, layers: [...doc.layers, addedSource] });
assert.equal(get(doc, instanceId).component.layerIds['new-child'], addedId, 'restoring a source child reconnects the same instance ID');
assert.ok(get(doc, addedId));

const beforeReset = doc;
doc = resetComponentOverrides(doc, instanceId);
doc = syncComponents(markComponentOverrides(beforeReset, doc));
assert.equal(get(doc, titleId).text, 'Updated main title');
assert.equal(get(doc, titleId).fill, '#00AA55');
assert.equal(get(doc, instanceId).x, -200, 'reset keeps local canvas placement');
assert.deepEqual(get(doc, instanceId).component.overrides, {}, 'normal commit path does not re-record reset as an override');
const beforeDetach = doc;
const detached = detachComponentInstance(doc, instanceId);
assert.equal(get(detached, instanceId).component, undefined);
assert.deepEqual(selectedTree(detached, [instanceId]).map(layer => ({ ...layer, component: undefined })),
  selectedTree(beforeDetach, [instanceId]).map(layer => ({ ...layer, component: undefined })), 'detach keeps all artwork and its IDs');
assert.equal(edit(detached, 'shape', { fill: '#123456' }).layers.find(layer => layer.id === shapeId).fill, '#8844CC');

const noMain = syncComponents({ ...doc, layers: doc.layers.filter(layer => !['main', 'title', 'shape', 'new-child'].includes(layer.id)) });
assert.equal(get(noMain, instanceId).component, undefined, 'missing main detaches the surviving instance');
assert.equal(get(noMain, titleId).text, 'Updated main title');
assert.equal(noMain.layers.length, selectedTree(doc, [instanceId]).length, 'missing main cannot delete instance artwork');

// Nested instances retain their own source link when the outer boundary detaches.
let nested = makeComponent({ ...base, layers: [...base.layers,
  make('card', 'frame', null, { x: 100, y: 100, width: 500, height: 400 }),
] }, 'main');
const inner = insertComponentInstance(nested, 'main', { parentId: 'card', x: 40, y: 50 });
nested = inner.doc;
const innerTitleId = get(nested, inner.instanceId).component.layerIds.title;
nested = edit(nested, innerTitleId, { text: 'Nested default' });
nested = makeComponent(nested, 'card');
const outer = insertComponentInstance(nested, 'card', { x: 700, y: 100 });
nested = outer.doc;
const outerMeta = get(nested, outer.instanceId).component;
const nestedRootId = outerMeta.layerIds[inner.instanceId], nestedTitleId = outerMeta.layerIds[innerTitleId];
assert.equal(get(nested, nestedRootId).component.sourceId, 'main');
assert.equal(get(nested, nestedRootId).component.layerIds.title, nestedTitleId);
assert.equal(get(nested, nestedTitleId).text, 'Nested default', 'outer instances inherit the main nested instance’s overrides');
nested = edit(nested, nestedTitleId, { fill: '#EE5522' });
nested = edit(nested, 'title', { fill: '#2222FF', fontSize: 40 });
assert.equal(get(nested, nestedTitleId).fill, '#EE5522');
assert.equal(get(nested, nestedTitleId).fontSize, 40);
assert.equal(get(nested, nestedTitleId).text, 'Nested default');
const detachedOuter = syncComponents(detachComponentInstance(nested, outer.instanceId));
assert.equal(get(detachedOuter, outer.instanceId).component, undefined);
assert.equal(get(detachedOuter, nestedRootId).component.sourceId, 'main');
assert.equal(get(detachedOuter, nestedTitleId).fill, '#EE5522', 'nested local overrides survive an outer detach');
assert.equal(get(detachedOuter, nestedTitleId).text, 'Nested default', 'nested inherited overrides survive an outer detach');
assert.equal(get(edit(detachedOuter, 'title', { fontSize: 48 }), nestedTitleId).fontSize, 48, 'detached outer keeps nested links live');

const duplicates = cloneComponentLayers(selectedTree(nested, [outer.instanceId]));
const duplicateRoot = duplicates.find(layer => layer.parentId === get(nested, outer.instanceId).parentId);
const duplicateDoc = syncComponents({ ...nested, layers: [...nested.layers, ...duplicates] });
assert.equal(get(duplicateDoc, duplicateRoot.id).component.sourceId, 'card');
assert.ok(duplicates.some(layer => layer.id === get(duplicateDoc, duplicateRoot.id).component.layerIds[innerTitleId]), 'duplication remaps all nested mappings to copied layers');
assert.equal(get(duplicateDoc, nestedTitleId).fill, '#EE5522', 'duplicating an instance cannot rewrite the original');
assert.equal(duplicateDoc.layers.length, nested.layers.length + duplicates.length, 'normalization neither duplicates nor discards copied children');

// Structural edits preserve intent: detach all changed enclosing boundaries.
const custom = make('custom', 'rectangle', nestedRootId);
const structureEdit = syncComponents(markComponentOverrides(nested, { ...nested, layers: [...nested.layers, custom] }));
assert.ok(get(structureEdit, 'custom'));
assert.equal(get(structureEdit, outer.instanceId).component, undefined);
assert.equal(get(structureEdit, nestedRootId).component, undefined);
assert.equal(insertComponentInstance(nested, 'card', { parentId: 'card' }).instanceId, undefined, 'cannot insert a component inside its own source');
assert.equal(insertComponentInstance(nested, 'card', { x: Infinity }).instanceId, undefined, 'nonfinite placement is rejected');
assert.equal(makeComponent(patch(base, 'main', { width: NaN }), 'main').layers[0].component, undefined, 'nonfinite source geometry cannot become a component');
const badSource = syncComponents(patch(doc, 'main', { width: NaN }));
assert.equal(get(badSource, instanceId).component, undefined);
assert.ok(Number.isFinite(get(badSource, instanceId).width), 'invalid main geometry does not contaminate saved instance artwork');
const incomplete = patch(doc, instanceId, { component: { ...get(doc, instanceId).component, layerIds: { main: instanceId } } });
const safeIncomplete = syncComponents(incomplete);
assert.equal(safeIncomplete.layers.length, incomplete.layers.length);
assert.equal(get(safeIncomplete, instanceId).component, undefined, 'incomplete imported mappings detach while retaining saved children');
const cycle = { ...base, layers: [
  make('a', 'frame', null, { component: { kind: 'main' } }),
  make('b', 'frame', null, { component: { kind: 'main' } }),
  make('a-in-b', 'group', 'b', { component: { kind: 'instance', sourceId: 'a', layerIds: { a: 'a-in-b' }, overrides: {} } }),
  make('b-in-a', 'group', 'a', { component: { kind: 'instance', sourceId: 'b', layerIds: { b: 'b-in-a' }, overrides: {} } }),
] };
const brokenCycle = syncComponents(cycle);
assert.ok(brokenCycle.layers.length < 12, 'recursive component dependencies cannot expand without bound');
assert.ok(!get(brokenCycle, 'a-in-b').component || !get(brokenCycle, 'b-in-a').component, 'a cyclic dependency is safely detached');
assert.equal(syncComponents(brokenCycle), brokenCycle);
const unusual = makeComponent({ ...base, layers: [make('__proto__', 'frame'), make('constructor', 'rectangle', '__proto__')] }, '__proto__');
const unusualCopy = insertComponentInstance(unusual, '__proto__');
assert.equal(Object.hasOwn(get(unusualCopy.doc, unusualCopy.instanceId).component.layerIds, '__proto__'), true);
assert.equal(Object.hasOwn(get(unusualCopy.doc, unusualCopy.instanceId).component.layerIds, 'constructor'), true);
assert.equal({}.polluted, undefined, 'imported IDs are safe own mapping keys');

let managed = applyAutoLayout(makeComponent(patch(base, 'main', { autoLayout: defaultAutoLayout() }), 'main'));
const managedCopy = insertComponentInstance(managed, 'main');
managed = applyAutoLayout(managedCopy.doc);
const managedId = get(managed, managedCopy.instanceId).component.layerIds.shape;
const managedEdit = markComponentOverrides(managed, patch(managed, managedId, { x: 500, y: 600, width: 144, rotation: 12 }));
assert.deepEqual(new Set(get(managedEdit, managedCopy.instanceId).component.overrides[managedId]), new Set(['width', 'rotation']), 'managed positions are not phantom overrides; fixed dimensions and rotation remain editable');

// JSON backup/import preserves links, overrides and independently saved animation.
const composition = createComposition(withAdded, instanceId, 30, 10, false);
const animated = composition.layers.find(layer => layer.sourceLayerId === addedId);
animated.properties = [{ property: 'opacity', keyframes: [{ id: 'key-1', time: 0, value: 0 }, { id: 'key-2', time: 2, value: 1 }] }];
const project = { id: 'project', name: 'Reusable', createdAt: 1, updatedAt: 1, schemaVersion: 2, design: withAdded, compositions: [composition] };
const restored = sanitizeProjects(JSON.parse(JSON.stringify([project])))[0];
assert.ok(restored); assert.ok(isUsableProject(restored));
assert.deepEqual(restored.design.layers, JSON.parse(JSON.stringify(withAdded.layers)));
for (const component of [null, [], { kind: 'instance', sourceId: 'main', layerIds: [], overrides: {} },
  { kind: 'instance', sourceId: 'main', layerIds: { main: 4 }, overrides: {} },
  { kind: 'instance', sourceId: 'main', layerIds: {}, overrides: { child: 'fill' } }]) {
  assert.equal(isUsableProject({ ...project, design: patch(project.design, instanceId, { component }) }), false, 'malformed optional component metadata cannot enter persistence');
}
const deletedProject = syncProject({ ...restored, design: syncComponents({ ...restored.design,
  layers: restored.design.layers.filter(layer => layer.id !== 'new-child') }) });
const orphan = deletedProject.compositions[0].layers.find(layer => layer.id === animated.id);
assert.equal(orphan.orphaned, true);
assert.deepEqual(orphan.properties, animated.properties, 'source child deletion keeps saved animation and keyframe IDs');
const relinkedProject = syncProject({ ...deletedProject, design: syncComponents({ ...deletedProject.design, layers: [...deletedProject.design.layers, addedSource] }) });
assert.equal(relinkedProject.compositions[0].layers.find(layer => layer.id === animated.id).orphaned, false);
assert.deepEqual(relinkedProject.compositions[0].layers.find(layer => layer.id === animated.id).properties, animated.properties);
assert.equal(JSON.stringify(snapshotDoc), snapshot, 'earlier document snapshots remain untouched');

console.log('Component checks passed: stable IDs, overrides, nested boundaries, structure, reset/detach, JSON and Motion links.');
