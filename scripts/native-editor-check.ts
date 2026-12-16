import { build } from 'esbuild';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, access } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { ROOT, json } from '../src/paths.js';

const source = resolve(process.argv[2] ?? 'output\\pilot-iteration-2\\overview.excalidraw');
const directory = resolve(process.argv[3] ?? 'output\\native-editor-check');
await mkdir(directory, { recursive: false });
await build({
  entryPoints: [join(ROOT, 'scripts', 'excalidraw-harness.tsx')], bundle: true, format: 'esm',
  outdir: directory, loader: { '.woff2': 'file', '.woff': 'file', '.ttf': 'file' },
  conditions: ['production'],
  define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent'
});
const sourceBytes = await readFile(source);
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url!, 'http://localhost'), path = decodeURIComponent(url.pathname);
    if (path === '/') {
      response.setHeader('content-type', 'text/html');
      response.end('<!doctype html><html><head><link rel="stylesheet" href="/excalidraw-harness.css"></head><body style="margin:0"><div id="root" style="height:100vh"></div><script>window.EXCALIDRAW_ASSET_PATH="/assets/";</script><script type="module" src="/excalidraw-harness.js"></script></body></html>'); return;
    }
    if (path === '/scene.excalidraw') { response.setHeader('content-type', 'application/json'); response.end(sourceBytes); return; }
    const filename = path.startsWith('/assets/') ?
      join(ROOT, 'node_modules', '@excalidraw', 'excalidraw', 'dist', 'prod', path.slice(8)) :
      join(directory, path.slice(1));
    if (path.includes('..')) { response.writeHead(400); response.end(); return; }
    const bytes = await readFile(filename);
    response.setHeader('content-type', ({ '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.ttf': 'font/ttf' } as Record<string, string>)[extname(filename)] ?? 'application/octet-stream');
    response.end(bytes);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') { response.writeHead(404); response.end(); }
    else { response.writeHead(500); response.end(String(error)); }
  }
});
server.listen(0, '127.0.0.1'); await once(server, 'listening');
const address = server.address(); assert.ok(address && typeof address !== 'string');
const origin = `http://127.0.0.1:${address.port}`;
let executablePath: string | undefined;
for (const path of ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']) {
  try { await access(path); executablePath = path; break; } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
}
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const external: string[] = [], errors: string[] = [];
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await context.route('**/*', route => {
    if (route.request().url().startsWith(origin) || /^(data:|blob:)/.test(route.request().url())) return route.continue();
    external.push(route.request().url()); return route.abort();
  });
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await page.waitForFunction(() => window.editor?.getSceneElements().length > 0);
  await page.evaluate(() => window.editor.scrollToContent(window.editor.getSceneElements(), { fitToViewport: true }));
  const before = await page.evaluate(() => {
    const all = window.editor.getSceneElements();
    const candidates = all.filter(e => e.customData?.kind === 'component' && e.boundElements?.some(bound => bound.type === 'arrow'));
    const node = candidates.find(e => e.customData?.semanticId === 'app') ?? candidates[0];
    if (!node) throw new Error('No component with bound arrows is available for an editor movement check.');
    const arrow = all.find(e => e.type === 'arrow' && (e.startBinding?.elementId === node.id || e.endBinding?.elementId === node.id));
    if (!arrow || arrow.type !== 'arrow') throw new Error(`Missing bound arrow for ${node.id}.`);
    const label = all.find(e => e.type === 'text' &&
      ((e.customData?.role === 'name' && e.customData.semanticId === node.customData?.semanticId) || e.id === `name-${node.id}`));
    if (!label) throw new Error(`Missing component label for ${node.id}.`);
    const group = node.groupIds[0], selectedElementIds = Object.fromEntries(all.filter(e => e.groupIds.includes(group)).map(e => [e.id, true] as const));
    window.editor.updateScene({ appState: { selectedElementIds, selectedGroupIds: { [group]: true } } });
    return { nodeId: node.id, labelId: label.id, arrowId: arrow.id, node: { x: node.x, y: node.y },
      arrow: JSON.stringify({ x: arrow.x, y: arrow.y, points: arrow.points }), images: all.filter(e => e.type === 'image').length };
  });
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(({ nodeId, node }) => window.editor.getSceneElements().find(e => e.id === nodeId)!.x > node.x, before);
  const after = await page.evaluate(({ nodeId, arrowId }) => {
    const all = window.editor.getSceneElements(), node = all.find(e => e.id === nodeId)!, arrow = all.find(e => e.id === arrowId)!;
    if (arrow.type !== 'arrow') throw new Error(`Expected arrow ${arrowId}.`);
    return { node: { x: node.x, y: node.y }, arrow: JSON.stringify({ x: arrow.x, y: arrow.y, points: arrow.points }), images: all.filter(e => e.type === 'image').length };
  }, before);
  assert.notEqual(after.arrow, before.arrow, 'Bound arrow did not follow actual editor movement');
  assert.equal(after.images, before.images);
  await page.evaluate(labelId => {
    const all = window.editor.getSceneElements(), label = all.find(e => e.id === labelId)!;
    window.editor.updateScene({ elements: all.map(e => e.id === label.id ? { ...e, text: 'Edited locally', originalText: 'Edited locally', version: e.version + 1 } : e) });
  }, before.labelId);
  const saved = await page.evaluate(() => window.serializeScene(window.editor.getSceneElements(), window.editor.getAppState(), window.editor.getFiles(), 'local'));
  await writeFile(join(directory, 'edited-and-saved.excalidraw'), saved);
  const reopened = await page.evaluate(async ({ saved, labelId }) => {
    const data = await window.reopenScene(new Blob([saved], { type: 'application/json' }), null, null);
    window.editor.updateScene({ elements: data.elements });
    if (data.files) window.editor.addFiles(Object.values(data.files));
    const label = data.elements.find(e => e.id === labelId);
    return {
      editedLabel: label?.type === 'text' && label.text,
      images: data.elements.filter(e => e.type === 'image').length,
      arrows: data.elements.flatMap(e => e.type === 'arrow' ? [{ id: e.id, start: e.startBinding?.elementId, end: e.endBinding?.elementId }] : []),
      endpointChecks: data.elements.flatMap(arrow => {
        if (arrow.type !== 'arrow') return [];
        return (['start', 'end'] as const).map(end => {
          const target = data.elements.find(e => e.id === arrow[end === 'start' ? 'startBinding' : 'endBinding']?.elementId);
          if (!target) throw new Error(`Missing ${end} binding for ${arrow.id}.`);
          const point = arrow.points[end === 'start' ? 0 : arrow.points.length - 1];
          const x = arrow.x + point[0], y = arrow.y + point[1];
          const right = target.x + target.width, bottom = target.y + target.height;
          const inside = x > target.x + 0.01 && x < right - 0.01 && y > target.y + 0.01 && y < bottom - 0.01;
          const nearOutline = ((Math.abs(x - target.x) <= 2 || Math.abs(x - right) <= 2) && y >= target.y - 2 && y <= bottom + 2) ||
            ((Math.abs(y - target.y) <= 2 || Math.abs(y - bottom) <= 2) && x >= target.x - 2 && x <= right + 2);
          return { arrow: arrow.id, end, target: target.id, x, y, inside, nearOutline };
        });
      }),
      files: Object.keys(data.files ?? {}).length
    };
  }, { saved, labelId: before.labelId });
  assert.equal(reopened.editedLabel, 'Edited locally');
  assert.equal(reopened.images, before.images);
  assert.ok(reopened.arrows.every(arrow => arrow.start && arrow.end));
  assert.ok(reopened.endpointChecks.every(point => point.nearOutline && !point.inside),
    `Native movement detached endpoints from their outlines: ${JSON.stringify(reopened.endpointChecks.filter(point => !point.nearOutline || point.inside))}`);
  await page.evaluate(() => {
    window.editor.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {} } });
    window.editor.scrollToContent(window.editor.getSceneElements(), { fitToViewport: true });
  });
  await page.screenshot({ path: join(directory, 'native-editor-reopened.png') });
  assert.deepEqual(errors, []);
  await writeFile(join(directory, 'native-editor-results.json'), json({ source, before, after, reopened, externalRequestsBlocked: external,
    result: 'passed', method: 'Local open-source Excalidraw, real keyboard group movement, label editing, serializeAsJSON and loadFromBlob.' }));
  console.log(`Native editor passed: ${directory}`);
} finally { await browser.close(); await new Promise<void>(resolve => server.close(() => resolve())); }
