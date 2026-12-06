// Run with node scripts/check-design-pages.cjs. In-memory storage only.
const fs = require("fs");
const ts = require("typescript");
const assert = require("node:assert/strict");
require.extensions[".ts"] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
const root = require("node:path").resolve(__dirname, "../src");
const { createProject, syncProject } = require(
  root + "/domain/project/project.ts",
);
const { normalizePages, pageLayers, sourceFrame } = require(
  root + "/domain/design/pages.ts",
);
const { createLayer } = require(root + "/domain/design/document.ts");
const {
  worldBounds,
  worldMatrix,
  localPoint,
  parentDelta,
  selectionRoots,
  transformPoint,
} = require(root + "/domain/design/geometry.ts");
const { designFrameToSvg } = require(root + "/domain/export/svg.ts");
let project = createProject("Legacy", true);
let doc = project.design;
const first = doc.layers[0];
const second = {
  ...createLayer("frame", 2, null),
  id: "frame-second",
  x: first.x,
  y: first.y,
};
doc.layers.push(second);
const tracks = JSON.stringify(project.compositions);
const svg = designFrameToSvg(doc, first.id);
const children = JSON.stringify(
  doc.layers.filter((l) => l.parentId === first.id),
);
delete doc.pages;
const raw = JSON.stringify({ version: 2, projects: [project] });
const memory = new Map([["unwritten.projects.v2", raw]]);
global.localStorage = {
  getItem: (k) => memory.get(k) || null,
  setItem: (k, v) => memory.set(k, v),
};
const store = require(root + "/storage/persistence.ts");
project = store.loadProjects()[0];
doc = project.design;
assert.equal(doc.pages.length, 1);
assert.equal(doc.layers[0].id, first.id);
assert.equal(
  JSON.stringify(doc.layers.filter((l) => l.parentId === first.id)),
  children,
);
assert.equal(JSON.stringify(project.compositions), tracks);
assert.ok(
  doc.layers.find((l) => l.id === second.id).x >= first.x + first.width + 160,
);
assert.equal(normalizePages(doc), doc);
assert.equal(designFrameToSvg(doc, first.id), svg);
assert.equal(pageLayers(doc, doc.pages[0].id).length, doc.layers.length);
store.saveProjects([project]);
assert.equal(memory.get("unwritten.projects.v2.before-pages"), raw);
console.log(
  "legacy migration: raw backup, deterministic overlap placement, stable source IDs, child coordinates, tracks, SVG and idempotence",
);
const old = worldBounds(
  doc,
  doc.layers.find((l) => l.id === "layer-accent"),
);
const shifted = {
  ...project,
  design: {
    ...doc,
    layers: doc.layers.map((l) =>
      l.id === first.id ? { ...l, x: l.x + 300, y: l.y - 80 } : l,
    ),
  },
};
const shiftedChild = shifted.design.layers.find((l) => l.id === "layer-accent");
const next = worldBounds(shifted.design, shiftedChild);
assert.equal(next.x - old.x, 300);
assert.equal(next.y - old.y, -80);
assert.equal(syncProject(shifted), shifted);
assert.equal(JSON.stringify(shifted.compositions), tracks);
assert.equal(designFrameToSvg(shifted.design, first.id), svg);
console.log(
  "frame world movement leaves composition evaluation data and frame-local SVG unchanged",
);
const transformed = { ...first, rotation: 35, scaleX: -1.2, scaleY: 0.8 };
doc = {
  ...doc,
  layers: doc.layers.map((l) => (l.id === first.id ? transformed : l)),
};
const child = doc.layers.find((l) => l.id === "layer-accent");
const world = transformPoint(worldMatrix(doc, child), { x: 20, y: 10 });
const local = localPoint(doc, child, world);
assert.ok(Math.abs(local.x - 20) < 1e-8 && Math.abs(local.y - 10) < 1e-8);
const delta = { x: 80, y: -30 };
const pd = parentDelta(doc, child, delta);
const a = transformPoint(worldMatrix(doc, transformed), { x: 0, y: 0 });
const z = transformPoint(worldMatrix(doc, transformed), pd);
assert.ok(
  Math.abs(z.x - a.x - delta.x) < 1e-8 && Math.abs(z.y - a.y - delta.y) < 1e-8,
);
assert.deepEqual(
  selectionRoots(doc, [first.id, child.id]).map((l) => l.id),
  [first.id],
);
console.log(
  "rotated/flipped parent: world/local inverse, drag deltas, selected ancestor deduplication",
);
const blank = createProject("Blank");
assert.equal(blank.design.pages.length, 1);
assert.equal(blank.design.layers.length, 0);
assert.equal(blank.compositions.length, 0);
