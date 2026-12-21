import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { base, mainframe, netapp, pilot } from '../examples/scenarios.js';
import { check, generate, type Manifest } from '../src/delivery.js';
import { geometryErrors } from '../src/layout/geometry.js';
import { compose } from '../src/layout/scene.js';
import { json, readJson, sha256 } from '../src/paths.js';
import { excalidraw } from '../src/render/excalidraw.js';
import { drawio } from '../src/render/drawio.js';
import { png } from '../src/render/png.js';
import { svg } from '../src/render/svg.js';
import type { Architecture, Scene } from '../src/types.js';
import { validate } from '../src/validate.js';
import { html } from '../src/viewer/html.js';

function containmentModel(): Architecture {
  const model = base('containment', 'Containment', 'https://example.invalid/reference');
  model.boundaries = [
    { id: 'outer', name: 'Subscription', kind: 'subscription', owner: 'workload', evidence: ['requirements'] },
    { id: 'middle', name: 'Resources', kind: 'resource-group', parent: 'outer', owner: 'workload', evidence: ['requirements'] },
    { id: 'inner', name: 'Application scope', kind: 'functional', parent: 'middle', owner: 'workload', evidence: ['requirements'] },
    { id: 'sibling', name: 'Other application', kind: 'functional', parent: 'middle', owner: 'workload', evidence: ['requirements'] },
    { id: 'elsewhere', name: 'Separate scope', kind: 'functional', owner: 'workload', evidence: ['requirements'] }
  ];
  model.components = [{
    id: 'member', name: 'Worker', kind: 'application', role: 'Confirmed custom component',
    owner: 'workload', memberships: ['inner'], evidence: ['requirements']
  }];
  model.views = [{
    id: 'overview', title: 'Containment', question: 'Which scope contains the worker?', kind: 'overview',
    nodes: ['member'], groups: ['outer'], edges: [], flows: [], direction: 'RIGHT'
  }];
  return model;
}

async function edgeFreeScene(model: Architecture): Promise<Scene> {
  assert.deepEqual(await validate(model), []);
  const scene = structuredClone(await compose(model, model.views[0], new Map()));
  assert.deepEqual(scene.edges, []);
  assert.deepEqual(geometryErrors(scene, model), []);
  return scene;
}

test('edge-free node containment follows canonical memberships through omitted boundaries', async () => {
  const model = containmentModel(), scene = await edgeFreeScene(model), group = scene.groups[0];
  group.x = scene.width + 32;
  scene.width = group.x + group.width + 32;
  scene.nodes[0].component.memberships = [];
  scene.memberships.member = [];
  assert.deepEqual(geometryErrors(scene), []);
  assert.deepEqual(geometryErrors(scene, model), ['NODE_CONTAINMENT member/outer']);
});

test('node containment checks the entire rectangle without imposing extra padding', async () => {
  const model = containmentModel(), original = await edgeFreeScene(model);
  for (const axis of ['x', 'y'] as const) for (const side of ['start', 'end'] as const) {
    const scene = structuredClone(original), node = scene.nodes[0], group = scene.groups[0];
    const extent = axis === 'x' ? 'width' : 'height';
    node[axis] = side === 'start' ? group[axis] - 1 : group[axis] + group[extent] - node[extent] + 1;
    assert.deepEqual(geometryErrors(scene), []);
    assert.deepEqual(geometryErrors(scene, model), ['NODE_CONTAINMENT member/outer'], `${axis}/${side}`);
  }
  const scene = structuredClone(original), node = scene.nodes[0], group = scene.groups[0];
  node.x = group.x; node.y = group.y;
  assert.deepEqual(geometryErrors(scene, model), []);
});

test('child boundaries retain canonical ancestors through omitted intermediate boundaries', async () => {
  const model = containmentModel();
  model.components[0].memberships = [];
  model.views[0].groups = ['outer', 'inner'];
  const scene = await edgeFreeScene(model), child = scene.groups.find(group => group.id === 'inner')!;
  child.y = scene.height + 32;
  scene.height = child.y + child.height + 32;
  child.boundary.parent = 'elsewhere';
  child.depth = 0;
  assert.deepEqual(geometryErrors(scene), []);
  assert.deepEqual(geometryErrors(scene, model), ['GROUP_CONTAINMENT inner/outer']);
});

