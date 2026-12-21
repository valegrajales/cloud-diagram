import { constants } from 'node:fs';
import { access, copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ENGINE_ID, ROOT, json, readJson, sha256 } from './paths.js';
import { assertArchitecture } from './validate.js';
import { loadIcons } from './catalog.js';
import { compose, projectDisplay } from './layout/scene.js';
import { geometryErrors } from './layout/geometry.js';
import { svg } from './render/svg.js';
import { png } from './render/png.js';
import { drawio } from './render/drawio.js';
import { excalidraw, nativeArrowPoints, nativeId, type ExcalidrawFile } from './render/excalidraw.js';
import { html, type ViewArtifact } from './viewer/html.js';
import type { Architecture, IconLock, Scene } from './types.js';

export interface Manifest {
  version: 1;
  engine: string;
  modelSha256: string;
  catalogSha256: string;
  fontSha256: string;
  views: { id: string; nodes: string[]; edges: { id: string; from: string; to: string; kind: string }[]; width: number; height: number }[];
  files: { path: string; sha256: string; bytes: number }[];
}
const exists = async (path: string): Promise<boolean> => {
  try { await access(path); return true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw error; }
};
export async function generate(source: string, destination: string, cache: string): Promise<Manifest> {
  const output = resolve(destination);
  if (await exists(output)) throw new Error(`OUTPUT_EXISTS ${output}: choose a new directory. Prior exports and manual edits are immutable.`);
  const sourceBytes = await readFile(source);
  const model = await assertArchitecture(JSON.parse(sourceBytes.toString('utf8')));
  const icons = await loadIcons(model.components.flatMap(node => node.service ? [node.service] : []), cache);
  const artifacts: ViewArtifact[] = [];
  for (const view of model.views) {
    const scene = await compose(model, view, icons), drawing = await svg(scene, model);
    artifacts.push({ scene, svg: drawing, png: await png(drawing), excalidraw: excalidraw(scene, model), drawio: drawio(scene, model) });
  }
  const files = new Map<string, Buffer>();
  const add = (path: string, content: string | Buffer): void => { files.set(path, Buffer.isBuffer(content) ? content : Buffer.from(content)); };
  add('architecture.json', sourceBytes);
  for (const artifact of artifacts) {
    const id = artifact.scene.id;
    add(`${id}.svg`, artifact.svg); add(`${id}.png`, artifact.png); add(`${id}.excalidraw`, json(artifact.excalidraw));
    add(`${id}.drawio`, artifact.drawio);
    add(`${id}.scene.json`, json({
      ...artifact.scene, nodes: artifact.scene.nodes.map(node => ({
        ...node, icon: node.icon ? { id: node.icon.id, sha256: node.icon.sha256, dataUrl: node.icon.dataUrl, aspectRatio: node.icon.aspectRatio } : undefined
      }))
    }));
  }
  add('index.html', html(model, artifacts));
  const manifest: Manifest = {
    version: 1, engine: ENGINE_ID, modelSha256: sha256(sourceBytes),
    catalogSha256: sha256(await readFile(join(ROOT, 'catalog', 'icons.lock.json'))),
    fontSha256: sha256(await readFile(join(ROOT, 'assets', 'NotoSans-Regular.ttf'))),
    views: artifacts.map(({ scene }) => ({ id: scene.id, nodes: scene.nodes.map(node => node.id),
      edges: scene.edges.map(edge => ({ id: edge.id, from: edge.relationship.from, to: edge.relationship.to, kind: edge.relationship.kind })),
      width: scene.width, height: scene.height })),
    files: [...files].map(([path, bytes]) => ({ path, sha256: sha256(bytes), bytes: bytes.length }))
  };
  await mkdir(dirname(output), { recursive: true });
  const stage = join(dirname(output), `.cloud-diagram-${randomUUID()}.staging`);
  await mkdir(stage);
  let created = false;
  const copied: string[] = [];
  try {
    for (const [path, content] of files) await writeFile(join(stage, path), content, { flag: 'wx' });
    await writeFile(join(stage, 'manifest.json'), json(manifest), { flag: 'wx' });
    await check(stage);
    await mkdir(output);
    created = true;
    for (const path of [...files.keys(), 'manifest.json']) {
      await copyFile(join(stage, path), join(output, path), constants.COPYFILE_EXCL); copied.push(path);
    }
    await check(output);
  } catch (error) {
    if (created) {
      for (const path of copied) {
        const current = await readFile(join(output, path));
        const expected = path === 'manifest.json' ? Buffer.from(json(manifest)) : files.get(path)!;
        if (current.equals(expected)) await rm(join(output, path));
      }
      if ((await readdir(output)).length === 0) await rm(output, { recursive: true });
    }
    throw error;
  } finally { await rm(stage, { recursive: true, force: true }); }
  return manifest;
}

