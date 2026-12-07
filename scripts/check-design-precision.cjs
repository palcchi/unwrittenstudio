// Pure geometry oracles: snapping uses screen-distance tolerance and never
// changes source objects, parent transforms, or the selection's relative gaps.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const source = path.resolve(__dirname, '../src/domain/design');
const { createLayer } = require(path.join(source, 'document.ts'));
const { snapMove, snapResize, snapTargets, resizeLayer } = require(path.join(source, 'snapping.ts'));
const { commonLayerValue } = require(path.join(source, 'selection.ts'));
const { worldBounds, worldMatrix, transformPoint, parentDelta } = require(path.join(source, 'geometry.ts'));
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6, `${message}: ${actual} ≠ ${expected}`);
const rect = { x: -100, y: -40, width: 40, height: 30 };
const target = [{ id: 'target', bounds: { x: 0, y: 200, width: 40, height: 40 } }];
const snapped = snapMove([rect], { x: 57, y: 22 }, target, 1);
assert.deepEqual(snapped.delta, { x: 60, y: 22 });
assert.equal(snapped.guides[0].position, 0);
assert.deepEqual(snapMove([rect], { x: 54, y: 22 }, target, 2).delta, { x: 54, y: 22 }, '6 world units is outside a 6px threshold at 200%');
assert.deepEqual(snapMove([rect], { x: 54, y: 22 }, target, 0.5).delta, { x: 60, y: 22 }, 'threshold expands in world space when zoomed out');
assert.deepEqual(snapMove([rect], { x: 57, y: 22 }, target, 1, false), { delta: { x: 57, y: 22 }, guides: [] }, 'Alt bypass returns the raw movement');
const group = snapMove([{ x: 0, y: 0, width: 20, height: 20 }, { x: 50, y: 0, width: 20, height: 20 }],
  { x: 32, y: 0 }, [{ id: 'next', bounds: { x: 100, y: 0, width: 40, height: 20 } }], 1);
assert.deepEqual(group.delta, { x: 30, y: 0 }, 'one correction applies to the full selection bounds');
const movingCenter = snapMove([{ x: 0, y: 0, width: 40, height: 40 }], { x: 78, y: 100 },
  [{ id: 'center', bounds: { x: 50, y: 500, width: 100, height: 40 } }], 1);
near(movingCenter.delta.x, 80, 'center alignment snaps to the target center');

const make = (id, type = 'rectangle', parentId = null, patch = {}) => ({ ...createLayer(type, 1, parentId), id, ...patch });
const frame = make('frame', 'frame', null, { pageId: 'page', x: -200, y: 100, width: 500, height: 400, rotation: 27, scaleX: -1.4, scaleY: 0.8 });
const moving = make('moving', 'rectangle', frame.id, { x: 80, y: 60, width: 90, height: 70, rotation: 18, scaleX: 1.2, scaleY: 0.7 });
const child = make('moving-child', 'text', moving.id);
const sibling = make('sibling', 'rectangle', frame.id, { x: 250, y: 200 });
const hidden = make('hidden', 'group', null, { visible: false });
const hiddenChild = make('hidden-child', 'rectangle', hidden.id);
const elsewhere = make('elsewhere', 'rectangle', null, { pageId: 'other' });
const doc = { id: 'doc', name: 'Precision', background: '#FFFFFF', schemaVersion: 2,
  pages: [{ id: 'page', name: 'Page', background: '#FFFFFF' }, { id: 'other', name: 'Other', background: '#FFFFFF' }],
  layers: [frame, moving, child, sibling, hidden, hiddenChild, elsewhere] };
const before = JSON.stringify(doc);
assert.deepEqual(snapTargets(doc, 'page', [moving.id]).map(item => item.id), ['sibling'], 'selection descendants, ancestors, hidden branches and other pages are excluded');

const bounds = worldBounds(doc, moving);
const motion = snapMove([bounds], { x: 0, y: 0 }, [{ id: 'near-edge', bounds: { x: bounds.x + bounds.width + 4, y: bounds.y, width: 200, height: 200 } }], 1);
const local = parentDelta(doc, moving, motion.delta);
const moved = { ...moving, x: moving.x + local.x, y: moving.y + local.y };
const movedDoc = { ...doc, layers: doc.layers.map(item => item.id === moving.id ? moved : item) };
const movedBounds = worldBounds(movedDoc, moved);
near(movedBounds.x - bounds.x, motion.delta.x, 'parent-local edits preserve exact world X movement');
near(movedBounds.y - bounds.y, motion.delta.y, 'parent-local edits preserve exact world Y movement');

