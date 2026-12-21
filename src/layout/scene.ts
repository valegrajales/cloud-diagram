import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs/lib/elk-api.js';
import type { Architecture, Boundary, Icon, LegendEntry, Point, Rect, Scene, SceneEdge, SceneGroup, SceneNode, View } from '../types.js';
import { catalog } from '../catalog.js';
import { BOUNDARY_LABELS, EDGE_LABELS, edgeCaption } from '../presentation.js';
import { fontAsset, measure, wrap, snap } from './text.js';
import { geometryErrors, inflate, intersection, overlaps, perimeter, segmentHits } from './geometry.js';
import { PORT_SPACING, Router, routeBetween } from './router.js';

const elk = new ELK.default();
const size = (value: number): number => Math.ceil(value / 32) * 32;
const SPACING = { siblings: 128, layers: 256, rows: 192, top: 96, side: 64, bottom: 64, label: 12 };
interface Tile extends Rect { id: string; children?: Tile[]; boundary?: Boundary }

function within(model: Architecture, membership: string, ancestor: string): boolean {
  let id: string | undefined = membership;
  while (id) {
    if (id === ancestor) return true;
    id = model.boundaries.find(group => group.id === id)?.parent;
  }
  return false;
}

export async function projectDisplay(model: Architecture, view: View): Promise<{
  nodes: Pick<SceneNode, 'id' | 'lines' | 'serviceLines' | 'ownerLabel' | 'width' | 'height'>[];
  edges: ({ id: string } & Pick<SceneEdge['label'], 'text' | 'lines' | 'width' | 'height'>)[];
  legend: Omit<LegendEntry, 'x' | 'y'>[];
}> {
  const { font } = await fontAsset(), entries = await catalog();
  const selectedGroups = model.boundaries.filter(group => view.groups.includes(group.id));
  const selectedEdges = model.relationships.filter(edge => view.edges.includes(edge.id));
  const nodes = view.nodes.map(id => {
    const component = model.components.find(node => node.id === id)!;
    const product = entries.find(entry => entry.id === component.service)?.name ?? '';
    const lines = wrap(font, component.name, 18, 160);
    const serviceLines = component.kind === 'summary' ? ['Open detail'] :
      product && product.toLowerCase() !== component.name.toLowerCase() ? wrap(font, product, 13, 160) : [];
    if (lines.length > 4 || serviceLines.length > 3) throw new Error(`LABEL_LONG ${id}: shorten the display name or split its explanation; text is never clipped.`);
    const owner = model.owners.find(owner => owner.id === component.owner)!;
    const ownerLabel = selectedGroups.some(group => group.owner === component.owner &&
      component.memberships.some(membership => within(model, membership, group.id))) ? '' : owner.name;
    if (measure(font, ownerLabel, 11) > 224) throw new Error(`LABEL_LONG ${id}/owner: shorten the owner's display name; text is never clipped.`);
    const degree = selectedEdges.filter(edge => edge.from === id || edge.to === id).length;
    const height = size(Math.max(Math.ceil((degree - 1) / 2) * PORT_SPACING * 2 + 64,
      80, 16 + lines.length * 25 + serviceLines.length * 19 + (ownerLabel ? 24 : 12)));
    return { id, lines, serviceLines, ownerLabel, width: 256, height };
  });
  const edges = selectedEdges.map(relationship => {
    const text = edgeCaption(relationship), lines = wrap(font, text, 13, 176);
    if (lines.length > 4) throw new Error(`LABEL_LONG ${relationship.id}: split this operation's explanation without removing its meaning.`);
    return { id: relationship.id, text, lines,
      width: Math.ceil(Math.max(...lines.map(line => measure(font, line, 13)))) + 18, height: lines.length * 18 + 6 };
  });
  const legend = [...new Set(selectedEdges.map(edge => edge.kind))].map(kind => ({
    kind, label: EDGE_LABELS[kind], width: Math.ceil(measure(font, EDGE_LABELS[kind], 12)) + 76, height: 24
  }));
  return { nodes, edges, legend };
}

