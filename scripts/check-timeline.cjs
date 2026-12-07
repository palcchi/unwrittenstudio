// Pure timeline edits: no browser or saved user project is required.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const { createProject } = require(path.resolve(__dirname, '../src/domain/project/project.ts'));
const { createComposition } = require(path.resolve(__dirname, '../src/domain/motion/composition.ts'));
const { copyKeyframes, deleteKeyframes, listKeyframes, pasteKeyframes, patchKeyframes, retimeKeyframes } = require(path.resolve(__dirname, '../src/domain/timeline/keyframes.ts'));

const project = createProject('Timeline test', true);
let comp = createComposition(project.design, project.design.layers.find(layer => layer.type === 'frame').id);
const first = comp.layers[0], second = comp.layers[1];
const key = (id, time, value) => ({ id, time, value, interpolation: 'linear' });
comp = { ...comp, frameRate: 30, duration: 4, layers: comp.layers.map(layer => layer.id === first.id ? {
  ...layer, properties: [{ property: 'x', keyframes: [key('a', 1, 10), key('b', 2, 20), key('collision', 3, 30)] }],
} : layer.id === second.id ? { ...layer, properties: [{ property: 'opacity', keyframes: [key('c', 1.5, 0.5)] }] } : layer) };
const ref = (layer, property, keyframeId) => ({ layerId: layer.id, property, keyframeId });
const a = ref(first, 'x', 'a'), b = ref(first, 'x', 'b'), c = ref(second, 'opacity', 'c');
const before = JSON.stringify(comp);
const values = value => listKeyframes(value).map(entry => [entry.keyframe.id, entry.keyframe.time, entry.keyframe.value]);

const single = retimeKeyframes(comp, [a], 0.22);
assert.equal(listKeyframes(single).find(entry => entry.keyframe.id === 'a').keyframe.time, 1.2333333333);
assert.equal(JSON.stringify(comp), before, 'all edits are immutable');
const group = retimeKeyframes(comp, [a, b], 1);
assert.deepEqual(values(group).filter(entry => ['a', 'b', 'collision'].includes(entry[0])), [['a', 2, 10], ['b', 3, 20]], 'selected keys cannot erase each other during an overlapping group move');
const bounded = retimeKeyframes(comp, [a, b, c], 99);
assert.equal(listKeyframes(bounded).find(entry => entry.keyframe.id === 'b').keyframe.time, 4);
assert.equal(listKeyframes(bounded).find(entry => entry.keyframe.id === 'a').keyframe.time, 3);
assert.equal(listKeyframes(bounded).find(entry => entry.keyframe.id === 'c').keyframe.time, 3.5);
const left = retimeKeyframes(comp, [a, b], -99);
assert.equal(listKeyframes(left).find(entry => entry.keyframe.id === 'a').keyframe.time, 0);
assert.equal(listKeyframes(left).find(entry => entry.keyframe.id === 'b').keyframe.time, 1);
assert.equal(retimeKeyframes(comp, [a], 0), comp);
const unsnapped = retimeKeyframes(comp, [a], 0.0123, false);
assert.equal(listKeyframes(unsnapped).find(entry => entry.keyframe.id === 'a').keyframe.time, 1.0123);

const locked = { ...comp, layers: comp.layers.map(layer => layer.id === first.id ? { ...layer, locked: true } : layer) };
const lockedMove = retimeKeyframes(locked, [a, c], 0.5);
assert.equal(listKeyframes(lockedMove).find(entry => entry.keyframe.id === 'a').keyframe.time, 1);
assert.equal(listKeyframes(lockedMove).find(entry => entry.keyframe.id === 'c').keyframe.time, 2);
assert.equal(deleteKeyframes(locked, [a]), locked);
const deleted = deleteKeyframes(comp, [a, c]);
assert.ok(!listKeyframes(deleted).some(entry => entry.keyframe.id === 'a' || entry.keyframe.id === 'c'));
assert.equal(deleted.layers.find(layer => layer.id === second.id).properties.length, 0);
const eased = patchKeyframes(locked, [a, c], { interpolation: 'ease-in-out' });
assert.equal(listKeyframes(eased).find(entry => entry.keyframe.id === 'a').keyframe.interpolation, 'linear');
assert.equal(listKeyframes(eased).find(entry => entry.keyframe.id === 'c').keyframe.interpolation, 'ease-in-out');

