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
  const url = process.env.URL || 'http://localhost:8081';
  const stored = async () => page.evaluate(() => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects);
  const home = async () => { await page.goto(url); await page.getByRole('heading', { name: 'Make something remarkable.' }).waitFor(); };
  try {
    await home();
    const logo = await page.request.get(new URL('brand/mark.svg', page.url()).href);
    assert.equal(logo.status(), 200);
    assert.ok((await logo.text()).includes('viewBox="0 0 48 48"'));
    assert.equal(await page.getByText('Atlas / Terra').count(), 0, 'old Atlas feature is removed from home');
    const samples = [
      ['Forma — Brand Identity', 'brand'],
      ['Sora — UI Components', 'components'],
      ['Kinetic — Motion Study', 'motion'],
    ];
    await page.screenshot({ path: path.join(artifacts, 'portfolio-home-empty.png'), fullPage: true });
    for (const [name, kind] of samples) {
      await page.getByRole('button', { name: `Open ${name} sample project` }).click();
      await page.getByLabel('Design canvas', { exact: true }).waitFor();
      const project = (await stored()).find(p => p.name === name);
      assert.ok(project, `${name} creates a persisted editable project`);
      assert.equal(project.design.layers.filter(l => l.type === 'frame' && !l.parentId).length, 3, `${kind}: three artboards`);
      assert.equal(project.compositions.length, 3, `${kind}: each frame has a composition`);
      assert.ok(project.design.layers.filter(l => l.type === 'text').length >= 4, `${kind}: real editable typography`);
      if (kind === 'components') {
        assert.ok(project.design.layers.some(l => l.component?.kind === 'main'), 'real component main');
        assert.ok(project.design.layers.some(l => l.component?.kind === 'instance'), 'real editable component instance');
      }
      if (kind === 'motion') {
        assert.ok(project.compositions.some(c => c.layers.some(l => l.properties.some(p => p.keyframes.length >= 3))), 'real timeline animation');
        assert.ok(project.compositions.some(c => c.layers.some(l => l.effects?.shadow)), 'live motion effects');
      }
      await page.screenshot({ path: path.join(artifacts, `portfolio-${kind}-design.png`) });
      await home();
      assert.equal(await page.getByRole('button', { name: `Open ${name} sample project` }).count(), 1);
    }
    await page.screenshot({ path: path.join(artifacts, 'portfolio-home.png'), fullPage: true });
    await page.getByRole('button', { name: 'Open Kinetic — Motion Study sample project' }).click();
    await page.getByLabel('Design canvas', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Share project' }).click();
    await page.getByRole('dialog', { name: 'Share project' }).waitFor();
    assert.ok((await page.getByRole('dialog').innerText()).includes('not a live editing session'));
    await page.getByRole('button', { name: 'Close sharing dialog' }).click();
    await page.getByRole('tab', { name: 'Open in Motion', exact: true }).click();
    await page.getByLabel('Motion canvas', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(artifacts, 'portfolio-motion.png') });
    await page.getByRole('tab', { name: 'Effects', exact: true }).click();
    await page.getByRole('button', { name: 'Apply Soft shadow effects' }).click();
    await page.getByLabel('Effect blur').fill('5');
    const updated = (await stored()).find(p => p.name === 'Kinetic — Motion Study');
    assert.ok(updated.compositions.some(c => c.layers.some(l => l.effects?.blur === 5)));
    await page.screenshot({ path: path.join(artifacts, 'portfolio-motion-effects.png') });
    assert.deepEqual(errors, []);
    console.log('Three opt-in portfolio templates: brand, editable components/instances, keyframed motion, persisted cards and effects');
  } catch (error) {
    await page.screenshot({ path: path.join(artifacts, 'portfolio-failure.png') }).catch(() => {});
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
