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
const { normalizePages, pageLayers } = require(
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
const { designFrameToSvg, compositionFrameToSvg } = require(root + "/domain/export/svg.ts");
const { createComposition } = require(root + "/domain/motion/composition.ts");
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

// An unanimated composition must preserve the source artwork, including
// children that do not need timeline tracks and descendants inside groups.
const renderProject = createProject("Render consistency");
const renderFrame = {
  ...createLayer("frame", 1, null), id: "render-frame", x: 500, y: 300,
  width: 1344, height: 672, clip: true,
};
const renderGroup = {
  ...createLayer("group", 1, renderFrame.id), id: "render-group",
  x: 40, y: 50, width: 300, height: 180,
};
const groupedChild = {
  ...createLayer("rectangle", 1, renderGroup.id), id: "grouped-child",
  x: 15, y: 25, width: 100, height: 60, fill: "#123456",
};
const staticChild = {
  ...createLayer("rectangle", 2, renderFrame.id), id: "static-child",
  x: 20, y: 300, width: 80, height: 45, fill: "#4A91AA", motionEnabled: false,
};
const styledText = {
  ...createLayer("text", 1, renderFrame.id), id: "styled-text",
  x: 350, y: 60, width: 600, height: 120, fontSize: 18,
  text: "Plain source", fill: "#222222", renderAtFitScale: true,
  textRuns: [
    { text: "Source heading", fontSize: 12, fill: "#555555", fontWeight: "700" },
    { text: "Source caption", fontSize: 8, fill: "#777777" },
  ],
};
renderProject.design.layers = [renderFrame, renderGroup, groupedChild, staticChild, styledText];
const renderComp = createComposition(renderProject.design, renderFrame.id);
assert.ok(renderComp);
renderProject.compositions = [renderComp];
assert.ok(!renderComp.layers.some(layer => layer.sourceLayerId === staticChild.id));
const sourceSvg = designFrameToSvg(renderProject.design, renderFrame.id);
const motionSvg = compositionFrameToSvg(renderProject, renderComp, 0);
for (const output of [sourceSvg, motionSvg]) {
  assert.match(output, /data-layer-id="static-child"[^>]*>[\s\S]*?fill="#4A91AA"/,
    "static artwork remains visible without a Motion track");
  assert.match(output, /data-layer-id="render-group"[^>]*transform="matrix\(1 0 0 1 40 50\)"[^>]*><g data-layer-id="grouped-child"[^>]*transform="matrix\(1 0 0 1 15 25\)"/,
    "nested children retain their local transforms inside the parent's transform");
  assert.match(output, /<clipPath[^>]*><rect width="1344" height="672"/);
  assert.match(output, /<g clip-path="url\(#[^"]+\)"><g data-layer-id="render-group"/,
    "the source frame clips its children");
  assert.match(output, /font-size="24"[^>]*>Source heading<\/text>/,
    "fit-scaled text uses the owning frame's width in both exports");
  assert.match(output, /font-size="16"[^>]*>Source caption<\/text>/);
}
const motionText = renderComp.layers.find(layer => layer.sourceLayerId === styledText.id);
motionText.fillOverride = "#CC5500";
const recolored = compositionFrameToSvg(renderProject, renderComp, 0);
assert.match(recolored, /fill="#CC5500"[^>]*>Source heading<\/text>/);
assert.match(recolored, /fill="#CC5500"[^>]*>Source caption<\/text>/);
motionText.textOverride = "Motion <&>";
const overridden = compositionFrameToSvg(renderProject, renderComp, 0);
assert.ok(!overridden.includes("Source heading") && !overridden.includes("Source caption"));
assert.match(overridden, /font-size="36"[^>]*fill="#CC5500"[^>]*>Motion &lt;&amp;&gt;<\/text>/,
  "an explicit Motion text override replaces styled source runs and remains escaped");
assert.equal(designFrameToSvg(renderProject.design, renderFrame.id), sourceSvg,
  "Motion overrides never mutate source Design artwork");
console.log("Design/Motion SVG: static children, nested transforms, frame clipping, fit-scaled text and override precedence");

// Explicitly disabling animation retains an unlinked track. Grouping keeps
// descendants linked to the same composition and preserves active overrides.
const linkedProject = {
  ...renderProject,
  compositions: [{ ...renderComp, layers: renderComp.layers.map(layer => layer.id !== motionText.id ? layer : {
    ...layer, properties: [{ property: "x", keyframes: [
      { id: "retained-keyframe", time: 0, value: 500, interpolation: "linear" },
    ] }],
  }) }],
};
const linkedTrack = linkedProject.compositions[0].layers.find(layer => layer.id === motionText.id);
for (const [reason, patch] of [
  ["static", { motionEnabled: false }],
  ["grouped", { parentId: renderGroup.id }],
]) {
  const reconciled = syncProject({ ...linkedProject, design: {
    ...linkedProject.design,
    layers: linkedProject.design.layers.map(layer => layer.id === styledText.id ? { ...layer, ...patch } : layer),
  } });
  const composition = reconciled.compositions[0];
  const retained = composition.layers.find(layer => layer.id === linkedTrack.id);
  assert.ok(retained, `${reason} sources retain their original Motion track ID`);
  assert.equal(retained.sourceLayerId, linkedTrack.sourceLayerId);
  assert.equal(retained.orphaned, reason === "static", `${reason} sources follow the explicit animation-link contract`);
  assert.deepEqual(retained.properties, linkedTrack.properties, `${reason} sources retain every keyframe`);
  const output = compositionFrameToSvg(reconciled, composition, 0);
  assert.match(output, /data-layer-id="styled-text"/, `${reason} live sources remain visible`);
  if (reason === "static") {
    assert.ok(output.includes("Source heading") && !output.includes("Motion &lt;&amp;&gt;"),
      "explicitly static sources use Design content instead of unlinked animation overrides");
  } else {
    assert.ok(output.includes("Motion &lt;&amp;&gt;") && !output.includes("Source heading"),
      "grouped descendants keep their active Motion text override");
    assert.match(output, /data-layer-id="styled-text"[^>]*transform="matrix\(1 0 0 1 500 60\)"/,
      "the grouped track still supplies its animated local transform inside the group");
    assert.match(output, /fill="#CC5500"[^>]*>Motion &lt;&amp;&gt;<\/text>/,
      "the grouped track still supplies its Motion fill override");
  }
  const relinked = syncProject({ ...reconciled, design: linkedProject.design });
  const restoredTrack = relinked.compositions[0].layers.find(layer => layer.id === linkedTrack.id);
  assert.equal(restoredTrack.orphaned, false);
  assert.deepEqual(restoredTrack.properties, linkedTrack.properties);
  assert.ok(compositionFrameToSvg(relinked, relinked.compositions[0], 0).includes("Motion &lt;&amp;&gt;"),
    "restoring the linked source restores its animation overrides");
}
console.log("Motion hierarchy: static sources retain orphan tracks; grouped sources retain active IDs, keyframes, transforms and appearance overrides");
