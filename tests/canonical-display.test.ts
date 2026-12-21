import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { base } from '../examples/scenarios.js';
import { check, generate, type Manifest } from '../src/delivery.js';
import { fontAsset, measure, wrap } from '../src/layout/text.js';
import { json, readJson, sha256 } from '../src/paths.js';
import { svg } from '../src/render/svg.js';
import { png } from '../src/render/png.js';
import { excalidraw } from '../src/render/excalidraw.js';
import { drawio } from '../src/render/drawio.js';
import { html } from '../src/viewer/html.js';
import type { Architecture, Scene } from '../src/types.js';

function displayModel(): Architecture {
  const model = base('canonical-display', 'Order processing', 'https://example.invalid/reference');
  model.components = ['client', 'worker'].map(id => ({
    id, name: id === 'client' ? 'Client order application' : 'Order worker', kind: 'application',
    role: 'Confirmed custom component', owner: id === 'client' ? 'workload' : 'platform',
    memberships: [], evidence: ['requirements']
  }));
  model.relationships = [{ id: 'submit', from: 'client', to: 'worker', kind: 'request',
    label: 'Submit orders', protocol: 'HTTPS', access: 'private', optional: true, evidence: ['requirements'] }];
  model.views = [{ id: 'overview', title: 'Order flow', question: 'Who submits orders?', kind: 'overview',
    nodes: ['client', 'worker'], groups: [], edges: ['submit'], flows: [], direction: 'RIGHT' }];
  return model;
}

async function rerender(directory: string, model: Architecture, scene: Scene): Promise<void> {
  const drawing = await svg(scene, model), raster = await png(drawing), editable = excalidraw(scene, model);
  const replacements = new Map<string, string | Buffer>([
    [`${scene.id}.scene.json`, json(scene)], [`${scene.id}.svg`, drawing], [`${scene.id}.png`, raster],
    [`${scene.id}.excalidraw`, json(editable)],
    [`${scene.id}.drawio`, drawio(scene, model)],
    ['index.html', html(model, [{ scene, svg: drawing, png: raster, excalidraw: editable, drawio: drawio(scene, model) }])]
  ]);
  const manifest = await readJson<Manifest>(join(directory, 'manifest.json'));
  for (const [path, content] of replacements) {
    await writeFile(join(directory, path), content);
    const entry = manifest.files.find(file => file.path === path)!;
    entry.bytes = Buffer.byteLength(content); entry.sha256 = sha256(content);
  }
  await writeFile(join(directory, 'manifest.json'), json(manifest));
}

test('coherently rerendered and rehashed exports cannot override canonical display fields', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-canonical-display-'));
  try {
    const model = displayModel(), source = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    await writeFile(source, json(model));
    await generate(source, output, join(directory, 'empty-icons'));
    assert.equal((await check(output)).views, 1);
    const original = await readJson<Scene>(join(output, 'overview.scene.json'));
    const canonicalSource = await readFile(join(output, 'architecture.json'));
    const { font } = await fontAsset();
    const cases: { name: string; mutate: (scene: Scene) => void }[] = [
      { name: 'node name', mutate: scene => { scene.nodes[0].lines = ['Intruder']; } },
      { name: 'product label', mutate: scene => { scene.nodes[1].serviceLines = ['Azure Blob Storage']; } },
      { name: 'owner label', mutate: scene => { scene.nodes[0].ownerLabel = 'Another team'; } },
      { name: 'edge caption', mutate: scene => {
        const text = 'Delete orders', lines = wrap(font, text, 13, 176);
        Object.assign(scene.edges[0].label, { text, lines,
          width: Math.ceil(Math.max(...lines.map(line => measure(font, line, 13)))) + 18, height: lines.length * 18 + 6 });
      } },
      { name: 'omitted owner', mutate: scene => { scene.nodes[0].ownerLabel = ''; } },
      { name: 'name wrapping', mutate: scene => { scene.nodes[0].lines = [scene.nodes[0].lines.join(' ')]; } },
      { name: 'caption tooltip only', mutate: scene => { scene.edges[0].label.text = 'Delete orders'; } },
      { name: 'caption modifiers', mutate: scene => { scene.edges[0].label.lines = ['Submit orders']; } },
      { name: 'caption wrapping', mutate: scene => { scene.edges[0].label.lines = [scene.edges[0].label.lines.join(' ')]; } },
      { name: 'caption measurements', mutate: scene => { scene.edges[0].label.width = 1; scene.edges[0].label.height = 1; } },
      { name: 'node measurements', mutate: scene => { scene.nodes[1].width -= 32; scene.nodes[1].height -= 32; } },
      { name: 'view title', mutate: scene => { scene.title = 'Another solution'; } },
      { name: 'view question', mutate: scene => { scene.question = 'Who deletes orders?'; } },
      { name: 'legend label', mutate: scene => { scene.legend[0].label = 'Read'; } },
      { name: 'legend kind', mutate: scene => { scene.legend[0].kind = 'read'; } }
    ];
    assert.ok(original.nodes[0].lines.length > 1);
    assert.ok(original.edges[0].label.lines.length > 1);
    for (const { name, mutate } of cases) await t.test(name, async () => {
      const scene = structuredClone(original);
      mutate(scene);
      await rerender(output, model, scene);
      assert.deepEqual(await readFile(join(output, 'architecture.json')), canonicalSource);
      await assert.rejects(check(output), /CANONICAL_.*DISPLAY/);
    });
    await rerender(output, model, original);
    assert.equal((await check(output)).views, 1);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('valid summaries and view-specific inherited owner labels still pass delivery checks', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-owner-display-'));
  try {
    const model = displayModel(), source = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    model.boundaries = [
      { id: 'subscription', name: 'Workload scope', kind: 'subscription', owner: 'workload', evidence: ['requirements'] },
      { id: 'resources', name: 'Application resources', kind: 'resource-group', parent: 'subscription', owner: 'platform', evidence: ['requirements'] }
    ];
    model.components.forEach(component => { component.memberships = ['resources']; });
    model.components.push({ id: 'summary', name: 'Order details', kind: 'summary', role: 'Open the worker detail',
      owner: 'workload', memberships: ['resources'], members: ['worker'], detailView: 'detail', evidence: ['requirements'] });
    model.views[0].nodes.push('summary');
    model.views[0].groups = ['subscription'];
    model.views.push({ ...model.views[0], id: 'detail', title: 'Worker detail', kind: 'data',
      nodes: ['client', 'worker'], groups: [] });
    await writeFile(source, json(model));
    await generate(source, output, join(directory, 'empty-icons'));
    const overview = await readJson<Scene>(join(output, 'overview.scene.json'));
    const detail = await readJson<Scene>(join(output, 'detail.scene.json'));
    assert.equal(overview.nodes.find(node => node.id === 'client')!.ownerLabel, '');
    assert.equal(overview.nodes.find(node => node.id === 'worker')!.ownerLabel, 'Platform team');
    assert.deepEqual(overview.nodes.find(node => node.id === 'summary')!.serviceLines, ['Open detail']);
    assert.equal(detail.nodes.find(node => node.id === 'client')!.ownerLabel, 'Workload team');
    assert.equal((await check(output)).views, 2);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
