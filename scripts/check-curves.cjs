// Curve sampling must describe the saved animation, including overshoot and
// instantaneous hold transitions. Pointer and history behavior are browser checks.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const assert = require('node:assert/strict');
const compile = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, file);
require.extensions['.ts'] = compile;
require.extensions['.tsx'] = compile;
const root = path.resolve(__dirname, '../src');
const { buildValueGraph, constrainCurveHandle } = require(root + '/features/motion/MotionCurveEditor.tsx');
const { evaluateProperty, baseValue } = require(root + '/domain/animation/evaluate.ts');
const { BEZIER_PRESETS } = require(root + '/domain/motion/composition.ts');
const key = (id, time, value, interpolation = 'linear', bezier) => ({ id, time, value, interpolation, ...(bezier ? { bezier } : {}) });

// A cubic with linear time and y=t^3 reaches 12.5 at the midpoint of 10→30.
const cubic = [key('a', 2, 10, 'bezier', { x1: 1 / 3, y1: 0, x2: 2 / 3, y2: 0 }), key('b', 6, 30)];
const graph = buildValueGraph(cubic, 1000, 8);
assert.ok(Math.abs(graph.samples.find(sample => sample.time === 4).value - 12.5) < 0.00001);
assert.ok(graph.range.max < 100, 'an overridden source base must not distort an animated value range');
for (const point of graph.samples) assert.ok(Math.abs(point.value - evaluateProperty(cubic, 1000, point.time)) < 0.00001);

const overshoot = [key('a', 0, 0, 'bezier', BEZIER_PRESETS.find(preset => preset.name === 'Back Out').handles), key('b', 1, 100)];
const back = buildValueGraph(overshoot, 0, 1);
assert.ok(back.samples.some(sample => sample.value > 100));
assert.ok(back.range.max > Math.max(...back.samples.map(sample => sample.value)));
for (const frame of overshoot) {
  assert.ok(back.samples.some(sample => sample.time === frame.time && sample.value === frame.value));
  assert.ok(frame.value > back.range.min && frame.value < back.range.max, 'keyframe dots share the evaluated curve range');
}

const held = [key('a', 0, 12, 'hold'), key('b', 2, 40)];
const heldGraph = buildValueGraph(held, 0, 3);
const jump = heldGraph.samples.filter(sample => sample.time === 2);
assert.deepEqual(jump, [{ time: 2, value: 12 }, { time: 2, value: 40 }], 'a hold jumps vertically at its next keyframe, without a fabricated ramp');
assert.equal(evaluateProperty(held, 0, 2 - 1e-5), 12);
assert.equal(evaluateProperty(held, 0, 2), 40);

const flat = buildValueGraph([key('a', 0, 7), key('b', 1, 7)], 800, 1);
assert.ok(flat.range.min < 7 && flat.range.max > 7);
assert.ok(Number.isFinite(flat.range.max - flat.range.min) && flat.range.max > flat.range.min);
const staticBase = baseValue(null, 'x', { baseValues: { x: 42 } });
const staticGraph = buildValueGraph([], staticBase, 1);
assert.ok(staticGraph.samples.every(sample => sample.value === 42), 'static Motion overrides must use the same base-value convention');

assert.equal(constrainCurveHandle('x1', -2, 0.3), 0);
assert.equal(constrainCurveHandle('x2', 4, 0.6), 1);
assert.equal(constrainCurveHandle('y1', 1.56, 0), 1.56, 'meaningful Bezier overshoot is allowed');
assert.equal(constrainCurveHandle('y2', -1, 1), -1);
assert.equal(constrainCurveHandle('y1', Infinity, 0.4), 0.4);
assert.equal(constrainCurveHandle('x1', NaN, 0.3), 0.3);
assert.equal(constrainCurveHandle('y1', 1e8, 0), 10, 'an accidental extreme numeric entry stays finite and editable');
console.log('curve editor: evaluator samples, shared overshoot range, exact hold jumps, flat tracks, static overrides and finite handle input');
