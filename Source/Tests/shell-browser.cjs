// SPDX-License-Identifier: MIT
// The page around the library: desks, rails, menus, sliders, Undo, Find, appearances and window sizes.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('node:path');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' }),
    checks = [];
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
      errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('file:///' + path.resolve(__dirname, '../../index.html').replaceAll('\\', '/'));
    await p.waitForFunction(() => window.libraryShellReady);
    await p.waitForTimeout(1000);
    await p.evaluate(() => examples());

    const tiny = () => p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => !e.closest('svg') && e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12 && parseFloat(getComputedStyle(e).fontSize) > 0).map((e) => e.outerHTML.slice(0, 90)));
    for (const [tab, desk, go] of [['homeTab', 'home', 'addTop'], ['libraryTab', 'library', 'addTop'], ['productionTab', 'production', 'exportTop'], ['referenceTab', 'references', 'boardTop']]) {
      await p.locator('#' + tab).click();
      assert.equal(await p.evaluate(() => workspace), desk);
      assert.equal(await p.locator('#tasks [aria-current=true]').count(), 1);
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#bar .go')].filter((b) => b.checkVisibility()).map((b) => b.id)), [go]);
      assert.deepEqual(await tiny(), [], desk);
    }
    checks.push('Four desks open with readable text and one next step each');

    // No control may be stranded outside the page.
    const lost = await p.evaluate(() => ['folder', 'import', 'fonts', 'examples', 'fontProof', 'compare', 'send', 'resetFilters', 'manageSources', 'libraryHome', 'saveLibrary', 'exportLibrary', 'documentSettings', 'batchDocumentsPDF', 'libraryBrowseBoards', 'contactSheet', 'saveUserTemplate', 'removeBoard', 'groupLayers', 'alignLayers', 'applySize', 'exportLayout', 'exportKit', 'exportDesigns', 'productionVideoTools', 'referenceContact', 'referenceProduction', 'referencePNG', 'openJagoBoard', 'workflowTasksButton'].filter((id) => !document.getElementById(id)?.closest('.rail,.places,.panel,.pill,.menu,.deskBar,.deskStatus,#bar')));
    assert.deepEqual(lost, []);
    checks.push('Every tool has a place in a rail, panel or menu');

    await p.locator('#libraryTab').click();
    await p.locator('#libraryRail [data-type=image]').click();
    assert.ok(await p.evaluate(() => document.querySelectorAll('#grid .card').length > 1));
    assert.equal(await p.locator('#pickPill').isVisible(), false);
    await p.locator('#grid .card').first().locator('.cardPreview').click();
    await p.locator('#grid .card').nth(1).locator('input').click();
    assert.match(await p.locator('#pickCount').innerText(), /^2 selected/);
    assert.ok(await p.locator('#useAsset').isVisible());
    await p.locator('#toolButton').click();
    assert.ok(await p.locator('#documentSettings').isVisible());
    await p.keyboard.press('Escape');
    await p.locator('#filterButton').click();
    await p.locator('#extensionFilter').selectOption('@vector');
    assert.match(await p.locator('#filterButton').textContent(), /· 1/);
    await p.locator('#resetFilters').click();
    await p.keyboard.press('Escape');
    checks.push('Selecting assets brings up what you can do with them; Tools and Filters open');

    await p.evaluate(() => { selected = new Set(state.assets.filter((a) => a.type === 'image').slice(0, 2).map((a) => a.id)); renderLibrary(); });
    await p.locator('#send').click();
    await p.waitForFunction(() => workspace === 'production' && state.layout.layers.length > 1);
    await p.locator('[data-make=layers]').click();
    await p.locator('[data-layer]').first().click();
    await p.locator('[data-make=selection]').click();
    const opacity = () => p.evaluate(() => layer().opacity ?? 1),
      row = p.locator('.slide:has(#layer_opacity)');
    await row.scrollIntoViewIfNeeded();
    const id = await p.evaluate(() => layerId),
      start = await opacity(),
      box = await row.boundingBox();
    await p.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2, { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(200);
    assert.notEqual(await opacity(), start);
    await p.locator('#undo').click();
    assert.equal(await p.evaluate((k) => state.layout.layers.find((l) => l.id === k).opacity ?? 1, id), start);
    checks.push('Production: one slider drag is one Undo step');
    await p.locator('#batchMode').click();
    assert.ok(await p.locator('#batchWidth').isVisible());
    assert.ok(await p.locator('#batchTop').isVisible());
    await p.locator('#canvasMode').click();
    await p.locator('#exportTop').click();
    assert.ok(await p.locator('#exportLayout').isVisible());
    await p.keyboard.press('Escape');
    checks.push('Batch preparation and the export menu open');

    await p.locator('#referenceTab').click();
    await p.locator('#referenceNote').click();
    const count = () => p.evaluate(() => referenceCurrent().items.length);
    assert.equal(await count(), 1);
    await p.locator('#undo').click();
    assert.equal(await count(), 0);
    await p.locator('#redo').click();
    assert.equal(await count(), 1);
    await p.locator('#referenceFocusView').click();
    assert.equal(await p.locator('#boardRail').isVisible(), false);
    await p.locator('#referenceFocusView').click();
    assert.ok(await p.locator('#boardRail').isVisible());
    checks.push('Boards: Undo, Redo and Focus view work from the shared bar');

    await p.keyboard.press('Control+k');
    await p.keyboard.type('night garden');
    await p.waitForTimeout(150);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => workspace + ':' + asset(focus)?.name), 'library:Night garden.svg');
    checks.push('Find opens an asset by name');

    const looks = await p.evaluate(() => {
      const out = {};
      for (const o of document.getElementById('theme').options) {
        JagoLook.choose(document.getElementById('theme'), o.value);
        const lum = (c) => {
            const [r, g, b] = c.match(/[\d.]+/g).map((v) => ((v /= 255), v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          },
          ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05),
          css = (q) => getComputedStyle(document.querySelector(q)),
          card = css('.card').backgroundColor;
        out[o.value] = [ratio(css('.card .name').color, card), ratio(css('.card>small').color, card), ratio(css('#bar').color, css('#bar').backgroundColor), ratio(css('.deskStatus').color, css('#library>main').backgroundColor)];
      }
      JagoLook.choose(document.getElementById('theme'), 'sketch');
      return out;
    });
    for (const [key, values] of Object.entries(looks)) assert.ok(values[0] >= 7 && values.every((v) => v >= 4.5), key + ' ' + values.map((v) => v.toFixed(1)));
    checks.push(Object.keys(looks).length + ' appearances keep readable contrast');

    for (const [width, height] of [[1280, 720], [1024, 768], [760, 900]]) {
      await p.setViewportSize({ width, height });
      for (const [desk, q] of [['home', '#projectHome'], ['library', '#library>main'], ['production', '#production>main'], ['references', '.referenceMain']]) {
        await p.evaluate((d) => setWorkspace(d), desk);
        await p.waitForTimeout(80);
        const r = await p.locator(q).boundingBox();
        assert.ok(r.width > 400 && r.height > 300 && r.y + r.height <= height + 1, `${desk} at ${width}`);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${desk} at ${width}`);
      }
      await p.evaluate(() => JagoBoard.open());
      assert.ok((await p.locator('#referenceArea').boundingBox()).height > 300, 'focused Board at ' + width);
      await p.evaluate(() => setWorkspace('library'));
    }
    checks.push('Every desk and focused Board fit at 1280, 1024 and 760 wide');

    assert.deepEqual(errors, []);
    checks.push('No page errors');
    console.log(JSON.stringify({ ok: true, checks }, null, 1));
  } catch (e) {
    console.log(JSON.stringify({ ok: false, checks }), e.stack.slice(0, 900));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
