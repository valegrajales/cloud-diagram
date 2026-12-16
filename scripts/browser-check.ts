import { chromium, type Page } from 'playwright';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { json, readJson } from '../src/paths.js';
import type { Architecture } from '../src/types.js';

const directory = resolve(process.argv[2] ?? 'output\\pilot-iteration-2');
const evidence = resolve(process.argv[3] ?? join(directory, 'browser-evidence'));
await mkdir(evidence, { recursive: false });
const model = await readJson<Architecture>(join(directory, 'architecture.json'));
let executablePath: string | undefined;
for (const path of ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']) {
  try { await access(path); executablePath = path; break; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
}
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const results: object[] = [], failures: string[] = [];
try {
  for (const [width, height] of [[1440, 900], [1600, 1000], [1920, 1080]]) {
    const context = await browser.newContext({ viewport: { width, height }, offline: true });
    const page = await context.newPage(), requests: string[] = [], errors: string[] = [];
    page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(join(directory, 'index.html')).href);
    await page.evaluate(() => document.fonts.ready);
    assert.ok((await page.locator('#details').textContent())!.includes('directed relationships'), 'Initial explorer has no view summary');
    assert.ok((await page.locator('#details').textContent())!.includes('Responsible owners'), 'Initial explorer has no ownership facts');
    for (const view of model.views) {
      await page.locator(`[data-view="${view.id}"]`).click();
      const actual = await page.locator('#viewport [data-node]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-node')));
      assert.deepEqual(actual, view.nodes);
      const dimensions = await page.evaluate(() => ({
        width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
        diagramWidth: document.querySelector('#viewport')!.getBoundingClientRect().width,
        diagramHeight: document.querySelector('#viewport')!.getBoundingClientRect().height,
        nameFont: (() => { const svg = document.querySelector('#viewport svg') as SVGSVGElement; const r = svg.getBoundingClientRect(); return 18 * Math.min(r.width / svg.viewBox.baseVal.width, r.height / svg.viewBox.baseVal.height); })()
      }));
      assert.ok(dimensions.scrollWidth <= width, `Horizontal overflow ${view.id}/${width}`);
      assert.ok(dimensions.scrollHeight <= height, `Vertical overflow ${view.id}/${height}`);
      await page.screenshot({ path: join(evidence, `${view.id}-${width}x${height}.png`), fullPage: true });
      results.push({ view: view.id, viewport: `${width}x${height}`, ...dimensions, status: 'passed' });
    }
    await page.locator('[data-view="overview"]').click();
    for (const extension of ['svg', 'png', 'excalidraw']) {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator(`[data-export="${extension}"]`).click()
      ]);
      assert.equal(download.suggestedFilename(), `overview.${extension}`);
      const path = await download.path(); assert.ok(path);
      const actual = await readFile(path), expected = await readFile(join(directory, `overview.${extension}`));
      if (extension === 'excalidraw') assert.deepEqual(JSON.parse(actual.toString()), JSON.parse(expected.toString()));
      else assert.ok(actual.equals(expected), `Browser export changed ${extension}`);
    }
    const target = model.components.find(node => model.views[0].nodes.includes(node.id) && node.service) ?? model.components[0];
    await page.locator('#search').fill(target.name);
    await page.locator('#results button').filter({ hasText: target.name }).first().click();
    assert.equal(await page.locator('#selection').textContent(), target.name);
    assert.ok((await page.locator('#details').textContent())!.includes(model.owners.find(o => o.id === target.owner)!.name));
    await page.locator('#focus').click();
    const focused = await page.locator('#viewport svg').getAttribute('viewBox');
    await page.locator('#fit').click();
    assert.notEqual(await page.locator('#viewport svg').getAttribute('viewBox'), focused);
    const fitted = await page.locator('#viewport svg').getAttribute('viewBox');
    await page.locator('#zoom-in').click();
    assert.notEqual(await page.locator('#viewport svg').getAttribute('viewBox'), fitted);
    await page.keyboard.press('Escape');
    await page.keyboard.press('f');
    assert.equal(await page.locator('#viewport svg').getAttribute('viewBox'), fitted);
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await page.locator('#viewport svg').getAttribute('viewBox'), fitted);
    await page.locator('#fit').click();
    const viewport = await page.locator('#viewport').boundingBox();
    assert.ok(viewport);
    await page.mouse.move(viewport.x + 30, viewport.y + 30); await page.mouse.down();
    await page.mouse.move(viewport.x + 90, viewport.y + 70); await page.mouse.up();
    assert.notEqual(await page.locator('#viewport svg').getAttribute('viewBox'), fitted);
    await page.keyboard.press('f');
    const withFlow = model.views.find(view => view.flows.length);
    if (withFlow) {
      await page.locator(`[data-view="${withFlow.id}"]`).click();
      await page.locator('#route').selectOption(withFlow.flows[0]);
      const count = model.flows.find(flow => flow.id === withFlow.flows[0])!.steps.length;
      assert.equal(await page.locator('#steps li').count(), count);
      assert.equal(await page.locator('#viewport .traced').count(), count);
    }
    const summary = model.components.find(node => node.detailView);
    if (summary) {
      const containing = model.views.find(view => view.nodes.includes(summary.id))!;
      await page.locator(`[data-view="${containing.id}"]`).click();
      await page.locator(`#viewport [data-node="${summary.id}"]`).dblclick();
      assert.equal(await page.locator(`[data-view="${summary.detailView}"]`).getAttribute('aria-selected'), 'true');
    }
    await page.locator('#search').blur(); await page.locator('#route').blur();
    await page.keyboard.press(']');
    await page.keyboard.press('/');
    assert.equal(await page.locator('#search').evaluate(element => element === document.activeElement), true);
    await page.locator('#search').fill('');
    await page.keyboard.press('Escape');
    await page.locator('#theme').click();
    assert.ok(['dark', 'light'].includes((await page.locator('html').getAttribute('data-theme'))!));
    assert.deepEqual(requests, [], 'Standalone HTML attempted external communication');
    assert.deepEqual(errors, [], 'Browser runtime errors');
    results.push({ viewport: `${width}x${height}`, interactions: ['initial-explorer', 'views', 'search', 'selection', 'focus', 'fit', 'zoom', 'pan', 'route', 'keyboard', 'theme', 'exact-downloads', ...(summary ? ['summary-detail'] : [])], offline: true, externalRequests: 0 });
    await context.close();
  }
} catch (error) {
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  await browser.close();
  await writeFile(join(evidence, 'browser-results.json'), json({ directory, results, failures, perceptualReview: 'Not implied by automated checks; inspect the saved screenshots separately.' }));
}
if (failures.length) throw new Error(failures.join('\n'));
console.log(`Browser checks passed: ${join(evidence, 'browser-results.json')}`);