const clipboard = copyKeyframes(comp, [a, b]);
assert.equal(clipboard.span, 1);
const pasted = pasteKeyframes(comp, clipboard, 0.5, second.id);
assert.equal(pasted.selected.length, 2);
const pastedKeys = listKeyframes(pasted.composition).filter(entry => pasted.selected.some(ref => ref.keyframeId === entry.keyframe.id));
assert.deepEqual(pastedKeys.map(entry => entry.keyframe.time), [0.5, 1.5]);
assert.deepEqual(pastedKeys.map(entry => entry.keyframe.value), [10, 20]);
assert.ok(pastedKeys.every(entry => entry.ref.layerId === second.id && entry.ref.property === 'x'));
assert.ok(pastedKeys.every(entry => entry.keyframe.id !== 'a' && entry.keyframe.id !== 'b'));
const endPaste = pasteKeyframes(comp, clipboard, 4, second.id);
assert.deepEqual(listKeyframes(endPaste.composition).filter(entry => endPaste.selected.some(ref => ref.keyframeId === entry.keyframe.id)).map(entry => entry.keyframe.time), [3, 4]);
const multiClipboard = copyKeyframes(comp, [a, c]);
const multiPaste = pasteKeyframes(comp, multiClipboard, 2.5);
assert.deepEqual(multiPaste.selected.map(entry => entry.layerId), [first.id, second.id]);
assert.deepEqual(listKeyframes(multiPaste.composition).filter(entry => multiPaste.selected.some(ref => ref.keyframeId === entry.keyframe.id)).map(entry => entry.keyframe.time), [2.5, 3]);
const lockedPaste = pasteKeyframes(locked, clipboard, 0, first.id);
assert.equal(lockedPaste.composition, locked);
assert.equal(lockedPaste.selected.length, 0);
const threeDSource = { ...comp, classic3D: true, layers: comp.layers.map(layer => layer.id === first.id ? {
  ...layer, is3D: true, properties: [{ property: 'z', keyframes: [key('depth', 1, 120)] }],
} : layer) };
const depthClipboard = copyKeyframes(threeDSource, [ref(first, 'z', 'depth')]);
const pastedDepth = pasteKeyframes(comp, depthClipboard, 2, second.id);
assert.equal(pastedDepth.composition.classic3D, true, '3D paste enables the renderer like Enable 3D layer');
assert.equal(pastedDepth.composition.layers.find(layer => layer.id === second.id).is3D, true, 'pasted depth keys cannot remain invisible on a 2D layer');
assert.equal(pastedDepth.composition.camera, comp.camera, 'pasting animation does not reset the camera');
assert.equal(pastedDepth.composition.layers.find(layer => layer.id === first.id).is3D, first.is3D, 'unrelated layers retain their mode');
assert.equal(pastedDepth.selected[0].property, 'z');
assert.notEqual(pastedDepth.selected[0].keyframeId, 'depth');
const lockedDepth = pasteKeyframes(locked, depthClipboard, 2, first.id);
assert.equal(lockedDepth.composition, locked, 'a blocked paste cannot change the renderer');
assert.equal(pasted.composition.classic3D, false, 'ordinary 2D paste keeps the current renderer');
assert.equal(JSON.stringify(comp), before);
console.log('timeline: immutable group retime, atomic collisions, frame snap, bounds, locks, delete/ease, clipboard timing/identity and visible 3D paste');