export function visibleParents(model: Architecture, view: Pick<View, 'groups' | 'nodes'>): Map<string, string | undefined> {
  const selectedGroups = model.boundaries.filter(group => view.groups.includes(group.id));
  const groupMap = new Map(selectedGroups.map(group => [group.id, group]));
  const parentOf = (id: string): string | undefined => {
    let parent = model.boundaries.find(group => group.id === id)?.parent;
    while (parent && !groupMap.has(parent)) parent = model.boundaries.find(group => group.id === parent)?.parent;
    return parent;
  };
  const depth = (id: string): number => { const parent = parentOf(id); return parent ? depth(parent) + 1 : 0; };
  const parentById = new Map<string, string | undefined>();
  selectedGroups.forEach(group => parentById.set(group.id, parentOf(group.id)));
  view.nodes.forEach(nodeId => {
    const node = model.components.find(node => node.id === nodeId)!;
    const scopes = new Set<string>();
    for (const membership of node.memberships) {
      let id: string | undefined = membership;
      while (id) {
        if (groupMap.has(id)) scopes.add(id);
        id = model.boundaries.find(group => group.id === id)?.parent;
      }
    }
    const candidates = [...scopes].sort((a, b) => depth(b) - depth(a) || a.localeCompare(b));
    if (candidates.some(candidate => !within(model, candidates[0], candidate))) {
      throw new Error(`GROUP_AXIS ${node.id}: multiple unrelated selected boundaries compete for visual containment. Choose one axis per view.`);
    }
    parentById.set(node.id, candidates[0]);
  });
  return parentById;
}

