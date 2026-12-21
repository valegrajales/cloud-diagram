import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { base } from '../examples/scenarios.js';
import { generate } from '../src/delivery.js';
import { json } from '../src/paths.js';
import { COLORS, edgeStyle } from '../src/presentation.js';

if (!process.argv[2]) throw new Error('Usage: tsx scripts/drawio-editor-check.ts <pinned draw.io src/main/webapp directory>');
const webapp = resolve(process.argv[2]);
await access(join(webapp, 'index.html'));
const model = base('editor-roundtrip', 'Native editor round trip', 'https://example.invalid/synthetic');
model.boundaries = [{ id: 'group', name: 'Local boundary', kind: 'functional', owner: 'workload', evidence: ['requirements'] }];
model.components = [
  { id: 'input', name: 'Round trip input', kind: 'application', role: 'Input', owner: 'workload', memberships: ['group'], evidence: ['requirements'] },
  { id: 'output', name: 'Round trip output', kind: 'application', role: 'Output', owner: 'workload', memberships: [], evidence: ['requirements'] }
];
model.relationships = [
  { id: 'transfer', from: 'input', to: 'output', label: 'Transfer', kind: 'request', access: 'logical', optional: false, evidence: ['requirements'] }
];
model.views = [
  { id: 'overview', title: 'Overview & scope', question: 'What is connected?', kind: 'overview', nodes: ['input', 'output'],
    groups: ['group'], edges: ['transfer'], flows: [], direction: 'RIGHT' },
  { id: 'detail', title: 'Detail <copy>', question: 'What is unchanged?', kind: 'data', nodes: ['input', 'output'],
    groups: ['group'], edges: ['transfer'], flows: [], direction: 'RIGHT' }
];
const executablePath = await (async () => {
  for (const path of ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', chromium.executablePath()]) {
    try { await access(path); return path; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  throw new Error('Install Playwright Chromium or make local Edge/Chrome available.');
})();
const temp = await mkdtemp(join(tmpdir(), 'cloud-diagram-native-'));
try {
  const source = join(temp, 'architecture.json'), output = join(temp, 'delivery');
  await writeFile(source, json(model));
  await generate(source, output, join(temp, 'icons'));
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: 'block' });
    const origin = 'http://127.0.0.1:8765';
    const blocked = new Set<string>(), missing = new Set<string>(), errors: string[] = [];
    const mime: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
      '.json': 'application/json', '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png',
      '.woff2': 'font/woff2', '.txt': 'text/plain' };
    await context.route('**/*', async route => {
      const { protocol, origin: target, pathname } = new URL(route.request().url());
      if (protocol === 'file:' || protocol === 'blob:' || protocol === 'data:') return route.continue();
      if (target !== origin) { blocked.add(target); return route.abort(); }
      if (pathname === '/harness') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Offline draw.io test</title>' });
      const path = resolve(webapp, `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`);
      const child = relative(webapp, path);
      if (child === '..' || child.startsWith(`..${sep}`) || isAbsolute(child)) return route.fulfill({ status: 400 });
      try { await route.fulfill({ contentType: mime[extname(path)] ?? 'application/octet-stream', body: await readFile(path) }); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        missing.add(pathname);
        await route.fulfill({ status: 404 });
      }
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(pathToFileURL(join(output, 'index.html')).href);
      const [download] = await Promise.all([
        page.waitForEvent('download'), page.getByRole('button', { name: 'All views (.drawio)' }).click()
      ]);
      assert.equal(download.suggestedFilename(), 'architecture.all-views.drawio');
      const original = await readFile(await download.path(), 'utf8');

      const open = async (xml: string): Promise<void> => {
        await page.goto(origin + '/harness');
        await page.evaluate(xml => {
          const frame = Object.assign(document.createElement('iframe'), {
            src: '/?embed=1&proto=json&offline=1&pwa=0&lang=en&ui=kennedy',
            style: 'position:fixed;inset:0;border:0;width:100%;height:100%'
          });
          window.addEventListener('message', ({ origin, source, data }) => {
            if (origin !== location.origin || source !== frame.contentWindow || typeof data !== 'string') return;
            const event = JSON.parse(data);
            if (event.event === 'init') frame.contentWindow!.postMessage(JSON.stringify({ action: 'load', xml, noExitBtn: 1 }), location.origin);
            if (event.event === 'save') document.body.dataset.saved = event.xml;
          });
          document.body.append(frame);
        }, xml);
        await page.frameLocator('iframe').getByText(model.views[0].title, { exact: true }).last().waitFor();
      };
      await open(original);
      const editor = page.frameLocator('iframe');
      const drawing = editor.locator('.geDiagramContainer');
      const tabs = editor.locator('.geTabContainer');
      assert.deepEqual((await tabs.locator('.geTab').allTextContents()).filter(Boolean), model.views.map(view => view.title));
      const connector = () => drawing.locator(`path[stroke="${edgeStyle('request').color}"]`).evaluateAll(paths => {
        const [longest] = (paths as SVGPathElement[]).sort((a, b) => b.getTotalLength() - a.getTotalLength());
        return longest?.getAttribute('d');
      });
      const routeBefore = await connector();
      assert.ok(routeBefore, 'The connected arrow was not rendered.');
      const move = async (x: number, y: number): Promise<void> => {
        await page.mouse.move(x, y); await page.mouse.down();
        await page.mouse.move(x + 45, y + 30, { steps: 6 }); await page.mouse.up();
      };
      const group = await drawing.getByText('Local boundary', { exact: true }).boundingBox();
      assert.ok(group);
      await move(group.x - 14, group.y + group.height / 2);
      const routeAfterGroup = await connector();
      assert.notEqual(routeAfterGroup, routeBefore);
      const outputCard = await drawing.locator(`rect[rx][fill="${COLORS.surface}"]`).last().boundingBox();
      assert.ok(outputCard);
      // Avoid the symbol, label and edge handles inside the card.
      await move(outputCard.x + outputCard.width * .7, outputCard.y + outputCard.height * .58);
      const routeAfterNode = await connector();
      assert.ok(routeAfterNode);
      assert.notEqual(routeAfterNode, routeAfterGroup);
      await drawing.getByText('Round trip input', { exact: true }).dblclick();
      await drawing.locator('[contenteditable="true"]').fill('Edited in diagrams.net');
      await page.keyboard.press('Escape');
      await tabs.getByText(model.views[1].title, { exact: true }).click();
      await drawing.getByText('Round trip input', { exact: true }).waitFor();
      await tabs.getByText(model.views[0].title, { exact: true }).click();
      await drawing.getByText('Edited in diagrams.net', { exact: true }).waitFor();
      await page.keyboard.press('ControlOrMeta+s');
      const saved = await page.locator('body[data-saved]').getAttribute('data-saved');
      assert.ok(saved, 'The native Save action did not return XML.');
      await open(saved);
      await drawing.getByText('Edited in diagrams.net', { exact: true }).waitFor();
      assert.equal(await connector(), routeAfterNode);
      const parse = (xml: string) => page.evaluate(xml => {
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        if (doc.querySelector('parsererror') || doc.documentElement.tagName !== 'mxfile') throw new Error('Invalid editor XML.');
        return [...doc.querySelectorAll('mxfile > diagram')].map(page => ({
          id: page.getAttribute('id'), name: page.getAttribute('name'),
          graph: [...page.querySelectorAll('mxGraphModel > root *')].map(el => [
            el.tagName, el.childElementCount, el.getAttributeNames().sort().map(key => [key, el.getAttribute(key)])
          ]),
          cells: Object.fromEntries([...page.querySelectorAll('mxCell')].map(cell => [
            cell.id, {
              value: cell.getAttribute('value'), parent: cell.getAttribute('parent'),
              source: cell.getAttribute('source'), target: cell.getAttribute('target'),
              x: cell.querySelector('mxGeometry')?.getAttribute('x'), y: cell.querySelector('mxGeometry')?.getAttribute('y')
            }
          ]))
        }));
      }, xml);
      const before = await parse(original), after = await parse(saved);
      assert.deepEqual(after.map(({ id, name }) => ({ id, name })), before.map(({ id, name }) => ({ id, name })));
      const initial = before[0].cells, edited = after[0].cells;
      for (const id of ['boundary:group', 'component:output']) {
        assert.notDeepEqual([edited[id].x, edited[id].y], [initial[id].x, initial[id].y], `${id} did not move`);
        assert.equal(edited[id].parent, initial[id].parent);
      }
      assert.equal(edited['name:input'].value, 'Edited in diagrams.net');
      assert.equal(edited['arrow:transfer'].source, 'component:input');
      assert.equal(edited['arrow:transfer'].target, 'component:output');
      assert.deepEqual(after[1], before[1]);
      assert.deepEqual(errors, []);
      assert.deepEqual([...blocked], []);
      console.log(json({ result: 'passed', pages: after.map(page => page.name), externalOriginsBlocked: [...blocked] }));
    } catch (error) {
      console.error(json({ errors, missingLocalAssets: [...missing], externalOriginsBlocked: [...blocked] }));
      throw error;
    }
  } finally { await browser.close(); }
} finally { await rm(temp, { recursive: true, force: true }); }
