import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { base, mainframe, netapp, pilot, polyglot } from '../examples/scenarios.js';
import { compose } from '../src/layout/scene.js';
import { geometryErrors, inflate, overlaps, segmentHits, simplify } from '../src/layout/geometry.js';
import { Router, port, routeBetween } from '../src/layout/router.js';
import { generate, check, type Manifest } from '../src/delivery.js';
import { ROOT, json, readJson, sha256 } from '../src/paths.js';
import { svg } from '../src/render/svg.js';
import { png } from '../src/render/png.js';
import { excalidraw, type ExcalidrawFile } from '../src/render/excalidraw.js';
import { drawio } from '../src/render/drawio.js';
import { html } from '../src/viewer/html.js';
import { Resvg } from '@resvg/resvg-js';
import type { Rect, Scene } from '../src/types.js';
import { validate } from '../src/validate.js';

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
  for (const build of [pilot, mainframe, netapp, polyglot]) {
    const model = build();
    for (const view of model.views) {
      const first = await compose(model, view, new Map()), second = await compose(model, view, new Map());
      assert.deepEqual(first, second, `${model.id}/${view.id}`);
      assert.deepEqual(geometryErrors(first), []);
      assert.ok(first.nodes.every(node => node.width % 32 === 0 && node.height % 32 === 0));
    }
  }
});

test('default layouts reserve breathing room in both directions and inside boundaries', async () => {
  for (const direction of ['RIGHT', 'DOWN'] as const) {
    const model = smallModel(), view = model.views[0];
    view.direction = direction;
    const scene = await compose(model, view, new Map()), [from, to] = scene.nodes;
    const gap = direction === 'RIGHT' ? to.x - from.x - from.width : to.y - from.y - from.height;
    assert.ok(gap >= 256, `${direction}: only ${gap}px between connected components`);
    model.boundaries = [{ id: 'scope', name: 'Workload scope', kind: 'resource-group', owner: 'workload', evidence: ['requirements'] }];
    model.components.forEach(node => { node.memberships = ['scope']; });
    view.groups = ['scope'];
    const contained = await compose(model, view, new Map()), group = contained.groups[0];
    for (const node of contained.nodes) {
      assert.ok(node.x - group.x >= 64 && group.x + group.width - node.x - node.width >= 64);
      assert.ok(node.y - group.y >= 96 && group.y + group.height - node.y - node.height >= 64);
    }
    assert.deepEqual(geometryErrors(contained, model), []);
  }
});

test('disconnected components retain the same default sibling breathing room', async () => {
  for (const direction of ['RIGHT', 'DOWN'] as const) {
    const model = smallModel(), view = model.views[0];
    model.relationships = [];
    view.edges = [];
    view.direction = direction;
    const scene = await compose(model, view, new Map()), [a, b] = scene.nodes;
    const dx = Math.max(a.x - b.x - b.width, b.x - a.x - a.width, 0);
    const dy = Math.max(a.y - b.y - b.height, b.y - a.y - a.height, 0);
    assert.ok(Math.hypot(dx, dy) >= 128, `${direction}: independent components are only ${Math.hypot(dx, dy)}px apart`);
    assert.deepEqual(geometryErrors(scene, model), []);
  }
});

test('compact dense layouts keep row spacing and operation labels clear of every route', async () => {
  for (const [model, id] of [[netapp(), 'overview'], [polyglot(), 'domain-services']] as const) {
    const scene = await compose(model, model.views.find(view => view.id === id)!, new Map());
    for (let i = 0; i < scene.nodes.length; i++) for (const other of scene.nodes.slice(i + 1)) {
      const node = scene.nodes[i];
      if (node.x < other.x + other.width && other.x < node.x + node.width) {
        const gap = Math.max(other.y - node.y - node.height, node.y - other.y - other.height);
        assert.ok(gap >= 192, `${model.id}: ${node.id}/${other.id} only ${gap}px apart`);
      }
    }
    for (const edge of scene.edges) {
      assert.ok(scene.nodes.every(node => !overlaps(edge.label, node, 12)), `${edge.id}: label crowds a component`);
      for (const route of scene.edges) for (let i = 1; i < route.points.length; i++) {
        assert.ok(!segmentHits(route.points[i - 1], route.points[i], inflate(edge.label, 12)),
          `${edge.id}: label crowds route ${route.id}`);
      }
    }
    assert.deepEqual(geometryErrors(scene, model), []);
  }
});

