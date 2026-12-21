import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Architecture, Point, Rect, Scene } from '../src/types.js';
import { sha256 } from '../src/paths.js';

/** Independent browser XML parser: does not call the serializer or its parent projection. */
export async function checkDrawio(page: Page, xml: string, scene: Scene, model: Architecture, svg: string): Promise<void> {
  const parsed = await page.evaluate(({ xml, svg }) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const drawing = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const rects = [...drawing.querySelectorAll('[data-node],[data-group]')].map(group => {
      const rect = group.querySelector('rect')!;
      return { id: group.getAttribute('data-node') ?? group.getAttribute('data-group'),
        x: Number(rect.getAttribute('x')), y: Number(rect.getAttribute('y')),
        width: Number(rect.getAttribute('width')), height: Number(rect.getAttribute('height')) };
    });
    return {
      error: doc.querySelector('parsererror')?.textContent,
      svgError: drawing.querySelector('parsererror')?.textContent, svgRects: rects,
      svgSymbols: [...drawing.querySelectorAll('[data-node]')].map(node => ({
        id: node.getAttribute('data-node'), count: node.querySelector('[data-neutral-symbol]')?.children.length ?? 0
      })),
      svgText: [...drawing.querySelectorAll('text')].flatMap(text =>
        text.querySelectorAll('tspan').length ? [...text.querySelectorAll('tspan')].map(span => span.textContent) : [text.textContent]),
      svgRoutes: [...drawing.querySelectorAll('[data-edge]')].map(edge => ({
        id: edge.getAttribute('data-edge'), path: edge.querySelector('path.edge')!.getAttribute('d')
      })),
      root: doc.documentElement.tagName, diagrams: doc.querySelectorAll('diagram').length,
      title: doc.querySelector('diagram')?.getAttribute('name'),
      width: doc.querySelector('mxGraphModel')?.getAttribute('pageWidth'),
      height: doc.querySelector('mxGraphModel')?.getAttribute('pageHeight'),
      tags: [...new Set([...doc.querySelectorAll('*')].map(e => e.tagName))],
      cells: [...doc.querySelectorAll('mxCell')].map(cell => {
        const geometry = cell.querySelector(':scope > mxGeometry');
        return {
          id: cell.id, parent: cell.getAttribute('parent'), value: cell.getAttribute('value'),
          style: cell.getAttribute('style') ?? '', vertex: cell.getAttribute('vertex'), edge: cell.getAttribute('edge'),
          source: cell.getAttribute('source'), target: cell.getAttribute('target'),
          x: Number(geometry?.getAttribute('x')), y: Number(geometry?.getAttribute('y')),
          width: Number(geometry?.getAttribute('width')), height: Number(geometry?.getAttribute('height')),
          points: [...cell.querySelectorAll('Array[as="points"] > mxPoint')].map(p => ({ x: Number(p.getAttribute('x')), y: Number(p.getAttribute('y')) })),
          attributes: [...cell.attributes].map(a => a.name)
        };
      })
    };
  }, { xml, svg });
  assert.ok(!parsed.error, parsed.error ?? 'XML parse failure');
  assert.ok(!parsed.svgError, parsed.svgError ?? 'SVG parse failure');
  assert.equal(parsed.root, 'mxfile'); assert.equal(parsed.diagrams, 1); assert.equal(parsed.title, scene.title);
  assert.equal(Number(parsed.width), scene.width); assert.equal(Number(parsed.height), scene.height);
  assert.doesNotMatch(xml, /<!DOCTYPE|<!ENTITY|<script|<foreignObject|\b(?:href|link|onclick)=/i);
  assert.ok(parsed.tags.every(tag => ['mxfile', 'diagram', 'mxGraphModel', 'root', 'mxCell', 'mxGeometry', 'Array', 'mxPoint'].includes(tag)));
  const cells = new Map(parsed.cells.map(cell => [cell.id, cell]));
  assert.equal(cells.size, parsed.cells.length);
  const expectedIds = ['0', '1', `title:${scene.id}`, `revision:${scene.id}`,
    ...scene.groups.flatMap(group => ['boundary', 'boundary-label', 'boundary-owner'].map(role => `${role}:${group.id}`)),
    ...scene.nodes.flatMap(node => [`component:${node.id}`, `name:${node.id}`,
      ...(node.serviceLines.length ? [`product:${node.id}`] : []), ...(node.ownerLabel ? [`owner:${node.id}`] : []),
      ...(node.icon ? [`icon:${node.id}`] : Array.from({ length: parsed.svgSymbols.find(symbol => symbol.id === node.id)!.count },
        (_, index) => `symbol:${node.id}:${index}`))]),
    ...scene.edges.flatMap(edge => [`arrow:${edge.id}`, `edge-label:${edge.id}`,
      ...edge.crossings.flatMap((_, index) => [`crossing:${edge.id}:${index}`, `crossing-mask:${edge.id}:${index}`])]),
    ...scene.legend.flatMap(entry => ['legend-line', 'legend-head', 'legend-label'].map(role => `${role}:${entry.kind}`))];
  assert.deepEqual([...cells.keys()].sort(), expectedIds.sort());
  assert.deepEqual(parsed.cells.filter(cell => cell.value).flatMap(cell => cell.value!.split('\n')).sort(), parsed.svgText.sort());
  const style = (id: string): Map<string, string> => new Map(cells.get(id)!.style.split(';').map(part => {
    const index = part.indexOf('='); return [part.slice(0, index), part.slice(index + 1)];
  }));
  const position = (id: string): Point => {
    const cell = cells.get(id)!;
    if (id === '0' || id === '1') return { x: 0, y: 0 };
    const parent = position(cell.parent!);
    return { x: cell.x + parent.x, y: cell.y + parent.y };
  };
  const close = (actual: number, expected: number, context: string): void =>
    assert.ok(Math.abs(actual - expected) < .00001, `${context}: ${actual} != ${expected}`);
  const rectangle = (id: string, expected: Rect): void => {
    const cell = cells.get(id); assert.ok(cell, id);
    const actual = position(id);
    close(actual.x, expected.x, `${id}/x`); close(actual.y, expected.y, `${id}/y`);
    close(cell.width, expected.width, `${id}/width`); close(cell.height, expected.height, `${id}/height`);
  };
  for (const rect of [...scene.nodes, ...scene.groups]) {
    const rendered = parsed.svgRects.find(r => r.id === rect.id);
    assert.ok(rendered, `SVG rectangle ${rect.id}`);
    for (const field of ['x', 'y', 'width', 'height'] as const) close(rendered[field], rect[field], `SVG/${rect.id}/${field}`);
  }
  const scopes = (id: string): string[] => {
    const result = [];
    for (let group = model.boundaries.find(group => group.id === id); group; group = model.boundaries.find(g => g.id === group!.parent)) result.push(group.id);
    return result;
  };
  const expectedParent = (memberships: string[]): string => {
    const visible = new Set(scene.groups.map(g => g.id));
    const candidates = [...new Set(memberships.flatMap(scopes))].filter(id => visible.has(id));
    candidates.sort((a, b) => scopes(b).length - scopes(a).length);
    return candidates.length ? `boundary:${candidates[0]}` : '1';
  };
  assert.deepEqual(parsed.cells.filter(c => c.id.startsWith('component:')).map(c => c.id.slice(10)), scene.nodes.map(n => n.id));
  assert.deepEqual(parsed.cells.filter(c => c.id.startsWith('boundary:')).map(c => c.id.slice(9)).sort(), scene.groups.map(g => g.id).sort());
  assert.deepEqual(parsed.cells.filter(c => c.id.startsWith('arrow:')).map(c => c.id.slice(6)), scene.edges.map(e => e.id));
  for (const cell of parsed.cells) {
    if (cell.id !== '0') assert.ok(cells.has(cell.parent!), `${cell.id}/parent`);
    assert.ok(cell.attributes.every(key => ['id', 'value', 'style', 'vertex', 'edge', 'parent', 'source', 'target'].includes(key)));
    if (cell.style) assert.equal(style(cell.id).get('html'), '0', cell.id);
  }
  for (const group of scene.groups) {
    const id = `boundary:${group.id}`;
    rectangle(id, group);
    assert.equal(cells.get(id)!.parent, expectedParent(group.boundary.parent ? [group.boundary.parent] : []));
    assert.equal(cells.get(`boundary-label:${group.id}`)!.value, group.boundary.name);
  }
  for (const node of scene.nodes) {
    const id = `component:${node.id}`;
    rectangle(id, node);
    assert.equal(cells.get(id)!.parent, expectedParent(node.component.memberships));
    assert.equal(cells.get(`name:${node.id}`)!.value, node.lines.join('\n'));
    assert.equal(cells.get(`name:${node.id}`)!.parent, id);
    assert.equal(cells.get(`product:${node.id}`)?.value ?? '', node.serviceLines.join('\n'));
    assert.equal(cells.get(`owner:${node.id}`)?.value ?? '', node.ownerLabel);
    if (node.icon) {
      const icon = cells.get(`icon:${node.id}`)!; assert.equal(icon.parent, id);
      const image = style(icon.id).get('image')!; assert.match(image, /^data:image\/svg\+xml,[A-Za-z0-9+/]+=*$/);
      assert.equal(sha256(Buffer.from(image.split(',')[1], 'base64')), node.icon.sha256);
      close(icon.width / icon.height, node.icon.aspectRatio, icon.id);
      assert.equal(style(icon.id).get('base64'), undefined);
    }
  }
  for (const edge of scene.edges) {
    const id = `arrow:${edge.id}`, cell = cells.get(id)!, config = style(id);
    const terminal = (semantic: string): string => `${scene.nodes.some(n => n.id === semantic) ? 'component' : 'boundary'}:${semantic}`;
    assert.equal(cell.source, terminal(edge.relationship.from)); assert.equal(cell.target, terminal(edge.relationship.to));
    const parentChain = (id: string): string[] => {
      const result = [];
      for (let parent = cells.get(id)!.parent; parent && parent !== '0'; parent = cells.get(parent)!.parent) result.push(parent);
      return result;
    };
    assert.equal(cell.parent, parentChain(cell.source!).find(parent => parentChain(cell.target!).includes(parent)));
    assert.equal(config.get('edgeStyle'), 'none'); assert.equal(config.get('curved'), '0'); assert.equal(config.get('rounded'), '0');
    assert.equal(config.get('endArrow'), 'open'); assert.equal(config.get('endSize'), '8');
    const anchor = (target: string, prefix: string): Point => {
      const rect = cells.get(target)!, origin = position(target);
      assert.equal(config.get(`${prefix}Perimeter`), '0');
      return { x: origin.x + Number(config.get(`${prefix}X`)) * rect.width, y: origin.y + Number(config.get(`${prefix}Y`)) * rect.height };
    };
    const offset = position(cell.parent!);
    const points = [anchor(cell.source!, 'exit'), ...cell.points.map(p => ({ x: p.x + offset.x, y: p.y + offset.y })), anchor(cell.target!, 'entry')];
    const rendered = parsed.svgRoutes.find(route => route.id === edge.id); assert.ok(rendered, `SVG route ${edge.id}`);
    assert.equal(rendered.path, edge.points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' '));
    assert.equal(points.length, edge.points.length, id);
    points.forEach((point, index) => {
      close(point.x, edge.points[index].x, `${id}/${index}/x`); close(point.y, edge.points[index].y, `${id}/${index}/y`);
    });
    assert.equal(cells.get(`edge-label:${edge.id}`)!.value, edge.label.lines.join('\n'));
    edge.crossings.forEach((point, i) => {
      rectangle(`crossing-mask:${edge.id}:${i}`, { x: point.x - 4, y: point.y - 4, width: 8, height: 8 });
      assert.equal(cells.get(`crossing:${edge.id}:${i}`)!.edge, '1');
      assert.equal(style(`crossing:${edge.id}:${i}`).get('curved'), '1');
    });
  }
}
