const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const artifacts = path.join(require('node:os').tmpdir(), 'unwritten-pages-qa');
fs.mkdirSync(artifacts, { recursive: true });
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ['--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(process.env.URL || 'http://localhost:8081');
    await page.getByRole('heading', { name: 'Make something remarkable.' }).waitFor();

    const logo = await page.request.get(new URL('brand/mark.svg', page.url()).href);
    assert.equal(logo.status(), 200, 'brand symbol is available as a standalone SVG asset');
    assert.ok((await logo.text()).includes('viewBox="0 0 48 48"'));
    await page.screenshot({ path: path.join(artifacts, 'portfolio-home-empty.png'), fullPage: true });
    await page.getByRole('button', { name: /Explore sample project/ }).click();
    await page.getByLabel('Design canvas', { exact: true }).waitFor();
    const data = await page.evaluate(() => JSON.parse(localStorage.getItem('unwritten.projects.v2')));
    const example = data.projects.find(project => project.name === 'Atelier — Creative portfolio');
    assert.ok(example, 'sample project is saved to the same local project store');
    assert.ok(example.design.layers.filter(layer => layer.type === 'frame').length >= 2, 'sample opens multiple designed frames');
    assert.ok(example.compositions.length >= 2, 'sample contains editable motion compositions');

    await page.getByRole('button', { name: 'Share project' }).click();
    await page.getByRole('dialog', { name: 'Share project' }).waitFor();
    assert.ok((await page.getByRole('dialog').innerText()).includes('not a live editing session'));
    await page.getByRole('button', { name: 'Close sharing dialog' }).click();
    await page.screenshot({ path: path.join(artifacts, 'portfolio-design.png') });
    await page.getByRole('tab', { name: 'Open in Motion', exact: true }).click();
    await page.getByLabel('Motion canvas', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(artifacts, 'portfolio-motion.png') });
    await page.goto(process.env.URL || 'http://localhost:8081');
    await page.getByRole('button', { name: 'Open Atelier — Creative portfolio' }).waitFor();
    await page.screenshot({ path: path.join(artifacts, 'portfolio-home.png'), fullPage: true });
    await page.getByRole('button', { name: 'Open in editor' }).click();
    await page.getByLabel('Design canvas', { exact: true }).waitFor();
    const atlas = await page.evaluate(() => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects.find(p => p.name === 'Atlas — Terra device concept'));
    assert.ok(atlas, 'Figma reference creates a local project only after the user clicks');
    assert.equal(atlas.design.layers.filter(layer => layer.type === 'image').length, 1, 'Figma image is imported as a single reference layer');
    assert.ok(atlas.design.layers.find(layer => layer.type === 'image').image.src.startsWith('data:image/png;base64,'), 'reference is self-contained in portable backup');
    await page.screenshot({ path: path.join(artifacts, 'portfolio-atlas-figma.png') });
    await page.getByRole('tab', { name: 'Open in Motion', exact: true }).click();

    await page.getByLabel('Motion canvas', { exact: true }).waitFor();
    await page.getByRole('tab', { name: 'Effects', exact: true }).click();
    await page.getByRole('button', { name: 'Apply Soft shadow effects' }).click();
    const effectProject = await page.evaluate(() => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects.find(p => p.name === 'Atlas — Terra device concept'));
    assert.equal(effectProject.compositions[0].layers[0].effects.shadow.blur, 16, 'effects persist on the Motion layer');
    await page.getByLabel('Effect blur').fill('5');
    const effectUpdated = await page.evaluate(() => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects.find(p => p.name === 'Atlas — Terra device concept'));
    assert.equal(effectUpdated.compositions[0].layers[0].effects.blur, 5);
    await page.screenshot({ path: path.join(artifacts, 'portfolio-motion-effects.png') });
    assert.deepEqual(errors, []);
    console.log('Portfolio showcase: homepage, opt-in sample project, editable Design and Motion, and persisted project cards');
  } catch (error) {
    await page.screenshot({ path: path.join(artifacts, 'portfolio-failure.png') }).catch(() => {});
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