test('parallel routes and repeated same-side ports keep separate 32px lanes', async () => {
  for (const vertical of [false, true]) {
    const router = new Router([], 640, 640);
    router.reserve(vertical ? [{ x: 128, y: 64 }, { x: 128, y: 512 }] : [{ x: 64, y: 128 }, { x: 512, y: 128 }]);
    const route = router.route(vertical ? { x: 144, y: 64 } : { x: 64, y: 144 },
      vertical ? { x: 144, y: 512 } : { x: 512, y: 144 });
    assert.ok(route);
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      if (vertical && a.x === b.x) assert.ok(Math.abs(a.x - 128) >= 32);
      if (!vertical && a.y === b.y) assert.ok(Math.abs(a.y - 128) >= 32);
    }
  }
  for (const direction of ['RIGHT', 'DOWN'] as const) {
    const model = smallModel(), view = model.views[0];
    view.direction = direction;
    model.relationships = ['submit', 'acknowledge', 'query'].map(id => ({
      ...model.relationships[0], id, label: id
    }));
    view.edges = model.relationships.map(edge => edge.id);
    const scene = await compose(model, view, new Map());
    const ports = scene.edges.map(edge => edge.points[0]);
    for (let i = 0; i < ports.length; i++) for (const other of ports.slice(i + 1)) {
      assert.ok(Math.hypot(ports[i].x - other.x, ports[i].y - other.y) >= 32);
    }
    assert.deepEqual(geometryErrors(scene, model), []);
  }
});

test('fallback ports retain an open center corridor after another same-side connection', () => {
  for (const vertical of [false, true]) {
    const orient = (rect: Rect): Rect => vertical ?
      { x: rect.y, y: rect.x, width: rect.height, height: rect.width } : rect;
    const from = { id: 'from', ...orient({ x: 64, y: 64, width: 256, height: 224 }) };
    const to = { id: 'to', ...orient({ x: 576, y: 64, width: 256, height: 224 }) };
    const obstacles = [from, to, ...[
      { x: 0, y: 0, width: 384, height: 64 },
      { x: 0, y: 64, width: 64, height: 224 },
      { x: 0, y: 288, width: 384, height: 64 },
      { x: 336, y: 64, width: 32, height: 96 },
      { x: 336, y: 192, width: 32, height: 16 },
      { x: 336, y: 240, width: 32, height: 48 }
    ].map(orient)];
    const router = new Router(obstacles, vertical ? 352 : 896, vertical ? 896 : 352);
    const sourceSide = vertical ? 'bottom' : 'right', targetSide = vertical ? 'top' : 'left';
    const previousFrom = port(from, sourceSide, 48), previousTo = port(to, targetSide, 48);
    router.reserve([previousFrom.point, previousTo.point]);
    router.protectPort(previousFrom.point, previousFrom.stub);
    router.protectPort(previousTo.point, previousTo.stub);
    const ports = new Map([[`from/${sourceSide}`, 1], [`to/${targetSide}`, 1]]);
    const centerFrom = port(from, sourceSide, 0), centerTo = port(to, targetSide, 0);
    assert.ok(router.portAvailable(centerFrom.point, centerFrom.stub));
    assert.ok(router.portAvailable(centerTo.point, centerTo.stub));
    const points = routeBetween(router, from, to, ports, obstacles);
    assert.deepEqual(points, [centerFrom.point, centerTo.point]);
    assert.ok(Math.hypot(points[0].x - previousFrom.point.x, points[0].y - previousFrom.point.y) >= 32);
  }
});

test('connections, legend and selection use restrained strokes without losing native bindings', async () => {
  const model = smallModel(), scene = await compose(model, model.views[0], new Map());
  const source = await svg(scene, model), drawing = excalidraw(scene, model);
  const strokes = [...source.matchAll(/class="(?:edge|arrowhead)"[^>]*stroke-width="([^"]+)"/g)].map(match => Number(match[1]));
  assert.equal(strokes.length, 4);
  assert.ok(strokes.every(width => width === 1.25));
  assert.match(source, /\.traced\{stroke-width:2\}/);
  const arrow = drawing.elements.find(element => element.type === 'arrow')!;
  assert.equal(arrow.strokeWidth, 1.25);
  assert.equal(arrow.endArrowhead, 'arrow');
  assert.ok(arrow.startBinding && arrow.endBinding);
  const points = arrow.points as [number, number][];
  assert.deepEqual(simplify(points.map(([x, y]) => ({ x: arrow.x + x, y: arrow.y + y }))), scene.edges[0].points);
  const last = points.at(-1)!, previous = points.at(-2)!;
  assert.ok(Math.hypot(last[0] - previous[0], last[1] - previous[1]) <= 16, 'Native arrowhead must not expand to 25px');
  for (const element of drawing.elements.filter(element => element.id.startsWith('legend-line:') || element.id.startsWith('legend-head:'))) {
    assert.equal(element.strokeWidth, 1.25);
  }
});

