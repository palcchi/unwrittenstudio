// UI integration checks use real pointer/keyboard gestures and inspect the
// saved document. No editor state or keyframes are injected into the app.
/* global document */ // Playwright callbacks below execute in Chromium.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const artifacts = path.join(require('node:os').tmpdir(), 'unwritten-pages-qa');
fs.mkdirSync(artifacts, { recursive: true });
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6, `${message}: expected ${expected}, got ${actual}`);

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH, headless: true,
    args: ['--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const label = name => page.getByLabel(name, { exact: true });
  const timeline = () => label('Timeline tracks');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('unwritten.projects.v2')).projects.find(project => project.name === 'Untitled project'));
  let sourceId;
  const sourceLayer = project => project.design.layers.find(layer => layer.id === sourceId);
  const motionLayer = project => project.compositions.flatMap(composition => composition.layers).find(layer => layer.sourceLayerId === sourceId);
  const keys = (project, property = 'x') => motionLayer(project)?.properties.find(track => track.property === property)?.keyframes ?? [];
  async function waitProject(predicate, message) {
    const deadline = Date.now() + 10000;
    let project;
    do {
      project = await saved();
      if (predicate(project)) return project;
      await page.waitForTimeout(40);
    } while (Date.now() < deadline);
    throw new Error(`Saved document did not reach expected state: ${message}`);
  }
  async function draw(tool, x, y, width, height) {
    await page.keyboard.press(tool);
    const canvas = await label('Design canvas').boundingBox();
    assert.ok(canvas);
    await page.mouse.move(canvas.x + x, canvas.y + y);
    await page.mouse.down();
    await page.mouse.move(canvas.x + x + width, canvas.y + y + height, { steps: 10 });
    await page.mouse.up();
  }
  async function edit(name, value) {
    await label(name).fill(String(value));
    await label(name).press('Tab');
  }
  async function seek(seconds) {
    const ruler = label('Scrub timeline');
    const box = await ruler.boundingBox();
    const duration = Number(await ruler.getAttribute('aria-valuemax'));
    assert.ok(box);
    const x = box.x + 12 + (box.width - 24) * seconds / duration;
    await page.mouse.click(x, box.y + box.height / 2);
    await page.waitForFunction(expected => {
      const slider = document.querySelector('[aria-label="Scrub timeline"]');
      return slider && Math.abs(Number(slider.getAttribute('aria-valuenow')) - expected) < 1e-6;
    }, seconds);
  }
  const marker = id => timeline().locator(`[data-keyframe-id="${id}"]`);
  async function dragKey(id, seconds, cancel = false) {
    const key = marker(id);
    await key.scrollIntoViewIfNeeded();
    const box = await key.boundingBox();
    const ruler = await label('Scrub timeline').boundingBox();
    const duration = Number(await label('Scrub timeline').getAttribute('aria-valuemax'));
    assert.ok(box && ruler);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + (ruler.width - 24) * seconds / duration, box.y + box.height / 2, { steps: 16 });
    if (cancel) await page.keyboard.press(cancel === 'undo' ? 'ControlOrMeta+z' : 'Escape');
    await page.mouse.up();
  }
  async function selectPair(ids) {
    await marker(ids[0]).click();
    await marker(ids[1]).click({ modifiers: ['Shift'] });
    assert.equal(await label('Selected keyframe count').innerText(), '2 selected');
  }
  async function undo() { await label('Undo').click(); }
  async function redo() { await label('Redo').click(); }

  try {
    await page.goto(process.env.URL || 'http://localhost:8081');
    await label('New project').click();
    await label('Design canvas').waitFor();
    await draw('f', 70, 90, 540, 350);
    await waitProject(project => project.design.layers.some(layer => layer.type === 'frame'), 'frame created');
    await draw('r', 120, 140, 120, 80);
    let project = await waitProject(project => project.design.layers.some(layer => layer.type === 'rectangle'), 'rectangle created');
    const originalSource = project.design.layers.find(layer => layer.type === 'rectangle');
    sourceId = originalSource.id;
    assert.ok(originalSource.parentId, 'rectangle belongs to its source frame');
    await draw('r', 310, 150, 100, 70);
    project = await waitProject(project => project.design.layers.filter(layer => layer.type === 'rectangle').length === 2, 'second source layer created');
    const otherSource = project.design.layers.find(layer => layer.type === 'rectangle' && layer.id !== sourceId);
    await label(`Select layer ${originalSource.name}`).click();
    await edit('Position X', 72);
    await waitProject(project => sourceLayer(project).x === 72, 'Design edit saved');
    await label('Open in Motion').click();
    await label('Motion canvas').waitFor();
    // The source frame was drawn inside the Design viewport. Sharing the
    // camera may crop its top when Motion opens its timeline, but some of the
    // frame must remain in view without fitting or changing that camera.
    await page.waitForFunction(() => {
      const viewport = document.querySelector('[aria-label="Motion canvas"]')?.getBoundingClientRect();
      const frame = document.querySelector('[aria-label="Motion canvas"] [data-frame-id][data-active-frame="true"]')?.getBoundingClientRect();
      return viewport && frame && frame.width > 0 && frame.height > 0
        && frame.right > viewport.left && frame.left < viewport.right
        && frame.bottom > viewport.top && frame.top < viewport.bottom;
    }, undefined, { timeout: 5000 });
    await label('Go to start').click();
    await edit('Position X at playhead', 93);
    project = await waitProject(project => motionLayer(project)?.baseValues?.x === 93, 'static Motion value saved');
    assert.equal(motionLayer(project).properties.length, 0, 'ordinary static edits create no tracks');
    assert.equal(await label('Add keyframe for Position X').getAttribute('data-property-state'), 'static');
    assert.equal(sourceLayer(project).x, 72, 'Motion static values do not overwrite the Design source');

    await label('Back to Design').click();
    await label('Design canvas').waitFor();
    await undo();
    project = await waitProject(project => motionLayer(project)?.baseValues?.x === undefined, 'undo Motion edit from Design');
    assert.equal(sourceLayer(project).x, 72);
    await undo();
    await waitProject(project => sourceLayer(project).x === originalSource.x, 'undo earlier Design edit');
    await redo();
    await waitProject(project => sourceLayer(project).x === 72, 'redo Design edit');
    await redo();
    await waitProject(project => motionLayer(project)?.baseValues?.x === 93, 'redo Motion edit from Design');
    await label('Open in Motion').click();
    await label('Motion canvas').waitFor();
    console.log('shared history survives Design/Motion switches, preserves source artwork and static overrides');

    await label('Go to start').click();
    await label('Add keyframe for Position X').click();
    project = await waitProject(project => keys(project).length === 1, 'explicit first keyframe');
    const firstKeyId = keys(project)[0].id;
    assert.equal(await label('Remove keyframe for Position X').getAttribute('data-property-state'), 'keyed');
    await seek(1);
    assert.equal(await label('Add keyframe for Position X').getAttribute('data-property-state'), 'animated');
    await edit('Position X at playhead', 193);
    project = await waitProject(project => keys(project).length === 2, 'animated property records a new timed value');
    const originalKeys = keys(project);
    assert.equal(originalKeys[0].id, firstKeyId);
    assert.deepEqual(originalKeys.map(key => key.time), [0, 1]);
    assert.deepEqual(originalKeys.map(key => key.value), [93, 193]);
    await edit('Position X at playhead', 203);
    project = await waitProject(project => keys(project)[1]?.value === 203, 'editing an existing keyframe');
    assert.equal(keys(project)[1].id, originalKeys[1].id, 'same-frame editing preserves the keyframe ID');
    await undo();
    await waitProject(project => keys(project)[1]?.value === 193, 'one undo restores a complete numeric edit');

    // The shared Design selection takes precedence over old Motion key refs.
    await marker(firstKeyId).click();
    await label('Back to Design').click();
    await label('Design canvas').waitFor();
    await label(`Select layer ${otherSource.name}`).click();
    await label('Open in Motion').click();
    await label('Motion canvas').waitFor();
    assert.equal(await label(`Select ${otherSource.name} in preview`).getAttribute('data-selected'), 'true');
    close(Number(await label('Position X at playhead').inputValue()), otherSource.x, 'inspector follows the newly selected Design source');
    assert.equal(await label('Selected keyframe count').count(), 0, 'selecting a different Design layer clears old Motion key selection');
    await timeline().focus();
    await page.keyboard.press('Delete');
    assert.deepEqual(keys(await saved()), originalKeys, 'Delete cannot act on keys from the previously selected source');
    await label('Back to Design').click();
    await label('Design canvas').waitFor();
    await label(`Select layer ${originalSource.name}`).click();
    await label('Open in Motion').click();
    await label('Motion canvas').waitFor();

    await seek(0.5);
    await label('Play').click();
    await label('Position X at playhead').focus();
    await label('Play').waitFor();
    const pausedAt = await label('Current time').innerText();
    await page.waitForTimeout(120);
    assert.equal(await label('Current time').innerText(), pausedAt, 'numeric editing pauses playback before any timed changes');
    await label('Position X at playhead').press('Tab');
    assert.deepEqual(keys(await saved()), originalKeys, 'focusing a property does not create animation');

    await label('Auto-key off').click();
    await seek(1.5);
    await edit('Position Y at playhead', 150);
    project = await waitProject(project => keys(project, 'y').length === 1, 'auto-key creates an explicit new property track');
    close(keys(project, 'y')[0].time, 1.5, 'auto-key time');
    assert.equal(keys(project, 'y')[0].value, 150);
    await label('Auto-key on').click();
    await undo();
    await waitProject(project => keys(project, 'y').length === 0, 'undo removes auto-key edit');
    console.log('static/manual/auto-key states, stable IDs, shared source selection, pause-before-edit and one-step numeric undo');

    const ids = originalKeys.map(key => key.id);
    await selectPair(ids);
    await dragKey(ids[0], 0.5);
    project = await waitProject(project => Math.abs(keys(project)[0].time - 0.5) < 1e-6, 'group drag committed');
    assert.deepEqual(keys(project).map(key => key.id), ids);
    close(keys(project)[1].time, 1.5, 'group spacing preserved');
    await undo();
    await waitProject(project => keys(project)[0].time === 0 && keys(project)[1].time === 1, 'one undo restores the entire drag');
    await dragKey(ids[0], 0.7, true);
    project = await waitProject(project => keys(project)[0].time === 0 && keys(project)[1].time === 1, 'Escape cancels a keyframe drag');
    assert.deepEqual(keys(project), originalKeys);
    await redo();
    await waitProject(project => Math.abs(keys(project)[0].time - 0.5) < 1e-6, 'cancel preserves prior redo');
    await undo();
    await waitProject(project => keys(project)[0].time === 0 && keys(project)[1].time === 1, 'return to initial keys');
    await dragKey(ids[0], 0.6, 'undo');
    await waitProject(project => keys(project)[0].time === 0 && keys(project)[1].time === 1, 'Ctrl/Cmd+Z during drag cancels its live preview');

    // Empty-lane marquee selects both keys without changing their timing.
    const lane = label(`Timeline lane ${originalSource.name} Position X`);
    const laneBox = await lane.boundingBox(), lastBox = await marker(ids[1]).boundingBox();
    assert.ok(laneBox && lastBox);
    await page.mouse.move(laneBox.x + 1, laneBox.y + 2);
    await page.mouse.down();
    await page.mouse.move(lastBox.x + lastBox.width + 3, laneBox.y + laneBox.height - 2, { steps: 10 });
    await page.mouse.up();
    assert.equal(await label('Selected keyframe count').innerText(), '2 selected');
    await page.keyboard.press('Alt+ArrowRight');
    project = await waitProject(project => keys(project)[0].time > 0, 'timeline keyboard nudge');
    close(keys(project)[0].time, 1 / 30, 'one-frame nudge');
    close(keys(project)[1].time - keys(project)[0].time, 1, 'keyboard nudge preserves relative timing');
    await undo();
    await waitProject(project => keys(project)[0].time === 0, 'undo timeline nudge');
    await timeline().focus();
    await page.keyboard.press('ControlOrMeta+c');
    await seek(2);
    await page.keyboard.press('ControlOrMeta+v');
    project = await waitProject(project => keys(project).length === 4, 'paste selected keys at playhead');
    assert.deepEqual(keys(project).map(key => key.time), [0, 1, 2, 3]);
    assert.deepEqual(keys(project).map(key => key.value), [93, 193, 93, 193]);
    const pastedIds = keys(project).slice(2).map(key => key.id);
    assert.ok(pastedIds.every(id => !ids.includes(id)), 'pasted keyframes have new IDs');
    await page.keyboard.press('Delete');
    project = await waitProject(project => keys(project).length === 2, 'Delete removes only the pasted selection');
    assert.deepEqual(keys(project).map(key => key.id), ids);
    await undo();
    project = await waitProject(project => keys(project).length === 4, 'undo keyframe deletion');
    assert.deepEqual(keys(project).slice(2).map(key => key.id), pastedIds);
    await undo();
    await waitProject(project => keys(project).length === 2, 'undo paste');
    await page.screenshot({ path: path.join(artifacts, 'workflows-timeline.png') });
    console.log('timeline Shift/marquee selection, group drag, Escape/redo, one-step undo, nudge, copy/paste and delete');

    await marker(firstKeyId).click();
    if (!await label('Segment easing').isVisible()) await page.getByRole('button', { name: 'Animation curve', exact: true }).click();
    await label('Segment easing').selectOption('linear');
    await waitProject(project => keys(project)[0].interpolation === 'linear', 'linear segment selected');
    const linearGraph = await label('Value graph for x').locator('[data-curve="value"]').getAttribute('points');
    await label('Segment easing').selectOption('bezier');
    await label('Curve preset').selectOption('Back Out');
    project = await waitProject(project => keys(project)[0].bezier?.y1 === 1.56, 'curve preset changes document easing');
    assert.equal(keys(project)[0].id, firstKeyId);
    const curvedGraph = await label('Value graph for x').locator('[data-curve="value"]').getAttribute('points');
    assert.notEqual(curvedGraph, linearGraph, 'the value graph reflects the actual evaluated easing');
    await label('Curve preset').selectOption('Ease In Out');
    project = await waitProject(project => keys(project)[0].bezier?.x1 === 0.42 && keys(project)[0].bezier?.y1 === 0, 'prepare editable curve');
    const beforeCurve = keys(project)[0];
    async function dragHandle(cancel) {
      const handle = label('Start easing handle');
      await handle.scrollIntoViewIfNeeded();
      const box = await handle.boundingBox();
      assert.ok(box);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 24, box.y + box.height / 2 - 18, { steps: 14 });
      if (cancel) await page.keyboard.press('Escape');
      await page.mouse.up();
    }
    await dragHandle(false);
    project = await waitProject(project => Math.abs(keys(project)[0].bezier.x1 - beforeCurve.bezier.x1) > 0.01, 'Bezier handle drag committed');
    const afterCurve = keys(project)[0];
    assert.ok(afterCurve.bezier.y1 > beforeCurve.bezier.y1);
    await undo();
    project = await waitProject(project => Math.abs(keys(project)[0].bezier.x1 - beforeCurve.bezier.x1) < 1e-9, 'one undo restores whole curve drag');
    assert.deepEqual(keys(project)[0], beforeCurve);
    await dragHandle(true);
    project = await waitProject(project => Math.abs(keys(project)[0].bezier.x1 - beforeCurve.bezier.x1) < 1e-9, 'Escape cancels live curve changes');
    assert.deepEqual(keys(project)[0], beforeCurve);
    await redo();
    project = await waitProject(project => Math.abs(keys(project)[0].bezier.x1 - afterCurve.bezier.x1) < 1e-9, 'curve cancellation preserves redo');
    assert.deepEqual(keys(project)[0], afterCurve);
    await label('Bezier x1').fill('0.32');
    await label('Bezier x1').press('Enter');
    await waitProject(project => keys(project)[0].bezier.x1 === 0.32, 'numeric curve control');
    await undo();
    project = await waitProject(project => Math.abs(keys(project)[0].bezier.x1 - afterCurve.bezier.x1) < 1e-9, 'one undo restores numeric curve edit');
    assert.deepEqual(keys(project)[0], afterCurve);
    await page.screenshot({ path: path.join(artifacts, 'workflows-curve.png') });
    console.log('interactive evaluated graph, presets, handle and numeric editing, one-step undo and Escape cancellation');

    await seek(0.5);
    const frozenValue = Number(await label('Position X at playhead').inputValue());
    await label('Make property static').click();
    project = await waitProject(project => keys(project).length === 0, 'make animated property static');
    assert.ok(Math.abs(motionLayer(project).baseValues.x - frozenValue) < 0.011, 'make static freezes the evaluated playhead value');
    await undo();
    project = await waitProject(project => keys(project).length === 2, 'undo make static restores tracks');
    assert.deepEqual(keys(project)[0], afterCurve);
    await label('Loop on').click();
    await label('Go to end').click();
    await label('Previous frame').click();
    await label('Play').click();
    const duration = project.compositions[0].duration;
    await page.waitForFunction(expected => {
      const ruler = document.querySelector('[aria-label="Scrub timeline"]');
      return ruler && Math.abs(Number(ruler.getAttribute('aria-valuenow')) - expected) < 1e-6 && !!document.querySelector('[aria-label="Play"]');
    }, duration);
    assert.equal(await label('Pause').count(), 0, 'Loop off stops playback at the frame end');
    console.log('make-static freezes the evaluated value with undo; Loop off stops at the end');

    const beforeReload = motionLayer(await saved());
    await page.reload();
    await label('Motion canvas').waitFor();
    assert.deepEqual(motionLayer(await saved()), beforeReload, 'saved keyframes and custom curves survive reload');
    assert.deepEqual(errors, [], 'no browser runtime or console errors');
    console.log(`Animation workflow screenshots: ${artifacts}`);
  } catch (error) {
    await page.screenshot({ path: path.join(artifacts, 'workflows-failure.png'), fullPage: true }).catch(() => {});
    const diagnostics = await page.evaluate(() => {
      const describe = element => {
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        const style = document.defaultView.getComputedStyle(element);
        return {
          tag: element.tagName, id: element.id, label: element.getAttribute('aria-label'), role: element.getAttribute('role'),
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left },
          data: Object.fromEntries([...element.attributes].filter(attribute => attribute.name.startsWith('data-')).map(attribute => [attribute.name, attribute.value])),
          style: { display: style.display, visibility: style.visibility, transform: style.transform, transformOrigin: style.transformOrigin,
            position: style.position, overflow: style.overflow, opacity: style.opacity, width: style.width, height: style.height },
        };
      };
      const select = selector => describe(document.querySelector(selector));
      return {
        url: document.URL,
        viewport: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight },
        project: JSON.parse(localStorage.getItem('unwritten.projects.v2'))?.projects.find(project => project.name === 'Untitled project'),
        root: select('#root'), motionCanvas: select('[aria-label="Motion canvas"]'), motionWorld: select('[data-motion-world]'),
        designCanvas: select('[aria-label="Design canvas"]'),
        frames: [...document.querySelectorAll('[aria-label="Motion canvas"] [data-frame-id]')].map(describe),
        selectedLayers: [...document.querySelectorAll('[data-source-layer-id][data-selected="true"]')].map(describe),
        activeElement: describe(document.activeElement),
      };
    }).catch(diagnosticError => ({ diagnosticError: diagnosticError.message }));
    fs.writeFileSync(path.join(artifacts, 'workflows-failure.json'), JSON.stringify({ failure: error.message, ...diagnostics }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
