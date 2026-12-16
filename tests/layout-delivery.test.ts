import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { base, mainframe, netapp, pilot } from '../examples/scenarios.js';
import { compose } from '../src/layout/scene.js';
import { geometryErrors } from '../src/layout/geometry.js';
import { generate, check, type Manifest } from '../src/delivery.js';
import { json, readJson, sha256 } from '../src/paths.js';
import { svg } from '../src/render/svg.js';
import { Resvg } from '@resvg/resvg-js';
import type { Scene } from '../src/types.js';

function smallModel() {
  const model = base('local-flow', 'Local flow', 'https://example.invalid/reference');
  model.components = ['client', 'worker'].map(id => ({
    id, name: id === 'client' ? 'Client application' : 'Orders worker', kind: 'application',
    role: 'Confirmed custom component', owner: 'workload', memberships: [], evidence: ['requirements']
  }));
  model.relationships = [{ id: 'submit', from: 'client', to: 'worker', kind: 'request',
    label: 'Submit orders', access: 'logical', optional: false, evidence: ['requirements'] }];
  model.views = [{ id: 'overview', title: 'Orders', question: 'Who submits orders?', kind: 'overview',
    nodes: ['client', 'worker'], groups: [], edges: ['submit'], flows: [], direction: 'RIGHT' }];
  return model;
}

test('compound layouts and reciprocal operations keep deterministic, label-clear orthogonal routes', async () => {
  for (const build of [pilot, mainframe, netapp]) {
    const model = build();
    for (const view of model.views) {
      const first = await compose(model, view, new Map()), second = await compose(model, view, new Map());
      assert.deepEqual(first, second, `${model.id}/${view.id}`);
      assert.deepEqual(geometryErrors(first), []);
      assert.ok(first.nodes.every(node => node.width % 32 === 0 && node.height % 32 === 0));
    }
  }
});

test('overflowing display names are blocked, and diagonal routes are rejected', async () => {
  const model = smallModel(), view = model.views[0];
  model.components[0].name = 'Extremely long component wording '.repeat(12);
  await assert.rejects(compose(model, view, new Map()), /LABEL_LONG client/);
  model.components[0].name = 'Client';
  const scene = await compose(model, view, new Map());
  scene.edges[0].points[1].y += 1;
  assert.ok(geometryErrors(scene).some(error => error.startsWith('ROUTE_DIAGONAL')));
});

test('rasterized arrowheads retain both wings in all four directions', async () => {
  const model = smallModel();
  const scene: Scene = { version: 1, id: 'directions', title: 'Arrow directions', question: 'Are both wings visible?',
    width: 480, height: 320, nodes: [], groups: [], memberships: {}, legend: [],
    edges: [
      [{ x: 100, y: 140 }, { x: 180, y: 140 }],
      [{ x: 180, y: 180 }, { x: 100, y: 180 }],
      [{ x: 380, y: 140 }, { x: 380, y: 220 }],
      [{ x: 300, y: 220 }, { x: 300, y: 140 }]
    ].map((points, index) => ({ id: `direction-${index}`, relationship: model.relationships[0], points, crossings: [],
      label: { x: 0, y: 0, width: 0, height: 0, text: '', lines: [] } })) };
  const source = await svg(scene, model), raster = new Resvg(source).render(), pixels = raster.pixels;
  const inkNear = (x: number, y: number): boolean => {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const offset = ((y + dy) * raster.width + x + dx) * 4;
      if (pixels[offset] < 80 && pixels[offset + 2] > 140) return true;
    }
    return false;
  };
  for (const [x, y] of [[167, 135], [167, 145], [113, 175], [113, 185], [375, 207], [385, 207], [295, 153], [305, 153]]) {
    assert.ok(inkNear(x, y), `Missing arrow wing at ${x},${y}`);
  }
  assert.doesNotMatch(source, /marker-end|auto-start-reverse/);
});

test('network routes cross boundaries perpendicularly instead of following their borders', async () => {
  const model = pilot(), view = model.views.find(view => view.kind === 'network')!;
  const scene = await compose(model, view, new Map()), boundary = scene.groups[0];
  assert.deepEqual(geometryErrors(scene), []);
  scene.edges[0].points = [{ x: boundary.x, y: boundary.y + 64 }, { x: boundary.x, y: boundary.y + 96 }];
  assert.ok(geometryErrors(scene).some(error => error.startsWith('ROUTE_BOUNDARY')));
  scene.edges[1].points = structuredClone(scene.edges[0].points);
  assert.ok(geometryErrors(scene).some(error => error.startsWith('ROUTE_SHARED')));
});

test('fresh deliveries preserve prior retouches and block incomplete generation', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-delivery-'));
  try {
    const source = join(directory, 'architecture.json'), original = join(directory, 'first'), next = join(directory, 'second');
    await writeFile(source, json(smallModel()));
    const first = await generate(source, original, join(directory, 'empty-icons'));
    assert.equal((await check(original)).views, 1);
    const editedPath = join(original, 'overview.excalidraw'), edited = (await readFile(editedPath, 'utf8')) + '\n';
    await writeFile(editedPath, edited);
    await assert.rejects(generate(source, original, join(directory, 'empty-icons')), /OUTPUT_EXISTS/);
    const second = await generate(source, next, join(directory, 'empty-icons'));
    assert.deepEqual(second, first);
    assert.equal(await readFile(editedPath, 'utf8'), edited);
    await assert.rejects(check(original), /ARTIFACT_HASH overview.excalidraw/);
    const invalid = smallModel();
    invalid.decisions.push({ id: 'unknown-product', status: 'unresolved', question: 'Which product?', evidence: [] });
    await writeFile(source, json(invalid));
    await assert.rejects(generate(source, join(directory, 'failed'), join(directory, 'empty-icons')), /CLARIFICATION_REQUIRED/);
    assert.ok(!(await readdir(directory)).includes('failed'));
    assert.equal(await readFile(editedPath, 'utf8'), edited);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('a coherently rehashed reversed receipt cannot override the canonical edge direction', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-direction-'));
  try {
    const source = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    await writeFile(source, json(smallModel()));
    await generate(source, output, join(directory, 'empty-icons'));
    const manifest = await readJson<Manifest>(join(output, 'manifest.json'));
    manifest.views[0].edges[0].from = 'worker';
    manifest.views[0].edges[0].to = 'client';
    await writeFile(join(output, 'manifest.json'), json(manifest));
    await assert.rejects(check(output), /CANONICAL_EDGES/);
    manifest.views[0].edges[0].from = 'client';
    manifest.views[0].edges[0].to = 'worker';
    const svgPath = join(output, 'overview.svg');
    const altered = (await readFile(svgPath, 'utf8')).replace('Submit orders', 'Delete orders');
    await writeFile(svgPath, altered);
    const entry = manifest.files.find(file => file.path === 'overview.svg')!;
    entry.bytes = Buffer.byteLength(altered); entry.sha256 = sha256(altered);
    await writeFile(join(output, 'manifest.json'), json(manifest));
    await assert.rejects(check(output), /SVG_FIDELITY/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
