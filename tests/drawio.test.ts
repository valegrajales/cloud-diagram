import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { base } from '../examples/scenarios.js';
import { compose, visibleParents } from '../src/layout/scene.js';
import { drawio } from '../src/render/drawio.js';
import { svg } from '../src/render/svg.js';
import { generate, check, type Manifest } from '../src/delivery.js';
import { json, readJson, sha256 } from '../src/paths.js';
import type { Architecture } from '../src/types.js';
import { chromium } from 'playwright';
import { checkDrawio } from '../scripts/drawio-check.js';

function fixture(): Architecture {
  const model = base('drawio-projection', 'Visible architecture', 'https://example.invalid/DO-NOT-EXPORT-SOURCE');
  model.boundaries = [
    { id: 'outer', name: 'Visible subscription', kind: 'subscription', owner: 'workload', evidence: ['requirements'] },
    { id: 'omitted', name: 'DO-NOT-EXPORT-OMITTED', kind: 'resource-group', parent: 'outer', owner: 'workload', evidence: ['requirements'] },
    { id: 'inner', name: 'Private <scope> & "team"', kind: 'functional', parent: 'omitted', owner: 'workload', evidence: ['requirements'] },
    { id: 'remote', name: 'Remote scope', kind: 'functional', parent: 'outer', owner: 'workload', evidence: ['requirements'] }
  ];
  model.components = ['a', 'b', 'hidden'].map((id, i) => ({
    id, name: i === 0 ? 'Input <A> & "B"' : i === 1 ? 'Output' : 'DO-NOT-EXPORT-HIDDEN',
    kind: 'application', role: 'DO-NOT-EXPORT-ROLE', owner: 'workload',
    memberships: i === 0 ? ['inner'] : i === 1 ? ['remote'] : [], evidence: ['requirements']
  }));
  model.relationships = [
    { id: 'between', from: 'a', to: 'b' },
    { id: 'to-boundary', from: 'b', to: 'inner' },
    { id: 'boundaries', from: 'inner', to: 'remote' }
  ].map(edge => ({ ...edge, kind: 'request', label: 'Send <item> & "ack"', access: 'logical', optional: false, evidence: ['requirements'] }));
  model.views = [
    { id: 'overview', title: 'Visible <view> & "title"', question: 'What is visible?', kind: 'overview',
      nodes: ['a', 'b'], groups: ['outer', 'inner', 'remote'], edges: ['between', 'to-boundary', 'boundaries'], flows: [], direction: 'RIGHT' },
    { id: 'hidden', title: 'DO-NOT-EXPORT-VIEW', question: 'Hidden?', kind: 'data',
      nodes: ['hidden'], groups: [], edges: [], flows: [], direction: 'RIGHT' }
  ];
  return model;
}

