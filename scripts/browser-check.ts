import { chromium, type Page } from 'playwright';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { json, readJson } from '../src/paths.js';
import type { Architecture, Scene } from '../src/types.js';
import { checkDrawio } from './drawio-check.js';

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

async function checkNavigation(page: Page, width: number): Promise<void> {
  const camera = () => page.locator('#viewport>svg').getAttribute('viewBox');
  await page.locator('#fit').click();
  const fitted = await camera(), area = await page.locator('#viewport').boundingBox();
  assert.ok(area);
  // This point deliberately lies in a fitted view's letterbox, not just its artwork.
  const cursor = { x: Math.round(area.x + 12), y: Math.round(area.y + 12) };
  const underCursor = () => page.evaluate(({ x, y }) => {
    const svg = document.querySelector('#viewport>svg') as SVGSVGElement;
    const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  }, cursor);
  const before = await underCursor();
  await page.mouse.move(cursor.x, cursor.y);
  await page.mouse.wheel(0, -137);
  await page.waitForFunction(value => document.querySelector('#viewport>svg')!.getAttribute('viewBox') !== value, fitted);
  const after = await underCursor();
  assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < .02, 'Wheel lost its cursor anchor in letterboxing');
  const firstZoom = await camera();
  await page.mouse.wheel(0, -19);
  await page.waitForFunction(value => document.querySelector('#viewport>svg')!.getAttribute('viewBox') !== value, firstZoom);
  assert.notEqual(await camera(), firstZoom, 'Small trackpad deltas must zoom continuously');
  assert.equal(await page.locator('#map').isVisible(), true);
  const map = await page.locator('#map').boundingBox();assert.ok(map);
  const beforeMap = await camera();
  await page.mouse.click(map.x + map.width * .7, map.y + map.height * .6);
  assert.notEqual(await camera(), beforeMap, 'Minimap did not navigate');
  await page.locator('#fit').click();
  await page.locator('#clear').click();
  const node = page.locator('#viewport [data-node]').first();
  const nodeId = await node.getAttribute('data-node');
  const card = await node.locator('.card').boundingBox();assert.ok(card);
  const start = { x: card.x + card.width / 2, y: card.y + card.height / 2 };
  await page.mouse.move(start.x, start.y);await page.mouse.down();
  await page.mouse.move(start.x + 55, start.y + 35, { steps: 4 });await page.mouse.up();
  assert.equal(await page.locator('#viewport .selected').count(), 0, 'Dragging a component selected it accidentally');
  assert.notEqual(await camera(), fitted, 'Component drag did not pan');
  await page.locator('#fit').click();
  await node.click();
  assert.equal(await page.locator('#viewport [data-node].selected').getAttribute('data-node'), nodeId, 'Stationary click no longer selects');
  await page.locator('#viewport').focus();await page.keyboard.press('c');
  assert.notEqual(await camera(), fitted, 'Keyboard component focus did not frame');
  await page.keyboard.press('f');
  assert.equal(await camera(), fitted);
  // Real touch input, including a two-to-one-finger transition and cancellation.
  const cdp = await page.context().newCDPSession(page);
  const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: { x: number; y: number; id: number }[]) => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  };
  const x = area.x + area.width / 2, y = area.y + area.height / 2;
  await touch('touchStart', [{ x: x - 35, y, id: 1 }, { x: x + 35, y, id: 2 }]);
  await touch('touchMove', [{ x: x - 65, y: y + 10, id: 1 }, { x: x + 65, y: y + 10, id: 2 }]);
  const pinched = await camera();assert.notEqual(pinched, fitted, 'Pinch did not zoom');
  await touch('touchEnd', [{ x: x + 65, y: y + 10, id: 2 }]);
  const lifted = await camera();assert.equal(lifted, pinched, 'Lifting one finger jumped the camera');
  await touch('touchMove', [{ x: x - 45, y: y + 20, id: 1 }]);
  assert.notEqual(await camera(), lifted, 'Remaining finger could not pan');
  await touch('touchCancel', []);
  await cdp.detach();
  await page.locator('#fit').click();
  await page.locator('#clear').click();
  // Clamp extreme input and recover from every limit.
  for (let i = 0; i < 16; i++) await page.locator('#zoom-in').click();
  const zoomLimit = await page.locator('#scale').textContent();
  assert.equal(zoomLimit, '1200%');
  for (let i = 0; i < 35; i++) await page.locator('#zoom-out').click();
  assert.equal(await page.locator('#scale').textContent(), '50%');
  for (let i = 0; i < 16; i++) await page.locator('#zoom-in').click();
  await page.locator('#viewport').focus();
  for (let i = 0; i < 70; i++) await page.keyboard.press('ArrowRight');
  const bounded = await page.evaluate(() => {
    const svg = document.querySelector('#viewport>svg') as SVGSVGElement, b = svg.viewBox.baseVal;
    const data = JSON.parse(document.getElementById('architecture-data')!.textContent!);
    const view = data.views.find((v: { id: string }) => v.id === document.querySelector('#views [aria-selected="true"]')!.getAttribute('data-view'));
    return Number.isFinite(b.x) && b.x < view.width * 2;
  });
  assert.ok(bounded, 'Panning escaped bounds');
  await page.keyboard.press('f');assert.equal(await camera(), fitted);
  await page.locator('#zoom-in').click();
  assert.ok(!(await page.locator('#live').textContent())!.includes('View fitted'), 'Fit notice contradicts the zoomed camera');
  await page.screenshot({ path: join(evidence, `exploration-${width}.png`), fullPage: true });

  // Denied fullscreen is a useful presentation, not a dead end.
  await page.evaluate(() => {
    const stage = document.querySelector('.app') as HTMLElement & { originalFullscreen?: typeof HTMLElement.prototype.requestFullscreen };
    stage.originalFullscreen = stage.requestFullscreen;
    stage.requestFullscreen = () => Promise.reject(new Error('Test: user denied'));
  });
  const contextBefore = await camera();
  const focusBefore = await page.evaluate(() => document.activeElement?.id);
  await page.keyboard.press('p');
  assert.equal(await page.locator('.presenting').count(), 1);
  assert.equal(await page.evaluate(() => document.fullscreenElement === null), true);
  assert.equal(await camera(), contextBefore, 'Presentation reset navigation context');
  assert.equal(await page.locator('aside').isVisible(), false);
  const chooseWithPointer = async (id: string, value: string): Promise<void> => {
    // Click really focuses/opens the native select; Playwright commits its option.
    // No synthetic blur or focus repair is allowed before the next shortcut.
    await page.locator(`#${id}`).click();
    await page.locator(`#${id}`).selectOption(value);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'viewport', `${id} kept pointer focus`);
  };
  for (const withFlow of model.views.filter(view => view.flows.length)) {
    await chooseWithPointer('present-view', withFlow.id);
    for (const flowId of withFlow.flows) {
      await chooseWithPointer('present-route', flowId);
      const flow = model.flows.find(flow => flow.id === flowId)!;
      for (let index = 0; index < flow.steps.length; index++) {
        await page.keyboard.press('n');
        const edge = model.relationships.find(edge => edge.id === flow.steps[index])!;
        assert.equal(await page.locator('#viewport .traced').count(), 1);
        assert.equal(await page.locator('#viewport .traced').evaluate(el => el.parentElement!.getAttribute('data-edge')), edge.id);
        for (const id of [edge.from, edge.to]) {
          const endpoint = page.locator(`#viewport [data-node="${id}"],#viewport [data-group="${id}"]`);
          assert.equal(await endpoint.evaluate(el => el.classList.contains('focus-dim')), false, `Route endpoint ${id} is dimmed`);
          const bounds = await endpoint.boundingBox(), viewport = await page.locator('#viewport').boundingBox();
          assert.ok(bounds && viewport);
          assert.ok(bounds.x >= viewport.x - 1 && bounds.y >= viewport.y - 1
            && bounds.x + bounds.width <= viewport.x + viewport.width + 1
            && bounds.y + bounds.height <= viewport.y + viewport.height + 1, `Step endpoint ${id} is not framed`);
        }
        if (index === 0) await page.screenshot({ path: join(evidence, `presentation-step-${width}.png`) });
      }
      assert.equal(await page.locator('#route-next').isDisabled(), true);
      await page.keyboard.press('f');
      assert.equal(await page.locator('#present-scale').textContent(), '100%');
      await page.keyboard.press('b');
      if (flow.steps.length > 1) assert.ok((await page.locator('#route-status').textContent())!.startsWith(`${flow.steps.length - 1} /`));
    }
  }
  const noFlow = model.views.find(view => !view.flows.length);
  if (noFlow) await page.locator('#present-view').selectOption(noFlow.id);
  else await page.locator('#present-route').selectOption('');
  assert.equal(await page.locator('#route-next').isDisabled(), true);
  assert.equal(await page.locator('#route-prev').isDisabled(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.presenting').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement?.id), focusBefore, 'Presentation did not restore focus');
  await page.evaluate(() => {
    const stage = document.querySelector('.app') as HTMLElement & { originalFullscreen: typeof HTMLElement.prototype.requestFullscreen };
    stage.requestFullscreen = stage.originalFullscreen;
  });
  // Real fullscreen request from a trusted gesture, and browser-driven exit.
  await page.locator('#present').click();
  await page.waitForFunction(() => document.fullscreenElement !== null);
  assert.equal(await page.evaluate(() => document.fullscreenElement?.classList.contains('app')), true);
  // Exercise the stage itself in actual fullscreen, not just the exploration camera.
  await page.locator('#present-fit').click();
  const fullscreenFit = await camera(), stageArea = await page.locator('#viewport').boundingBox();assert.ok(stageArea);
  await page.mouse.move(stageArea.x + stageArea.width * .4, stageArea.y + stageArea.height * .4);
  await page.mouse.wheel(0, -180);
  await page.waitForFunction(value => document.querySelector('#viewport>svg')!.getAttribute('viewBox') !== value, fullscreenFit);
  const fullscreenZoom = await camera(), selectionBeforePan = await page.locator('#viewport [data-node].selected').count();
  await page.mouse.move(stageArea.x + 30, stageArea.y + 180);await page.mouse.down();
  await page.mouse.move(stageArea.x + 100, stageArea.y + 220, { steps: 4 });await page.mouse.up();
  assert.notEqual(await camera(), fullscreenZoom, 'Fullscreen canvas could not pan');
  assert.equal(await page.locator('#viewport [data-node].selected').count(), selectionBeforePan);
  await page.keyboard.press('f');
  assert.equal(await camera(), fullscreenFit);
  await page.locator('#present-in').click();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.present-controls')!).opacity === '0');
  assert.equal(await page.locator('.controls-idle').count(), 1);
  assert.equal(await page.locator('.present-controls').evaluate(el => getComputedStyle(el).opacity), '0', 'Mouse-used controls never receded');
  await page.mouse.move(110, 110);
  assert.equal(await page.locator('.controls-idle').count(), 0);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.present-controls :focus-visible').count(), 1);
  await page.waitForTimeout(3350);
  assert.equal(await page.locator('.present-controls').evaluate(el => getComputedStyle(el).opacity), '1', 'Keyboard-focused controls became invisible');
  // Open selector keyboard navigation must retain native arrows/typeahead and focus.
  await page.locator('#present-route').focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'present-route');
  const nativeRoute = await page.locator('#present-route').inputValue();
  assert.equal(nativeRoute, await page.locator('#present-route option').last().getAttribute('value'));
  await page.evaluate(() => document.exitFullscreen());
  await page.waitForFunction(() => !document.querySelector('.presenting'));
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: size.height - 70 });
  await page.locator('#fit').click();
  assert.equal(await page.locator('#scale').textContent(), '100%');
  await page.setViewportSize(size);
  await page.locator(`[data-view="${model.views[0].id}"]`).click();
  results.push({ check: 'direct-navigation-and-presentation', width, status: 'passed',
    interactions: ['letterbox-anchor', 'continuous-wheel', 'minimap', 'node-drag-vs-click', 'touch-pinch-pan-cancel',
      'camera-limits', 'keyboard-focus-fit', 'route-endpoints-including-boundaries', 'no-fictitious-steps',
      'denied-fullscreen-fallback', 'P-select-with-pointer-N-B-F', 'real-fullscreen-zoom-pan', 'native-select-keyboard',
      'browser-exit-sync', 'mouse-controls-recede', 'keyboard-controls-stay-visible', 'idle-controls-recovery', 'focus-restoration', 'resize'] });
}

