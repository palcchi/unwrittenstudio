// Use the installed Playwright runtime, with optional host runtime overrides.
const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const path = require("node:path");
const fs = require("node:fs");
const artifacts = path.join(require("node:os").tmpdir(), "unwritten-pages-qa");
fs.mkdirSync(artifacts, { recursive: true });
const assert = require("node:assert/strict");
// HashRouter keeps both the editor path and its query inside the fragment.
const appRoute = (url) =>
  new URL(new URL(url).hash.slice(1) || "/", "https://routes.invalid");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: ["--disable-dev-shm-usage"],
  });
  const p = await b.newPage({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const f = (n) => p.getByLabel(n, { exact: true });
  const saved = () =>
    p.evaluate(() =>
      JSON.parse(localStorage.getItem("unwritten.projects.v2")).projects.find(
        (p) => p.name === "Untitled project",
      ),
    );
  const draw = async (key, x, y, w, h) => {
    await p.keyboard.press(key);
    const c = await f("Design canvas").boundingBox();
    await p.mouse.move(c.x + x, c.y + y);
    await p.mouse.down();
    await p.mouse.move(c.x + x + w, c.y + y + h, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(80);
  };
  try {
    await p.goto(process.env.URL || "http://localhost:8081");
    const hostingPath = new URL(p.url()).pathname;
    await f("New project").click();
    await f("Design canvas").waitFor();
    assert.equal((await saved()).design.layers.length, 0);
    assert.equal(
      appRoute(p.url()).pathname,
      `/project/${(await saved()).id}/design`,
    );
    assert.equal(new URL(p.url()).pathname, hostingPath);
    await draw("f", 80, 100, 300, 220);
    await draw("f", 460, 100, 300, 220);
    let project = await saved();
    let frames = project.design.layers.filter((l) => l.type === "frame");
    assert.equal(frames.length, 2);
    assert.equal(frames[0].parentId, null);
    assert.equal(frames[1].parentId, null);
    assert.equal(await f("Frame 1 canvas").count(), 1);
    assert.equal(await f("Frame 2 canvas").count(), 1);
    await f("Select layer Frame 1").click();
    const pos2 = await f("Frame 2 canvas").boundingBox();
    await f("Select layer Frame 2").click();
    assert.deepEqual(await f("Frame 2 canvas").boundingBox(), pos2);
    console.log("two frames share one page and selection never changes camera");
    await draw("r", 105, 130, 120, 70);
    project = await saved();
    let rect = project.design.layers.find((l) => l.type === "rectangle");
    assert.equal(rect.parentId, frames[0].id);
    const local = { x: rect.x, y: rect.y };
    const before = await f("Canvas layer Rectangle 1").boundingBox();
    await f("Select layer Frame 1").click();
    const title = await f("Select frame Frame 1").boundingBox();
    await p.mouse.move(title.x + 10, title.y + 5);
    await p.mouse.down();
    await p.mouse.move(title.x + 50, title.y + 25, { steps: 8 });
    await p.mouse.up();
    project = await saved();
    rect = project.design.layers.find((l) => l.id === rect.id);
    assert.equal(rect.x, local.x);
    assert.equal(rect.y, local.y);
    const after = await f("Canvas layer Rectangle 1").boundingBox();
    assert.ok(Math.abs(after.x - before.x - 40) < 1);
    assert.ok(Math.abs(after.y - before.y - 20) < 1);
    await p.keyboard.press("Control+z");
    const undo = await f("Canvas layer Rectangle 1").boundingBox();
    assert.ok(Math.abs(undo.x - before.x) < 1);
    console.log(
      "frame drag carries children, local coordinates stable, undo restores",
    );
    await f("New page").click();
    assert.equal(await f("Frame 1 canvas").count(), 0);
    assert.equal((await saved()).design.pages.length, 2);
    await f("Open page Page 2").dblclick();
    await f("Rename page").fill("Motion studies");
    await f("Rename page").press("Enter");
    await draw("r", 200, 200, 120, 80);
    project = await saved();
    let loose = project.design.layers.find(
      (l) => l.type === "rectangle" && l.parentId === null,
    );
    assert.ok(loose);
    assert.equal(loose.pageId, project.design.pages[1].id);
    await f("Open page Page 1").click();
    assert.equal(await f("Frame 1 canvas").count(), 1);
    assert.equal(await f("Frame 2 canvas").count(), 1);
    assert.deepEqual(await f("Frame 2 canvas").boundingBox(), pos2);
    await f("Collapse Frame 1").click();
    assert.equal(await f("Select layer Rectangle 1").count(), 0);
    await f("Expand Frame 1").click();
    await f("Select layer Rectangle 1").dblclick();
    await f("Rename layer").fill("Card");
    await f("Rename layer").press("Enter");
    await f("Find layers").click();
    await f("Search layers").fill("Card");
    await f("Select layer Card").waitFor();
    assert.equal(await f("Select layer Frame 2").count(), 0);
    await f("Find layers").click();
    console.log(
      "separate pages, rename, loose object membership, per-page view and layer tree search",
    );
    await f("Select layer Frame 2").click();
    await p.keyboard.press("Shift+2");
    const fitted = await f("Frame 2 canvas").boundingBox();
    assert.ok(fitted.width > pos2.width);
    await p.keyboard.press("Shift+1");
    const all1 = await f("Frame 1 canvas").boundingBox(),
      all2 = await f("Frame 2 canvas").boundingBox();
    assert.ok(all1.x > 230 && all2.x + all2.width < 1165);
    await f("Select layer Card").click();
    await p.screenshot({ path: path.join(artifacts, "pages-desktop.png") });
    await p.getByRole("button", { name: "File", exact: true }).click();
    await p.getByRole("menuitem", { name: "Export frame…" }).click();
    await Promise.all([
      p.waitForEvent("download"),
      p.getByRole("button", { name: "SVG", exact: true }).click(),
    ]);
    console.log("fit selection, fit page and frame SVG export");
    await p.getByRole("button", { name: "Close export", exact: true }).click();
    await f("Select layer Frame 1").click();
    await f("Open in Motion").click();
    await f("Back to Design").waitFor();
    assert.equal(appRoute(p.url()).pathname, `/project/${project.id}/motion`);
    assert.equal(appRoute(p.url()).searchParams.get("frame"), frames[0].id);
    const motionUrl = p.url();
    await p.reload();
    await f("Back to Design").waitFor();
    assert.equal(p.url(), motionUrl);
    assert.equal(new URL(p.url()).pathname, hostingPath);
    await f("Back to Design").click();
    await f("Frame 2 canvas").waitFor();
    assert.equal((await saved()).compositions.length, 1);
    assert.equal((await saved()).compositions[0].sourceFrameId, frames[0].id);
    await f("Open page Motion studies").click();
    await p.waitForURL(
      (url) => appRoute(url).searchParams.get("page") === project.design.pages[1].id,
    );
    await p.reload();
    await f("Open page Motion studies").waitFor();
    assert.equal(await f("Frame 1 canvas").count(), 0);
    console.log("hash routes preserve frame, project and active page on editor reloads");
    await f("Design canvas").click({ position: { x: 2, y: 2 } });
    await f("Canvas color hex").fill("#ececf2");
    await f("Canvas color hex").blur();
    assert.equal((await saved()).design.pages[1].background, "#ececf2");
    assert.equal((await saved()).design.pages[0].background, "#F5F5F5");
    await p.keyboard.press("Control+z");
    assert.equal((await saved()).design.pages[1].background, "#F5F5F5");
    await p.keyboard.press("Control+y");
    assert.equal((await saved()).design.pages[1].background, "#ececf2");
    await f("New page").click();
    assert.equal((await saved()).design.pages.length, 3);
    await p.waitForTimeout(150);
    await p.keyboard.press("Control+z");
    await p.waitForTimeout(100);
    assert.equal((await saved()).design.pages.length, 2);
    await f("Open page Page 1").click();
    await f("Select layer Card").click();
    await p.keyboard.press("Control+c");
    await f("Open page Motion studies").click();
    await p.keyboard.press("Control+v");
    project = await saved();
    let pasted = project.design.layers.find((l) => l.name === "Card copy");
    assert.equal(pasted.pageId, project.design.pages[1].id);
    assert.equal(pasted.parentId, null);
    await f("Open page Page 1").click();
    await f("Hide Frame 1").click();
    assert.equal(await f("Frame 1 canvas").count(), 0);
    assert.equal(await f("Canvas layer Card").count(), 0);
    await f("Show Frame 1").click();
    await f("Lock Frame 1").click();
    await f("Select layer Card").click();
    assert.equal(await f("Resize se Card").count(), 0);
    await f("Unlock Frame 1").click();
    const handle = await f("Resize se Card").boundingBox();
    await p.mouse.move(handle.x + 3, handle.y + 3);
    await p.mouse.down();
    await p.mouse.move(handle.x + 33, handle.y + 23, { steps: 6 });
    await p.mouse.up();
    assert.ok(
      (await saved()).design.layers.find((l) => l.name === "Card").width > 120,
    );
    await p.keyboard.press("Control+z");
    assert.equal(
      (await saved()).design.layers.find((l) => l.name === "Card").width,
      120,
    );
    const oldX = (await saved()).design.layers.find((l) => l.name === "Card").x;
    await f("Position X").fill("-");
    assert.equal(
      (await saved()).design.layers.find((l) => l.name === "Card").x,
      oldX,
    );
    await f("Position X").fill("-12.5");
    await f("Position X").blur();
    assert.equal(
      (await saved()).design.layers.find((l) => l.name === "Card").x,
      -12.5,
    );
    await p.keyboard.press("Control+z");
    assert.equal(
      (await saved()).design.layers.find((l) => l.name === "Card").x,
      oldX,
    );
    console.log(
      "page-specific color history, undo page creation, paste across pages, inherited visibility/locking, resize and numeric input safety",
    );

    const missingProjectUrl = new URL(p.url());
    missingProjectUrl.hash = "/project/not-in-storage/design?frame=missing";
    await p.goto(missingProjectUrl.href);
    await f("New project").waitFor();
    await p.waitForURL((url) => appRoute(url).pathname === "/");
    assert.equal(new URL(p.url()).pathname, hostingPath);
    assert.equal((await saved()).id, project.id);
    console.log("missing project returns home without changing saved data or hosting path");

    assert.deepEqual(errors, []);
    console.log("No browser errors");
  } catch (e) {
    await p.screenshot({ path: path.join(artifacts, "pages-fail.png") });
    console.log((await p.locator("body").innerText()).slice(-2000));
    throw e;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