const point = (document, layer, x, y) => transformPoint(worldMatrix(document, layer), { x, y });
const opposite = point(doc, moving, 0, 0);
const rawDelta = { x: -24, y: 19 };
const rawResize = resizeLayer(doc, moving, 'se', rawDelta);
const rawDoc = { ...doc, layers: doc.layers.map(item => item.id === moving.id ? rawResize : item) };
const rawEnd = point(rawDoc, rawResize, rawResize.width, rawResize.height);
const cornerTarget = [{ id: 'corner', bounds: { x: rawEnd.x + 3, y: rawEnd.y + 2, width: 1000, height: 1000 } }];
const corner = snapResize(doc, moving, 'se', rawDelta, cornerTarget, 1);
const cornerDoc = { ...doc, layers: doc.layers.map(item => item.id === moving.id ? corner.layer : item) };
const cornerEnd = point(cornerDoc, corner.layer, corner.layer.width, corner.layer.height);
near(cornerEnd.x, cornerTarget[0].bounds.x, 'rotated/flipped corner reaches the vertical guide');
near(cornerEnd.y, cornerTarget[0].bounds.y, 'rotated/flipped corner reaches the horizontal guide');
near(point(cornerDoc, corner.layer, 0, 0).x, opposite.x, 'opposite resize corner keeps world X');
near(point(cornerDoc, corner.layer, 0, 0).y, opposite.y, 'opposite resize corner keeps world Y');
assert.equal(corner.guides.length, 2);
assert.deepEqual(snapResize(doc, moving, 'se', rawDelta, cornerTarget, 1, false).layer, rawResize, 'Alt bypass preserves an unsnapped resize');

const sideRaw = resizeLayer(doc, moving, 'e', rawDelta);
const sideRawDoc = { ...doc, layers: doc.layers.map(item => item.id === moving.id ? sideRaw : item) };
const sideEnd = point(sideRawDoc, sideRaw, sideRaw.width, sideRaw.height / 2);
const sideTarget = [{ id: 'side', bounds: { x: sideEnd.x + 2, y: sideEnd.y + 50, width: 1000, height: 1000 } }];
const side = snapResize(doc, moving, 'e', rawDelta, sideTarget, 1);
const sideDoc = { ...doc, layers: doc.layers.map(item => item.id === moving.id ? side.layer : item) };
near(point(sideDoc, side.layer, side.layer.width, side.layer.height / 2).x, sideTarget[0].bounds.x, 'rotated side snaps along its single resize axis');
near(side.layer.height, moving.height, 'side resize keeps the perpendicular dimension');
const oldOppositeSide = point(doc, moving, 0, moving.height / 2), newOppositeSide = point(sideDoc, side.layer, 0, side.layer.height / 2);
near(oldOppositeSide.x, newOppositeSide.x, 'opposite side keeps X');
near(oldOppositeSide.y, newOppositeSide.y, 'opposite side keeps Y');
assert.equal(JSON.stringify(doc), before, 'snapping and resize helpers never mutate the source document');

assert.equal(commonLayerValue([moving, { ...moving, width: 180 }], 'width'), undefined, 'different widths are Mixed');
assert.equal(commonLayerValue([moving, { ...moving, width: moving.width + 1e-9 }], 'width'), moving.width, 'floating point noise is not Mixed');
assert.equal(commonLayerValue([moving, { ...moving, fill: '#FF0000' }], 'fill'), undefined, 'different fills are Mixed');
assert.equal(commonLayerValue([moving, { ...moving }], 'visible'), true);
assert.equal(commonLayerValue([{ ...moving, visible: false }, { ...moving, visible: false }], 'visible'), false, 'a shared false value is not Mixed');
console.log('Design precision: zoom-aware edge/center snaps, group deltas, target exclusion, rotated parent move/resize, opposite anchors, Alt bypass and Mixed values');