test('native connectors preserve straight SVG segments and every bend without smoothing or automatic routing', async () => {
  const model = pilot(), view = model.views.find(view => view.kind === 'network')!;
  const scene = await compose(model, view, new Map()), source = await svg(scene, model), drawing = excalidraw(scene, model);
  assert.ok(scene.edges.some(edge => simplify(edge.points).length >= 4), 'Exercise a route with multiple turns');
  for (const element of drawing.elements.filter(element => element.type === 'arrow' || element.type === 'line')) {
    assert.equal(element.roundness, null, `${element.id}: matching points must not conceal curved segments`);
    assert.equal(element.roughness, 0, `${element.id}: segments must not be hand-drawn`);
    if (element.type === 'arrow') assert.equal(element.elbowed, false, `${element.id}: preserve the supplied route`);
  }
  for (const edge of scene.edges) {
    const arrow = drawing.elements.find(element => element.id === `arrow:${edge.id}`)!;
    const points = (arrow.points as [number, number][]).map(([x, y]) => ({ x: arrow.x + x, y: arrow.y + y }));
    assert.deepEqual(simplify(points), simplify(edge.points), edge.id);
    const path = edge.points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
    assert.ok(source.includes(`id="edge-${scene.id}-${edge.id}" d="${path}"`), edge.id);
  }
});