function assertEqual(actual: unknown, expected: unknown, code: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${code}: topology or geometry differs from the canonical model.`);
}
function assertExcalidraw(file: ExcalidrawFile, scene: Scene): void {
  if (file.type !== 'excalidraw' || file.version !== 2) throw new Error(`EXCALIDRAW_FORMAT ${scene.id}`);
  const elements = new Map(file.elements.map(element => [element.id, element]));
  if (elements.size !== file.elements.length) throw new Error(`EXCALIDRAW_ID ${scene.id}: native element IDs must be unique.`);
  const endpointId = (id: string): string => nativeId(scene.nodes.some(node => node.id === id) ? 'component' : 'boundary', id);
  for (const node of scene.nodes) {
    const element = elements.get(nativeId('component', node.id));
    if (!element || element.type !== 'rectangle') throw new Error(`EXCALIDRAW_NODE ${node.id}`);
    for (const field of ['x', 'y', 'width', 'height'] as const) if (element[field] !== node[field]) throw new Error(`EXCALIDRAW_GEOMETRY ${node.id}/${field}`);
    const label = elements.get(nativeId('name', node.id));
    if (!label || label.text !== node.lines.join('\n') || !label.width || !label.height) throw new Error(`EXCALIDRAW_TEXT ${node.id}`);
    if (node.icon) {
      const image = elements.get(nativeId('icon', node.id)), asset = file.files[String(image?.fileId)];
      if (!image || image.type !== 'image' || !asset || sha256(Buffer.from(asset.dataURL.split(',')[1], 'base64')) !== node.icon.sha256) throw new Error(`EXCALIDRAW_ICON ${node.id}`);
    }
  }
  for (const edge of scene.edges) {
    const arrowId = nativeId('arrow', edge.id), element = elements.get(arrowId);
    const start = element?.startBinding as { elementId: string } | undefined;
    const end = element?.endBinding as { elementId: string } | undefined;
    if (element?.type !== 'arrow' || start?.elementId !== endpointId(edge.relationship.from) || end?.elementId !== endpointId(edge.relationship.to)) throw new Error(`EXCALIDRAW_BINDING ${edge.id}`);
    for (const id of [edge.relationship.from, edge.relationship.to]) {
      const bound = elements.get(endpointId(id))?.boundElements as { id: string; type: string }[] | undefined;
      if (!bound?.some(binding => binding.id === arrowId && binding.type === 'arrow')) throw new Error(`EXCALIDRAW_RECIPROCAL ${edge.id}/${id}`);
    }
    const startPoint = edge.points[0];
    assertEqual(element.points, nativeArrowPoints(edge.points).map(point => [point.x - startPoint.x, point.y - startPoint.y]), `EXCALIDRAW_ROUTE ${edge.id}`);
  }
  for (const element of file.elements) {
    if (element.type === 'text' && (element.strokeColor !== '#000000' || element.width <= 0 || element.height <= 0)) throw new Error(`EXCALIDRAW_TEXT ${element.id}`);
  }
}
export async function check(directory: string): Promise<{ views: number; files: number; checks: string[] }> {
  const manifest = await readJson<Manifest>(join(directory, 'manifest.json'));
  if (manifest.version !== 1 || typeof manifest.engine !== 'string' || !Array.isArray(manifest.files) || !Array.isArray(manifest.views)) throw new Error('MANIFEST_FORMAT: unsupported or malformed manifest.');
  if (manifest.engine !== ENGINE_ID) throw new Error(`ENGINE_VERSION: this delivery records ${manifest.engine}; check it with its original engine, not ${ENGINE_ID}. Preserve the history and generate a new directory for the current version.`);
  const paths = new Set<string>();
  for (const file of manifest.files) {
    if (file.path !== basename(file.path) || !/^[a-z][a-z0-9.-]+$/.test(file.path) || paths.has(file.path)) throw new Error(`MANIFEST_PATH ${file.path}: unsafe or duplicate path.`);
    paths.add(file.path);
    const bytes = await readFile(join(directory, file.path));
    if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error(`ARTIFACT_HASH ${file.path}: edited or corrupted. Preserve edits and regenerate into another directory.`);
  }
  const source = await readFile(join(directory, 'architecture.json'));
  if (sha256(source) !== manifest.modelSha256) throw new Error('MODEL_HASH: canonical source differs from the delivery receipt.');
  if (sha256(await readFile(join(ROOT, 'catalog', 'icons.lock.json'))) !== manifest.catalogSha256) throw new Error('CATALOG_VERSION: check with the catalog version pinned by this delivery.');
  if (sha256(await readFile(join(ROOT, 'assets', 'NotoSans-Regular.ttf'))) !== manifest.fontSha256) throw new Error('FONT_VERSION: check with the font version pinned by this delivery.');
  const lock = await readJson<IconLock>(join(ROOT, 'catalog', 'icons.lock.json'));
  const model: Architecture = await assertArchitecture(JSON.parse(source.toString('utf8')));
  assertEqual(manifest.views.map(view => view.id), model.views.map(view => view.id), 'VIEW_SET');
  const page = await readFile(join(directory, 'index.html'), 'utf8');
  const payloadPattern = /<script type="application\/json" id="architecture-data">([\s\S]*?)<\/script>/;
  const data = page.match(payloadPattern);
  if (!data) throw new Error('HTML_PAYLOAD: missing offline model.');
  const embedded = JSON.parse(data[1]) as { views: { id: string; svg: string; png: string; excalidraw: ExcalidrawFile; drawio: string }[] };
  const artifacts: ViewArtifact[] = [];
  // Display text is escaped, not a resource; exact page parity is checked below.
  const shell = html({ ...model, title: '', revision: '' }, []).replace(payloadPattern, '');
  if (/https?:\/\/|file:\/\//.test(shell.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''))) throw new Error('HTML_EXTERNAL: viewer shell references an external URL.');
  assertEqual(embedded.views.map(view => view.id), model.views.map(view => view.id), 'HTML_VIEWS');
  for (const view of model.views) {
    const receipt = manifest.views.find(item => item.id === view.id)!;
    assertEqual([...receipt.nodes].sort(), [...view.nodes].sort(), `VIEW_NODES ${view.id}`);
    assertEqual(receipt.edges.map(edge => edge.id).sort(), [...view.edges].sort(), `VIEW_EDGES ${view.id}`);
    const expectedEdges = model.relationships.filter(edge => view.edges.includes(edge.id));
    assertEqual(receipt.edges, expectedEdges.map(edge => ({ id: edge.id, from: edge.from, to: edge.to, kind: edge.kind })), `CANONICAL_EDGES ${view.id}`);
    const scene = await readJson<Scene>(join(directory, `${view.id}.scene.json`));
    const errors = geometryErrors(scene, model);
    if (errors.length) throw new Error(`GEOMETRY ${view.id}: ${errors.join('; ')}`);
    assertEqual(scene.nodes.map(node => node.id), receipt.nodes, `SCENE_NODES ${view.id}`);
    assertEqual(scene.nodes.map(node => node.component), view.nodes.map(id => model.components.find(node => node.id === id)), `CANONICAL_NODES ${view.id}`);
    assertEqual(scene.groups.map(group => group.id).sort(), [...view.groups].sort(), `CANONICAL_GROUPS ${view.id}`);
    for (const group of scene.groups) assertEqual(group.boundary, model.boundaries.find(boundary => boundary.id === group.id), `CANONICAL_BOUNDARY ${group.id}`);
    assertEqual(scene.edges.map(edge => edge.relationship), expectedEdges, `CANONICAL_RELATIONSHIPS ${view.id}`);
    const display = await projectDisplay(model, view);
    assertEqual({ id: scene.id, title: scene.title, question: scene.question },
      { id: view.id, title: view.title, question: view.question }, `CANONICAL_VIEW_DISPLAY ${view.id}`);
    assertEqual(scene.nodes.map(({ id, lines, serviceLines, ownerLabel, width, height }) => ({ id, lines, serviceLines, ownerLabel, width, height })),
      display.nodes, `CANONICAL_NODE_DISPLAY ${view.id}`);
    assertEqual(scene.edges.map(({ id, label }) => ({ id, text: label.text, lines: label.lines, width: label.width, height: label.height })),
      display.edges, `CANONICAL_EDGE_DISPLAY ${view.id}`);
    assertEqual(scene.legend.map(({ kind, label, width, height }) => ({ kind, label, width, height })),
      display.legend, `CANONICAL_LEGEND_DISPLAY ${view.id}`);
    for (const node of scene.nodes) {
      if (!node.component.service && node.icon) throw new Error(`ICON_UNEXPECTED ${node.id}`);
      if (node.component.service) {
        const expected = lock.assets[node.component.service];
        if (!expected || node.icon?.id !== node.component.service || node.icon.sha256 !== expected.sha256 ||
            sha256(Buffer.from(node.icon.dataUrl.split(',')[1] ?? '', 'base64')) !== expected.sha256) throw new Error(`ICON_ORIGINAL ${node.id}`);
      }
    }
    assertEqual(scene.edges.map(edge => ({ id: edge.id, from: edge.relationship.from, to: edge.relationship.to, kind: edge.relationship.kind })), receipt.edges, `SCENE_EDGES ${view.id}`);
    const drawing = await readFile(join(directory, `${view.id}.svg`), 'utf8');
    if (drawing !== await svg(scene, model)) throw new Error(`SVG_FIDELITY ${view.id}: drawing does not match the shared scene.`);
    const svgNodes = [...drawing.matchAll(/data-node="([^"]+)"/g)].map(match => match[1]);
    assertEqual(svgNodes, receipt.nodes, `SVG_NODES ${view.id}`);
    const svgEdges = [...drawing.matchAll(/data-edge="([^"]+)" data-from="([^"]+)" data-to="([^"]+)" data-kind="([^"]+)"/g)]
      .map(match => ({ id: match[1], from: match[2], to: match[3], kind: match[4] }));
    assertEqual(svgEdges, receipt.edges, `SVG_EDGES ${view.id}`);
    const raster = await readFile(join(directory, `${view.id}.png`));
    if (raster.readUInt32BE(16) !== scene.width || raster.readUInt32BE(20) !== scene.height || !raster.equals(await png(drawing))) throw new Error(`PNG_FIDELITY ${view.id}: not the exact rasterization of the supplied SVG.`);
    const editable = await readJson<ExcalidrawFile>(join(directory, `${view.id}.excalidraw`));
    assertExcalidraw(editable, scene);
    assertEqual(editable, excalidraw(scene, model), `EXCALIDRAW_FIDELITY ${view.id}`);
    const pageView = embedded.views.find(item => item.id === view.id);
    const nativeXml = await readFile(join(directory, `${view.id}.drawio`), 'utf8');
    assertEqual(nativeXml, drawio(scene, model), `DRAWIO_FIDELITY ${view.id}`);
    if (!pageView || pageView.svg !== drawing || pageView.png !== `data:image/png;base64,${raster.toString('base64')}`) throw new Error(`HTML_FIDELITY ${view.id}`);
    assertEqual(pageView.excalidraw, editable, `HTML_EXCALIDRAW ${view.id}`);
    assertEqual(pageView.drawio, nativeXml, `HTML_DRAWIO ${view.id}`);
    artifacts.push({ scene, svg: drawing, png: raster, excalidraw: editable, drawio: nativeXml });
  }
  const expectedFiles = ['architecture.json', 'index.html', ...model.views.flatMap(view =>
    ['svg', 'png', 'excalidraw', 'drawio', 'scene.json'].map(extension => `${view.id}.${extension}`))].sort();
  assertEqual([...paths].sort(), expectedFiles, 'ARTIFACT_SET');
  // Accept pre-download viewers only when their complete HTML matches the original template.
  if (page !== html(model, artifacts) && page !== html(model, artifacts, false)) throw new Error('HTML_FIDELITY: viewer does not match the accepted model and exports.');
  return { views: manifest.views.length, files: manifest.files.length + 1,
    checks: ['source', 'hashes', 'view-selection', 'geometry', 'directed-topology', 'icon-bytes', 'native-bindings', 'drawio-canonical', 'png-raster-fidelity', 'offline-html-parity'] };
}