test('unrelated selected scopes cannot contain a node already in its correct canonical scopes', async () => {
  const model = containmentModel();
  model.views[0].groups = ['outer', 'inner', 'elsewhere'];
  const scene = await edgeFreeScene(model), node = scene.nodes[0];
  const unrelated = scene.groups.find(group => group.id === 'elsewhere')!;
  Object.assign(unrelated, { x: node.x - 1, y: node.y - 1, width: node.width + 2, height: node.height + 2 });
  node.component.memberships.push('elsewhere');
  scene.memberships.member = ['inner', 'elsewhere'];
  assert.deepEqual(geometryErrors(scene), []);
  const errors = geometryErrors(scene, model);
  assert.ok(errors.includes('NODE_SCOPE member/elsewhere'), errors.join('; '));
  assert.ok(!errors.some(error => error.startsWith('NODE_CONTAINMENT')), errors.join('; '));
});

test('selected scopes cannot contain a canonically unscoped node', async () => {
  const model = containmentModel();
  model.components[0].memberships = [];
  model.views[0].groups = ['elsewhere'];
  const scene = await edgeFreeScene(model), node = scene.nodes[0], group = scene.groups[0];
  Object.assign(group, { x: node.x - 1, y: node.y - 1, width: node.width + 2, height: node.height + 2 });
  assert.deepEqual(geometryErrors(scene), []);
  assert.deepEqual(geometryErrors(scene, model), ['NODE_SCOPE member/elsewhere']);
});

test('selected sibling scopes cannot nest despite forged scene parent metadata', async () => {
  const model = containmentModel();
  model.components[0].memberships = [];
  model.views[0].groups = ['outer', 'inner', 'sibling'];
  const scene = await edgeFreeScene(model), inner = scene.groups.find(group => group.id === 'inner')!;
  const sibling = scene.groups.find(group => group.id === 'sibling')!;
  Object.assign(sibling, { x: inner.x, y: inner.y, width: inner.width, height: inner.height });
  sibling.boundary.parent = 'inner';
  sibling.depth = inner.depth + 1;
  assert.deepEqual(geometryErrors(scene), []);
  assert.deepEqual(geometryErrors(scene, model), ['GROUP_OVERLAP inner/sibling']);
});

test('multi-scope memberships constrain only selected scopes and their canonical ancestry', async () => {
  for (const groups of [[], ['outer'], ['inner'], ['outer', 'inner'], ['elsewhere']]) {
    const model = containmentModel();
    model.components[0].memberships = ['inner', 'outer', 'elsewhere'];
    model.views[0].groups = groups;
    await edgeFreeScene(model);
  }
  const model = containmentModel();
  model.components[0].memberships = ['outer'];
  model.views[0].groups = ['outer', 'inner'];
  await edgeFreeScene(model);
});

test('normal generated compound layouts satisfy canonical containment', async () => {
  for (const build of [pilot, mainframe, netapp]) {
    const model = build();
    for (const view of model.views) {
      const scene = await compose(model, view, new Map());
      assert.deepEqual(geometryErrors(scene, model), [], `${model.id}/${view.id}`);
    }
  }
});

test('regenerated formats and hashes cannot hide edge-free containment changes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-containment-delivery-'));
  try {
    const model = containmentModel(), source = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    await writeFile(source, json(model));
    await generate(source, output, join(directory, 'empty-icons'));
    const scene = await readJson<Scene>(join(output, 'overview.scene.json'));
    scene.groups[0].x = scene.width + 32;
    scene.width = scene.groups[0].x + scene.groups[0].width + 32;
    const drawing = await svg(scene, model), raster = await png(drawing), editable = excalidraw(scene, model);
    const replacements = new Map<string, string | Buffer>([
      ['overview.scene.json', json(scene)], ['overview.svg', drawing], ['overview.png', raster],
      ['overview.excalidraw', json(editable)],
      ['overview.drawio', drawio(scene, model)],
      ['index.html', html(model, [{ scene, svg: drawing, png: raster, excalidraw: editable, drawio: drawio(scene, model) }])]
    ]);
    const manifest = await readJson<Manifest>(join(output, 'manifest.json'));
    for (const [path, content] of replacements) {
      await writeFile(join(output, path), content);
      const entry = manifest.files.find(file => file.path === path)!;
      entry.bytes = Buffer.byteLength(content); entry.sha256 = sha256(content);
    }
    await writeFile(join(output, 'manifest.json'), json(manifest));
    await assert.rejects(check(output), /GEOMETRY overview: .*NODE_CONTAINMENT member\/outer/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