test('delivery rejects smoothed or automatically routed native connectors even when points and receipt hashes match', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-native-straight-'));
  try {
    const source = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    await writeFile(source, json(smallModel()));
    const manifest = await generate(source, output, join(directory, 'empty-icons'));
    const path = join(output, 'overview.excalidraw'), original = await readJson<ExcalidrawFile>(path);
    for (const [type, field, value] of [
      ['arrow', 'roundness', { type: 2 }], ['line', 'roundness', { type: 2 }],
      ['arrow', 'roughness', 1], ['arrow', 'elbowed', true]
    ] as const) {
      const altered = structuredClone(original), element = altered.elements.find(element => element.type === type)!;
      element[field] = value;
      assert.deepEqual(altered.elements.map(element => element.points), original.elements.map(element => element.points));
      const bytes = json(altered), entry = manifest.files.find(file => file.path === 'overview.excalidraw')!;
      entry.bytes = Buffer.byteLength(bytes); entry.sha256 = sha256(bytes);
      await writeFile(path, bytes); await writeFile(join(output, 'manifest.json'), json(manifest));
      await assert.rejects(check(output), /EXCALIDRAW_FIDELITY overview/, `${type}/${field}`);
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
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

test('route endpoints stay on their declared outlines within native coordinate tolerances', async () => {
  const model = smallModel(), original = await compose(model, model.views[0], new Map());
  for (const index of [0, original.edges[0].points.length - 1]) {
    for (const [offset, valid] of [[1, true], [-0.005, true], [-1, false], [3, false]] as const) {
      const scene = structuredClone(original), points = scene.edges[0].points;
      const point = points[index], adjacent = points[index === 0 ? 1 : index - 1];
      point.x += Math.sign(adjacent.x - point.x) * offset;
      point.y += Math.sign(adjacent.y - point.y) * offset;
      const errors = geometryErrors(scene), code = index === 0 ? 'ROUTE_START' : 'ROUTE_END';
      if (valid) assert.deepEqual(errors, [], `${code}/${offset}`);
      else assert.ok(errors.some(error => error.startsWith(code)), `${code}/${offset}: ${errors.join('; ')}`);
    }
  }
  const scene = structuredClone(original), source = scene.nodes.find(node => node.id === 'client')!;
  const point = scene.edges[0].points[0];
  if (point.x === source.x || point.x === source.x + source.width) point.y = source.y - 3;
  else point.x = source.x - 3;
  assert.ok(geometryErrors(scene).some(error => error.startsWith('ROUTE_START')));
});

test('selected containment rejects unrelated scopes even at different depths', async () => {
  const model = smallModel(), view = model.views[0];
  model.boundaries = [
    { id: 'subscription', name: 'Subscription', kind: 'subscription', owner: 'workload', evidence: ['requirements'] },
    { id: 'resources', name: 'Resources', kind: 'resource-group', parent: 'subscription', owner: 'workload', evidence: ['requirements'] },
    { id: 'network', name: 'Network', kind: 'vnet', owner: 'platform', evidence: ['requirements'] }
  ];
  model.components[0].memberships = ['resources', 'network'];
  view.groups = model.boundaries.map(boundary => boundary.id);
  assert.deepEqual(await validate(model), []);
  await assert.rejects(compose(model, view, new Map()), /GROUP_AXIS client/);
  view.groups = ['subscription', 'resources'];
  const scene = await compose(model, view, new Map());
  assert.deepEqual(geometryErrors(scene), []);
  const node = scene.nodes.find(node => node.id === 'client')!;
  for (const group of scene.groups) {
    assert.ok(node.x > group.x && node.y > group.y &&
      node.x + node.width < group.x + group.width && node.y + node.height < group.y + group.height);
  }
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
  for (const [x, y] of [[171, 137], [171, 143], [109, 177], [109, 183], [377, 211], [383, 211], [297, 149], [303, 149]]) {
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

test('delivery provenance follows the package version and rejects another engine without editing artifacts', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-engine-version-'));
  try {
    const source = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    await writeFile(source, json(smallModel()));
    const manifest = await generate(source, output, join(directory, 'empty-icons'));
    const metadata = await readJson<{ version: string }>(join(ROOT, 'package.json'));
    const editablePath = join(output, 'overview.excalidraw'), editableBytes = await readFile(editablePath);
    assert.equal(manifest.engine, `cloud-diagram/${metadata.version}`);
    assert.equal((JSON.parse(editableBytes.toString('utf8')) as ExcalidrawFile).source, manifest.engine);
    assert.equal((await check(output)).views, 1);
    manifest.engine = 'cloud-diagram/0.0.0';
    await writeFile(join(output, 'manifest.json'), json(manifest));
    await assert.rejects(check(output), /ENGINE_VERSION:.*original engine/);
    assert.ok((await readFile(editablePath)).equals(editableBytes));
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('URL-like display text stays offline and altered resource references are rejected', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-display-url-'));
  try {
    const model = smallModel(), source = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    model.title = 'https://api.example';
    model.revision = 'file://revision';
    await writeFile(source, json(model));
    await generate(source, output, join(directory, 'empty-icons'));
    assert.equal((await check(output)).views, 1);
    const pagePath = join(output, 'index.html'), page = await readFile(pagePath, 'utf8');
    assert.match(page, /<h1>https:\/\/api\.example<\/h1>/);
    const altered = page.replace('</head>', '<script src="https://example.invalid/remote.js"></script></head>');
    await writeFile(pagePath, altered);
    const manifest = await readJson<Manifest>(join(output, 'manifest.json'));
    const entry = manifest.files.find(file => file.path === 'index.html')!;
    entry.bytes = Buffer.byteLength(altered); entry.sha256 = sha256(altered);
    await writeFile(join(output, 'manifest.json'), json(manifest));
    await assert.rejects(check(output), /HTML_EXTERNAL|HTML_FIDELITY/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('native elements stay unique when semantic IDs overlap other entity and decoration IDs', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-native-ids-'));
  try {
    const model = smallModel(), source = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    model.components[1].id = 'name-client';
    model.relationships[0].id = 'client';
    model.relationships[0].to = 'name-client';
    model.boundaries = [{ id: 'view-title', name: 'Resource scope', kind: 'resource-group', owner: 'workload', evidence: ['requirements'] }];
    model.components[0].memberships = ['view-title'];
    model.views[0].nodes = ['client', 'name-client'];
    model.views[0].edges = ['client'];
    model.views[0].groups = ['view-title'];
    assert.deepEqual(await validate(model), []);
    await writeFile(source, json(model));
    await generate(source, output, join(directory, 'empty-icons'));
    assert.equal((await check(output)).views, 1);
    const drawing = await readJson<ExcalidrawFile>(join(output, 'overview.excalidraw'));
    assert.equal(new Set(drawing.elements.map(element => element.id)).size, drawing.elements.length);
    const arrow = drawing.elements.find(element => element.type === 'arrow')!;
    assert.deepEqual(arrow.customData, { semanticId: 'client', from: 'client', to: 'name-client', kind: 'request' });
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

test('coherently regenerated exports cannot hide reversed route points', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-reversed-route-'));
  try {
    const model = smallModel(), source = join(directory, 'architecture.json'), output = join(directory, 'delivery');
    await writeFile(source, json(model));
    await generate(source, output, join(directory, 'empty-icons'));
    const scene = await readJson<Scene>(join(output, 'overview.scene.json'));
    scene.edges[0].points.reverse();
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
    await assert.rejects(check(output), /GEOMETRY overview: .*ROUTE_START submit\/client.*ROUTE_END submit\/worker/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