try {
  for (const [width, height] of historyOnly ? [[1440, 900]] : [[1440, 900], [1600, 1000], [1920, 1080], [390, 844]]) {
    const context = await browser.newContext({ viewport: { width, height }, offline: true, hasTouch: true, serviceWorkers: 'block' });
    const page = await context.newPage(), requests: string[] = [], errors: string[] = [];
    page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      const create = URL.createObjectURL, revoke = URL.revokeObjectURL;
      URL.createObjectURL = blob => {
        document.documentElement.dataset.downloadMime = blob instanceof Blob ? blob.type : '';
        return create.call(URL, blob);
      };
      URL.revokeObjectURL = url => {
        document.documentElement.dataset.downloadRevoked = String(Number(document.documentElement.dataset.downloadRevoked ?? '0') + 1);
        revoke.call(URL, url);
      };
    });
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
      if (width > 900) assert.ok(dimensions.scrollHeight <= height, `Vertical overflow ${view.id}/${height}`);
      await page.screenshot({ path: join(evidence, `${view.id}-${width}x${height}.png`), fullPage: true });
      results.push({ view: view.id, viewport: `${width}x${height}`, ...dimensions, status: 'passed' });
    }
    await checkNavigation(page, width);
    for (const downloadView of model.views) {
    await page.locator(`[data-view="${downloadView.id}"]`).click();
    if (downloadView.flows.length) {
      await page.locator('#route').selectOption(downloadView.flows[0]);
      await page.locator('#steps button').first().click();
    }
    await page.locator('#zoom-in').click();
    if (!downloadView.flows.length) await page.locator('#viewport [data-node]').first().click();
    const compact = await page.locator('#download-toggle').isVisible();
    if (compact) {
      await page.locator('#download-toggle').focus(); await page.keyboard.press('Enter');
      assert.equal(await page.locator('#download-menu').evaluate(el => el.matches(':popover-open')), true);
      if (downloadView.id === model.views[0].id) await page.screenshot({ path: join(evidence, `downloads-${width}x${height}.png`) });
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#download-toggle').evaluate(el => el === document.activeElement), true);
      assert.equal(await page.locator('#download-menu').evaluate(el => el.matches(':popover-open')), false);
    } else assert.equal(await page.locator('.exports-inline button:visible').count(), 4);
    for (const extension of ['png', 'svg', 'excalidraw', 'drawio']) {
      if (compact) await page.locator('#download-toggle').click();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator(`[data-export="${extension}"]:visible`).click()
      ]);
      assert.equal(download.suggestedFilename(), `${downloadView.id}.${extension}`);
      const path = await download.path(); assert.ok(path);
      const actual = await readFile(path), expected = await readFile(join(directory, `${downloadView.id}.${extension}`));
      if (extension !== 'png') assert.equal(await page.locator('html').getAttribute('data-download-mime'),
        extension === 'svg' ? 'image/svg+xml' : extension === 'drawio' ? 'application/vnd.jgraph.mxfile' : 'application/json');
      if (extension === 'excalidraw') assert.deepEqual(JSON.parse(actual.toString()), JSON.parse(expected.toString()));
      else assert.ok(actual.equals(expected), `Browser export changed ${extension}`);
      if (extension === 'drawio') await checkDrawio(page, actual.toString(), await readJson<Scene>(join(directory, `${downloadView.id}.scene.json`)), model,
        await readFile(join(directory, `${downloadView.id}.svg`), 'utf8'));
    }
    await page.waitForFunction(() => Number(document.documentElement.dataset.downloadRevoked) >= 3);
    results.push({ check: 'four-format-downloads', width, view: downloadView.id, compact, exactDrawioBytes: true, independentXmlGeometry: 'passed' });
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