test('drawio projects visible parents, native fixed anchors, straight multibend routes and escaped visible-only text deterministically', async () => {
  const model = fixture(), view = model.views[0], scene = await compose(model, view, new Map());
  const parents = visibleParents(model, view);
  assert.equal(parents.get('inner'), 'outer'); assert.equal(parents.get('a'), 'inner');
  assert.equal(parents.get('b'), 'remote');
  scene.nodes[0].lines = ['Input <A> & "B"', 'Line two \u{1f4e6}'];
  const output = drawio(scene, model);
  assert.equal(output, drawio(JSON.parse(JSON.stringify(scene)), model));
  assert.match(output, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(output, /<mxfile [^>]*compressed="false"/);
  assert.equal([...output.matchAll(/<diagram /g)].length, 1);
  assert.match(output, /value="Input &lt;A&gt; &amp; &quot;B&quot;&#xa;Line two/);
  assert.doesNotMatch(output, /DO-NOT-EXPORT|https?:|<!ENTITY|<!DOCTYPE|href=|link=/);
  assert.match(output, /id="component:a"[^>]+parent="boundary:inner"/);
  assert.match(output, /id="boundary:inner"[^>]+parent="boundary:outer"/);
  assert.match(output, /id="arrow:between"[^>]+edgeStyle=none;curved=0;rounded=0;[^>]+parent="boundary:outer" source="component:a" target="component:b"/);
  assert.match(output, /id="arrow:to-boundary"[^>]+source="component:b" target="boundary:inner"/);
  assert.match(output, /id="arrow:boundaries"[^>]+source="boundary:inner" target="boundary:remote"/);
  for (const edge of scene.edges) {
    const cell = output.match(new RegExp(`<mxCell id="arrow:${edge.id}"([\\s\\S]*?)</mxCell>`))![1];
    assert.match(cell, /exitPerimeter=0;.*entryPerimeter=0/);
    for (const point of edge.points.slice(1, -1)) {
      const parent = scene.groups.find(g => g.id === 'outer')!;
      assert.ok(cell.includes(`<mxPoint x="${point.x - parent.x}" y="${point.y - parent.y}"/>`));
    }
  }
});

test('drawio rejects XML-invalid characters rather than silently dropping visible text', async () => {
  const model = fixture(), scene = await compose(model, model.views[0], new Map());
  for (const invalid of ['\u0000', '\u000b', '\ud800', '\ufffe']) {
    scene.title = `Invalid${invalid}title`;
    assert.throws(() => drawio(scene, model), /DRAWIO_XML_TEXT/);
  }
});

test('independent offline DOMParser reconstructs nested and omitted parents, boundary anchors, bends and special text', async t => {
  let executablePath: string | undefined;
  for (const path of ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', chromium.executablePath()]) {
    try { await access(path); executablePath = path; break; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  if (!executablePath) {
    t.skip('No local Chromium/Edge executable; DOMParser coverage also runs in npm run test:browser.');
    return;
  }
  const browser = await chromium.launch({ headless: true, executablePath });
  try {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    const page = await context.newPage(), requests: string[] = [];
    await context.route('**/*', route => { requests.push(route.request().url()); return route.abort(); });
    const model = fixture(), scene = await compose(model, model.views[0], new Map());
    scene.nodes[0].lines = ['Input <A> & "B"', "New line 'quoted' \u{1f4e6}"];
    const output = drawio(scene, model);
    const drawing = await svg(scene, model);
    await checkDrawio(page, output, scene, model, drawing);
    await assert.rejects(checkDrawio(page, output.replace('id="arrow:between" style="edgeStyle=none;curved=0', 'id="arrow:between" style="edgeStyle=none;curved=1'), scene, model, drawing));
    assert.deepEqual(requests, []);
  } finally { await browser.close(); }
});

test('drawio delivery rejects missing, altered, rehashed and omitted native XML and preserves previous edits', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-drawio-'));
  try {
    const path = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    await writeFile(path, json(fixture()));
    await generate(path, output, join(directory, 'empty-icons'));
    const xmlPath = join(output, 'overview.drawio'), original = await readFile(xmlPath, 'utf8');
    const manifest = await readJson<Manifest>(join(output, 'manifest.json'));
    assert.equal(manifest.files.length, 2 + fixture().views.length * 5);
    assert.ok((await check(output)).checks.includes('drawio-canonical'));
    await rm(xmlPath);
    await assert.rejects(check(output), /overview\.drawio/);
    await writeFile(xmlPath, original.replace('curved=0', 'curved=1'));
    await assert.rejects(check(output), /ARTIFACT_HASH overview.drawio/);
    const altered = await readFile(xmlPath), entry = manifest.files.find(file => file.path === 'overview.drawio')!;
    entry.bytes = altered.length; entry.sha256 = sha256(altered);
    await writeFile(join(output, 'manifest.json'), json(manifest));
    await assert.rejects(check(output), /DRAWIO_FIDELITY overview/);
    await assert.rejects(generate(path, output, join(directory, 'empty-icons')), /OUTPUT_EXISTS/);
    assert.ok((await readFile(xmlPath)).equals(altered));
    manifest.files = manifest.files.filter(file => file.path !== 'overview.drawio');
    await writeFile(xmlPath, original); await writeFile(join(output, 'manifest.json'), json(manifest));
    await assert.rejects(check(output), /ARTIFACT_SET/);
    manifest.files.push({ path: 'overview.drawio', sha256: sha256(original), bytes: Buffer.byteLength(original) });
    const pagePath = join(output, 'index.html'), page = await readFile(pagePath, 'utf8');
    const payload = /(<script type="application\/json" id="architecture-data">)([\s\S]*?)(<\/script>)/;
    const embedded = JSON.parse(page.match(payload)![2]);
    embedded.views[0].drawio = 'altered';
    const changed = page.replace(payload, (_, start: string, _data: string, end: string) => start + JSON.stringify(embedded).replace(/</g, '\\u003c') + end);
    const htmlEntry = manifest.files.find(file => file.path === 'index.html')!;
    htmlEntry.bytes = Buffer.byteLength(changed); htmlEntry.sha256 = sha256(changed);
    await writeFile(pagePath, changed); await writeFile(join(output, 'manifest.json'), json(manifest));
    await assert.rejects(check(output), /HTML_DRAWIO overview/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