export async function compose(model: Architecture, view: View, icons: Map<string, Icon>): Promise<Scene> {
  const { font } = await fontAsset(), display = await projectDisplay(model, view);
  const selectedGroups = model.boundaries.filter(group => view.groups.includes(group.id));
  const nodes: SceneNode[] = display.nodes.map(({ id, lines, serviceLines, ownerLabel, width, height }) => {
    const component = model.components.find(node => node.id === id)!;
    return { id, component, lines, serviceLines, ownerLabel, icon: component.service ? icons.get(component.service) : undefined, x: 0, y: 0, width, height };
  });
  const groupMap = new Map(selectedGroups.map(group => [group.id, group]));
  const selectedEdges = model.relationships.filter(edge => view.edges.includes(edge.id));
  const parentById = visibleParents(model, view);
  const tileMap = new Map<string, Tile>();
  nodes.forEach(node => tileMap.set(node.id, { id: node.id, x: 0, y: 0, width: node.width, height: node.height }));
  selectedGroups.forEach(group => tileMap.set(group.id, { id: group.id, boundary: group, children: [], x: 0, y: 0, width: 0, height: 0 }));
  const immediate = (id: string, parent: string | undefined): string | undefined => {
    if (!tileMap.has(id)) return undefined;
    let current = id;
    while (parentById.get(current) !== parent) {
      const next = parentById.get(current);
      if (!next) return undefined;
      current = next;
    }
    return current;
  };
  async function arrange(parent: string | undefined): Promise<Tile> {
    const children = [...tileMap.values()].filter(tile => parentById.get(tile.id) === parent);
    for (const child of children) if (child.boundary) Object.assign(child, await arrange(child.id));
    if (!children.length) {
      const group = groupMap.get(parent!)!;
      return { id: parent!, boundary: group, children: [], x: 0, y: 0,
        width: size(Math.max(320, measure(font, group.name, 16) + SPACING.side * 2)), height: 192 };
    }
    const links = selectedEdges.map(edge => ({ from: immediate(edge.from, parent), to: immediate(edge.to, parent) }))
      .filter((edge): edge is { from: string; to: string } => !!edge.from && !!edge.to && edge.from !== edge.to);
    const keys = new Set<string>();
    const graph: ElkNode = {
      id: parent ?? 'root',
      layoutOptions: {
        'elk.algorithm': 'layered', 'elk.direction': view.direction,
        'elk.edgeRouting': 'ORTHOGONAL', 'elk.randomSeed': '1',
        'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
        'elk.layered.crossingMinimization.forceNodeModelOrder': 'true',
        'elk.spacing.nodeNode': String(SPACING.siblings), 'elk.spacing.componentComponent': String(SPACING.siblings),
        'elk.layered.spacing.nodeNodeBetweenLayers': String(SPACING.layers),
        'elk.padding': `[top=${SPACING.top},left=${SPACING.side},bottom=${SPACING.bottom},right=${SPACING.side}]`
      },
      children: children.map(child => ({ id: child.id, width: child.width, height: child.height })),
      edges: links.filter(edge => {
        const key = `${edge.from}/${edge.to}`; if (keys.has(key)) return false; keys.add(key); return true;
      }).map((edge, i) => ({ id: `layout-${i}`, sources: [edge.from], targets: [edge.to] }))
    };
    const layout = await elk.layout(graph);
    for (const position of layout.children ?? []) {
      const child = children.find(tile => tile.id === position.id)!;
      child.x = snap(position.x ?? 0); child.y = snap(position.y ?? 0);
    }
    const extentWidth = Math.max(...children.map(c => c.x + c.width));
    const extentHeight = Math.max(...children.map(c => c.y + c.height));
    if (children.length >= 3) {
      const currentWidth = extentWidth + SPACING.side, currentHeight = extentHeight + SPACING.bottom;
      const currentScore = currentWidth * currentHeight * (1 + Math.abs(Math.log((currentWidth / currentHeight) / 1.6)));
      const candidates = [1, 2, 3].filter(columns => columns <= children.length).map(columns => {
        const positions = new Map<string, { x: number; y: number }>();
        let y = SPACING.top, width = 0;
        for (let offset = 0; offset < children.length; offset += columns) {
          const row = children.slice(offset, offset + columns), rowHeight = Math.max(...row.map(child => child.height));
          if (Math.floor(offset / columns) % 2) row.reverse();
          let x = SPACING.side;
          for (const child of row) { positions.set(child.id, { x, y: y + snap((rowHeight - child.height) / 2) }); x += child.width + SPACING.layers; }
          width = Math.max(width, x - SPACING.layers + SPACING.side); y += rowHeight + SPACING.rows;
        }
        const height = y - SPACING.rows + SPACING.bottom, area = width * height;
        return { positions, score: area * (1 + Math.abs(Math.log((width / height) / 1.6))) };
      });
      candidates.sort((a, b) => a.score - b.score);
      if (candidates[0].score < currentScore * .85) {
        for (const child of children) Object.assign(child, candidates[0].positions.get(child.id));
      }
    }
    const boundary = parent ? groupMap.get(parent) : undefined;
    return { id: parent ?? 'root', boundary, children, x: 0, y: 0,
      width: size(Math.max(...children.map(c => c.x + c.width)) + SPACING.side),
      height: size(Math.max(...children.map(c => c.y + c.height)) + SPACING.bottom) };
  }
  const root = await arrange(undefined), groups: SceneGroup[] = [];
  const place = (tile: Tile, x: number, y: number, level: number): void => {
    const tx = x + tile.x, ty = y + tile.y;
    const node = nodes.find(node => node.id === tile.id);
    if (node) { node.x = tx; node.y = ty; }
    if (tile.boundary) groups.push({ id: tile.id, boundary: tile.boundary, x: tx, y: ty, width: tile.width, height: tile.height, depth: level });
    tile.children?.forEach(child => place(child, tx, ty, level + 1));
  };
  place(root, 32, 32, -1);
  const width = snap(root.width + 64), legend: LegendEntry[] = [];
  let legendX = 32, legendY = 0;
  for (const { kind, label, width: entryWidth, height: entryHeight } of display.legend) {
    if (legendX + entryWidth > width - 32) { legendX = 32; legendY += 24; }
    legend.push({ kind, label, x: legendX, y: legendY, width: entryWidth, height: entryHeight });
    legendX += entryWidth;
  }
  const footerHeight = size(legendY + 56), height = snap(root.height + footerHeight);
  legend.forEach(entry => { entry.y += height - footerHeight + 16; });
  if (measure(font, view.title, 20) > width - 64 ||
      measure(font, `${model.status} · ${model.revision} · ${model.date} · ${model.title}`, 12) > width - 64) {
    throw new Error(`LABEL_LONG ${view.id}/title: use a shorter display title or revision; keep the explanation in purpose.`);
  }
  for (const group of groups) {
    const owner = model.owners.find(owner => owner.id === group.boundary.owner)!;
    if (measure(font, group.boundary.name, 16) > group.width - 40 || measure(font, `${BOUNDARY_LABELS[group.boundary.kind]} · ${owner.name}`, 11) > group.width - 40) {
      throw new Error(`LABEL_LONG ${group.id}/header: shorten the boundary or owner display name; text is never clipped.`);
    }
  }
  const obstacles = nodes.map(node => inflate(node, 64));
  const headers = [...groups.map(group => ({ x: group.x + 12, y: group.y + 8, width: group.width - 24, height: 48 })),
    { x: 0, y: 0, width, height: 80 }, { x: 0, y: height - footerHeight, width, height: footerHeight }];
  const router = new Router([...obstacles, ...headers], width, height, groups.flatMap(perimeter));
  const rectangles = new Map<string, Rect & { id: string }>([...nodes, ...groups].map(rect => [rect.id, rect]));
  const ports = new Map<string, number>();
  const edges: SceneEdge[] = [];
  const labels: Rect[] = [];
  for (const relationship of selectedEdges) {
    let points: Point[];
    try { points = routeBetween(router, rectangles.get(relationship.from)!, rectangles.get(relationship.to)!, ports, [...nodes, ...headers, ...labels.map(label => inflate(label, SPACING.label))]); }
    catch (error) {
      throw new Error(`ROUTE ${model.id}/${view.id}/${relationship.id}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: { width, height, nodes: nodes.map(({ id, x, y, width, height }) => ({ id, x, y, width, height })), groups, edges, labels } });
    }
    const edge: SceneEdge = {
      id: relationship.id, relationship,
      points,
      label: { x: 0, y: 0, width: 0, height: 0, text: '', lines: [] }, crossings: []
    };
    const { text, lines, width: labelWidth, height: labelHeight } = display.edges.find(label => label.id === edge.id)!;
    const segments = edge.points.slice(1).map((b, i) => ({ a: edge.points[i], b }))
      .sort((a, b) => (Math.abs(b.b.x - b.a.x) + Math.abs(b.b.y - b.a.y)) - (Math.abs(a.b.x - a.a.x) + Math.abs(a.b.y - a.a.y)));
    let chosen: Rect | undefined;
    for (const { a, b } of segments) {
      const candidates: Rect[] = [];
      const length = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      const ratios = Array.from({ length: Math.max(1, Math.floor(length / 16)) }, (_, index) => (index + 0.5) * 16 / Math.max(16, length))
        .sort((a, b) => Math.abs(a - 0.5) - Math.abs(b - 0.5));
      for (const ratio of ratios) {
        const cx = a.x + (b.x - a.x) * ratio, cy = a.y + (b.y - a.y) * ratio;
        if (a.y === b.y) {
          candidates.push({ x: Math.round(cx - labelWidth / 2), y: cy - labelHeight - SPACING.label, width: labelWidth, height: labelHeight });
          candidates.push({ x: Math.round(cx - labelWidth / 2), y: cy + SPACING.label, width: labelWidth, height: labelHeight });
        } else {
          candidates.push({ x: cx + SPACING.label, y: Math.round(cy - labelHeight / 2), width: labelWidth, height: labelHeight });
          candidates.push({ x: cx - labelWidth - SPACING.label, y: Math.round(cy - labelHeight / 2), width: labelWidth, height: labelHeight });
        }
      }
      chosen = candidates.find(rect => rect.x >= 8 && rect.y >= 8 && rect.x + rect.width <= width - 8 && rect.y + rect.height <= height - 8 &&
        ![...nodes, ...headers, ...labels].some(obstacle => overlaps(rect, obstacle, SPACING.label)) &&
        ![...edges, edge].some(other => other.points.slice(1).some((point, i) => segmentHits(other.points[i], point, inflate(rect, SPACING.label)))));
      if (chosen) break;
    }
    if (!chosen) throw new Error(`LABEL_CORRIDOR ${view.id}/${edge.id}: "${text}" needs ${labelWidth}x${labelHeight}px next to route ${edge.points.map(point => `${point.x},${point.y}`).join(' -> ')}. Split the view or shorten its operation label without losing meaning.`,
      { cause: { width, height, nodes: nodes.map(({ id, x, y, width, height }) => ({ id, x, y, width, height })), headers, labels } });
    edge.label = { ...chosen, text, lines }; labels.push(chosen);
    router.avoid(inflate(chosen, SPACING.label));
    edges.push(edge);
  }
  edges.forEach((edge, index) => {
    for (const previous of edges.slice(0, index)) {
      for (let a = 1; a < edge.points.length; a++) for (let b = 1; b < previous.points.length; b++) {
        const point = intersection(edge.points[a - 1], edge.points[a], previous.points[b - 1], previous.points[b]);
        if (point) edge.crossings.push(point);
      }
    }
  });
  const scene: Scene = { version: 1, id: view.id, title: view.title, question: view.question, width, height, nodes, groups, edges, legend,
    memberships: Object.fromEntries(nodes.map(node => [node.id, node.component.memberships])) };
  const errors = geometryErrors(scene, model);
  if (errors.length) throw new Error(`GEOMETRY ${view.id}: ${errors.join('; ')}. No output published.`);
  return scene;
}
