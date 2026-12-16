import { chromium, type Page } from 'playwright';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { json, readJson } from '../src/paths.js';
import type { Architecture } from '../src/types.js';

const directory = resolve(process.argv[2] ?? 'output\\pilot-iteration-2');
const evidence = resolve(process.argv[3] ?? join(directory, 'browser-evidence'));
const historyOnly = process.argv[4] === '--history-only';
await mkdir(evidence, { recursive: false });
const model = await readJson<Architecture>(join(directory, 'architecture.json'));
let executablePath: string | undefined;
for (const path of ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']) {
  try { await access(path); executablePath = path; break; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
}
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const results: object[] = [], failures: string[] = [];

async function checkHistory(page: Page): Promise<void> {
  const first = model.views[0];
  const detail = model.views.find(view => view.id !== first.id && view.nodes.some(id => first.nodes.includes(id)))
    ?? model.views.find(view => view.id !== first.id);
  if (!detail) return;
  const shared = first.nodes.find(id => detail.nodes.includes(id));
  const hash = (view: string, node?: string): string => `#view=${encodeURIComponent(view)}${node ? `&node=${encodeURIComponent(node)}` : ''}`;
  const watchRenders = async (): Promise<void> => {
    await page.evaluate(() => {
      const viewport = document.getElementById('viewport')!;
      viewport.dataset.historyRenders = '0';
      new MutationObserver(records => {
        viewport.dataset.historyRenders = String(Number(viewport.dataset.historyRenders) + records.length);
      }).observe(viewport, { childList: true });
    });
  };
  const state = async (step: string, view: typeof first, node: string | null, renders?: number): Promise<void> => {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
    const actual = await page.evaluate(() => ({
      url: location.href, historyLength: history.length,
      tabs: [...document.querySelectorAll('#views [aria-selected="true"]')].map(tab => (tab as HTMLElement).dataset.view),
      nodes: [...document.querySelectorAll('#viewport [data-node]')].map(node => (node as SVGElement).dataset.node),
      selected: [...document.querySelectorAll('#viewport [data-node].selected')].map(node => (node as SVGElement).dataset.node),
      selection: document.getElementById('selection')!.textContent,
      renders: Number(document.getElementById('viewport')!.dataset.historyRenders)
    }));
    results.push({ check: 'history', step, expectedView: view.id, expectedSelection: node, ...actual });
    await page.screenshot({ path: join(evidence, `history-${step}.png`), fullPage: true });
    assert.deepEqual(actual.tabs, [view.id], `History selected tab: ${step}`);
    assert.deepEqual(actual.nodes, view.nodes, `History SVG: ${step}`);
    assert.deepEqual(actual.selected, node ? [node] : [], `History selection: ${step}`);
    assert.equal(actual.selection, node ? model.components.find(item => item.id === node)!.name : 'Solution explorer', `History explorer: ${step}`);
    if (renders !== undefined) assert.equal(actual.renders, renders, `Duplicate history rendering: ${step}`);
  };
  await watchRenders();
  await state('initial', first, null, 0);
  await page.locator(`[data-view="${detail.id}"]`).click();
  await state('switch-detail', detail, null, 1);
  await page.locator('#viewport [data-node]').first().click();
  const length = await page.evaluate(() => history.length);
  await page.goBack();
  await state('back-overview', first, null, 2);
  assert.equal(await page.evaluate(() => history.length), length, 'Back pushed another history entry');
  await page.goForward();
  await state('forward-detail', detail, null, 3);
  assert.equal(await page.evaluate(() => history.length), length, 'Forward pushed another history entry');
  if (shared) {
    await page.evaluate(fragment => { location.hash = fragment; }, hash(first.id, shared));
    await page.waitForURL(url => url.hash === hash(first.id, shared));
    await state('fragment-selection', first, shared, 4);
    await page.locator(`[data-view="${detail.id}"]`).click();
    await state('switch-selected', detail, shared, 5);
    const transient = detail.nodes.find(id => id !== shared);
    if (transient) await page.locator(`#viewport [data-node="${transient}"]`).click();
    await page.goBack();
    await state('back-selection', first, shared, 6);
    await page.goForward();
    await state('forward-selection', detail, shared, 7);
  } else {
    await page.evaluate(fragment => { location.hash = fragment; }, hash(detail.id, detail.nodes[0]));
    await page.waitForURL(url => url.hash === hash(detail.id, detail.nodes[0]));
  }
  const deepLink = page.url();
  await page.goto('about:blank');
  const deepLinkLength = await page.evaluate(() => history.length);
  await page.goto(deepLink);
  await state('initial-deep-link', detail, shared ?? detail.nodes[0]);
  assert.equal(page.url(), deepLink, 'Initialization discarded the deep-link fragment');
  assert.equal(await page.evaluate(() => history.length), deepLinkLength + 1, 'Initialization pushed another history entry');
  if (shared) {
    await watchRenders();
    await page.locator(`[data-view="${first.id}"]`).click();
    await state('deep-link-switch', first, shared, 1);
    await page.goBack();
    await state('deep-link-back', detail, shared, 2);
    await page.goForward();
    await state('deep-link-forward', first, shared, 3);
  }
  results.push({ check: 'history-navigation', status: 'passed', offline: true, sharedSelection: shared ?? null, initialDeepLink: deepLink });
  await page.locator('#clear').click();
  await page.locator(`[data-view="${first.id}"]`).click();
}

try {
  for (const [width, height] of historyOnly ? [[1440, 900]] : [[1440, 900], [1600, 1000], [1920, 1080]]) {
    const context = await browser.newContext({ viewport: { width, height }, offline: true });
    const page = await context.newPage(), requests: string[] = [], errors: string[] = [];
    page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(join(directory, 'index.html')).href);
    await page.evaluate(() => document.fonts.ready);
    assert.ok((await page.locator('#details').textContent())!.includes('directed relationships'), 'Initial explorer has no view summary');
    assert.ok((await page.locator('#details').textContent())!.includes('Responsible owners'), 'Initial explorer has no ownership facts');
    if (width === 1440) await checkHistory(page);
    if (historyOnly) {
      assert.deepEqual(requests, [], 'Standalone HTML attempted external communication');
      assert.deepEqual(errors, [], 'Browser runtime errors');
      results.push({ viewport: `${width}x${height}`, interactions: ['history', 'initial-deep-link'], offline: true, externalRequests: 0 });
      await context.close();
      continue;
    }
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
