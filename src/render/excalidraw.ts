import type { Architecture, Point, Rect, Scene } from '../types.js';
import { ENGINE_ID, sha256 } from '../paths.js';
import { BOUNDARY_LABELS, boundaryStyle, cardStyle, edgeStyle, COLORS, CONNECTION, neutralSymbol } from '../presentation.js';
import { arrowHead } from '../layout/geometry.js';

export interface ExElement extends Rect {
  id: string;
  type: string;
  [key: string]: unknown;
}
export interface ExcalidrawFile {
  type: 'excalidraw';
  version: 2;
  source: string;
  elements: ExElement[];
  appState: { viewBackgroundColor: string; gridSize: null };
  files: Record<string, { id: string; dataURL: string; mimeType: string; created: number; lastRetrieved: number }>;
}
type ElementRole = 'title' | 'revision' | 'legend-line' | 'legend-head' | 'legend-label' |
  'boundary' | 'boundary-label' | 'boundary-owner' | 'component' | 'icon' | 'symbol' |
  'name' | 'product' | 'owner' | 'arrow' | 'edge-label' | 'crossing';
export const nativeId = (role: ElementRole, semanticId: string): string => `${role}:${semanticId}`;

export function nativeArrowPoints(points: Point[]): Point[] {
  const end = points.at(-1)!, previous = points.at(-2)!, tail = CONNECTION.headLength * 2;
  if (Math.hypot(end.x - previous.x, end.y - previous.y) <= tail) return points;
  // Excalidraw sizes native arrowheads from half the final segment's length.
  return [...points.slice(0, -1), {
    x: end.x - Math.sign(end.x - previous.x) * tail, y: end.y - Math.sign(end.y - previous.y) * tail
  }, end];
}

export function excalidraw(scene: Scene, model: Architecture): ExcalidrawFile {
  const elements: ExElement[] = [], files: ExcalidrawFile['files'] = {};
  const base = (role: ElementRole, semanticId: string, type: string, rect: Rect, groupIds: string[] = []): ExElement => {
    const id = nativeId(role, semanticId);
    return {
      id, type, x: rect.x, y: rect.y, width: rect.width, height: rect.height,
      angle: 0, strokeColor: COLORS.border, backgroundColor: 'transparent',
      fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100,
      groupIds, frameId: null, index: null, roundness: null, seed: parseInt(sha256(id).slice(0, 7), 16),
      version: 1, versionNonce: 0, isDeleted: false, boundElements: [], updated: 1, link: null, locked: false,
      customData: { semanticId, role }
    };
  };
  const text = (role: ElementRole, semanticId: string, value: string, rect: Rect, fontSize: number, groupIds: string[] = [], containerId: string | null = null): ExElement => ({
    ...base(role, semanticId, 'text', rect, groupIds), text: value, originalText: value, fontSize, fontFamily: 2,
    strokeColor: '#000000', textAlign: 'left', verticalAlign: 'top', containerId, autoResize: false,
    lineHeight: 1.4
  });
  elements.push(text('title', scene.id, scene.title, { x: 32, y: 12, width: scene.width - 64, height: 32 }, 20));
  elements.push(text('revision', scene.id, `${model.status} · ${model.revision} · ${model.date} · ${model.title}`,
    { x: 32, y: 40, width: scene.width - 64, height: 24 }, 12));
  for (const entry of scene.legend) {
    const points = [{ x: entry.x, y: entry.y + 10 }, { x: entry.x + 42, y: entry.y + 10 }], style = edgeStyle(entry.kind);
    elements.push({ ...base('legend-line', entry.kind, 'line', { x: entry.x, y: entry.y + 10, width: 42, height: 0 }),
      points: [[0, 0], [42, 0]], strokeColor: style.color, strokeWidth: CONNECTION.width, strokeStyle: style.dash ? 'dashed' : 'solid' });
    const head = arrowHead(points), start = head[0];
    elements.push({ ...base('legend-head', entry.kind, 'line', { x: start.x, y: start.y, width: CONNECTION.headLength, height: CONNECTION.headHalfWidth * 2 }),
      points: head.map(point => [point.x - start.x, point.y - start.y]), strokeColor: style.color, strokeWidth: CONNECTION.width });
    elements.push(text('legend-label', entry.kind, entry.label, { x: entry.x + 52, y: entry.y, width: entry.width - 52, height: 24 }, 12));
  }
  for (const group of scene.groups) {
    const style = boundaryStyle(group.boundary.kind);
    elements.push({ ...base('boundary', group.id, 'rectangle', group), strokeColor: style.color, strokeWidth: style.width, strokeStyle: style.dash ? 'dashed' : 'solid',
      customData: { semanticId: group.id, kind: 'boundary', boundaryKind: group.boundary.kind } });
    const owner = model.owners.find(owner => owner.id === group.boundary.owner)!.name;
    elements.push(text('boundary-label', group.id, group.boundary.name,
      { x: group.x + 20, y: group.y + 10, width: group.width - 40, height: 25 }, 16));
    elements.push(text('boundary-owner', group.id, `${BOUNDARY_LABELS[group.boundary.kind]} · ${owner}`,
      { x: group.x + 20, y: group.y + 34, width: group.width - 40, height: 20 }, 11));
  }
  for (const node of scene.nodes) {
    const groupIds = [`resource:${node.id}`], style = cardStyle(node.component.kind);
    elements.push({ ...base('component', node.id, 'rectangle', node, groupIds), backgroundColor: COLORS.surface, strokeColor: style.color, strokeStyle: style.dash ? 'dashed' : 'solid',
      roundness: { type: 3 }, customData: { semanticId: node.id, kind: 'component', service: node.component.service ?? null } });
    if (node.icon) {
      const fileId = node.icon.sha256.slice(0, 40);
      files[fileId] = { id: fileId, dataURL: node.icon.dataUrl, mimeType: 'image/svg+xml', created: 1, lastRetrieved: 1 };
      const width = node.icon.aspectRatio >= 1 ? 48 : 48 * node.icon.aspectRatio;
      const height = node.icon.aspectRatio >= 1 ? 48 / node.icon.aspectRatio : 48;
      elements.push({ ...base('icon', node.id, 'image', { x: node.x + 16 + (48 - width) / 2, y: node.y + 20 + (48 - height) / 2, width, height }, groupIds),
        fileId, status: 'saved', scale: [1, 1], crop: null, customData: { semanticId: node.id, icon: node.icon.id, sha256: node.icon.sha256 } });
    } else {
      neutralSymbol(node.component.kind).forEach((shape, index) => {
        if (shape.type === 'line') {
          const first = shape.points[0];
          elements.push({ ...base('symbol', `${node.id}:${index}`, 'line', {
            x: node.x + 16 + first.x, y: node.y + 20 + first.y,
            width: Math.max(...shape.points.map(p => p.x)) - Math.min(...shape.points.map(p => p.x)),
            height: Math.max(...shape.points.map(p => p.y)) - Math.min(...shape.points.map(p => p.y))
          }, groupIds), strokeColor: COLORS.muted, strokeWidth: 1.5, customData: { semanticId: node.id, role: 'symbol', index },
          points: shape.points.map(point => [point.x - first.x, point.y - first.y]) });
        } else elements.push({ ...base('symbol', `${node.id}:${index}`, shape.type, {
          x: node.x + 16 + shape.x, y: node.y + 20 + shape.y, width: shape.width, height: shape.height
        }, groupIds), backgroundColor: COLORS.surface, strokeColor: COLORS.muted, strokeWidth: 1.5,
        customData: { semanticId: node.id, role: 'symbol', index } });
      });
    }
    const nameRect = { x: node.x + 80, y: node.y + 10, width: 160, height: node.lines.length * 27 };
    elements.push(text('name', node.id, node.lines.join('\n'), nameRect, 18, groupIds));
    if (node.serviceLines.length) elements.push(text('product', node.id, node.serviceLines.join('\n'),
      { x: node.x + 80, y: node.y + 14 + node.lines.length * 25, width: 160, height: node.serviceLines.length * 20 }, 13, groupIds));
    if (node.ownerLabel) elements.push(text('owner', node.id, node.ownerLabel,
      { x: node.x + 16, y: node.y + node.height - 28, width: 224, height: 20 }, 11, groupIds));
  }
  const byId = new Map(elements.map(element => [element.id, element]));
  const endpointId = (id: string): string => nativeId(scene.nodes.some(node => node.id === id) ? 'component' : 'boundary', id);
  const binding = (semanticId: string, point: Point, adjacent: Point) => {
    const elementId = endpointId(semanticId);
    const target = byId.get(elementId)!;
    const focus = point.y === adjacent.y
      ? Math.sign(adjacent.x - point.x) * (point.y - target.y - target.height / 2) / (target.height / 2)
      : -Math.sign(adjacent.y - point.y) * (point.x - target.x - target.width / 2) / (target.width / 2);
    // A zero gap makes native Excalidraw move the endpoint inside the shape.
    return { elementId, focus, gap: 1 };
  };
  for (const edge of scene.edges) {
    const start = edge.points[0];
    const points = nativeArrowPoints(edge.points).map(point => [point.x - start.x, point.y - start.y]);
    const style = edgeStyle(edge.relationship.kind);
    elements.push({
      ...base('arrow', edge.id, 'arrow', { x: start.x, y: start.y,
        width: Math.max(...edge.points.map(p => p.x)) - Math.min(...edge.points.map(p => p.x)),
        height: Math.max(...edge.points.map(p => p.y)) - Math.min(...edge.points.map(p => p.y)) }),
      points, strokeColor: style.color, strokeWidth: CONNECTION.width,
      strokeStyle: ['dns-link', 'identity', 'telemetry'].includes(edge.relationship.kind) ? 'dotted' : style.dash ? 'dashed' : 'solid',
      startBinding: binding(edge.relationship.from, start, edge.points[1]),
      endBinding: binding(edge.relationship.to, edge.points.at(-1)!, edge.points.at(-2)!),
      startArrowhead: null, endArrowhead: 'arrow', elbowed: false,
      customData: { semanticId: edge.id, from: edge.relationship.from, to: edge.relationship.to, kind: edge.relationship.kind }
    });
    for (const id of [edge.relationship.from, edge.relationship.to]) {
      const target = byId.get(endpointId(id))!;
      (target.boundElements as { id: string; type: string }[]).push({ id: nativeId('arrow', edge.id), type: 'arrow' });
    }
    elements.push(text('edge-label', edge.id, edge.label.lines.join('\n'), { ...edge.label, height: edge.label.height + 4 }, 13));
    edge.crossings.forEach((point, i) => {
      elements.push({ ...base('crossing', `${edge.id}:${i}`, 'ellipse',
        { x: point.x - CONNECTION.crossingRadius, y: point.y - CONNECTION.crossingRadius,
          width: CONNECTION.crossingRadius * 2, height: CONNECTION.crossingRadius * 2 }),
        backgroundColor: COLORS.surface, strokeColor: style.color, strokeWidth: CONNECTION.width,
        customData: { semanticId: edge.id, crossing: 'not-a-junction', edge: edge.id } });
    });
  }
  return { type: 'excalidraw', version: 2, source: ENGINE_ID, elements,
    appState: { viewBackgroundColor: COLORS.surface, gridSize: null }, files };
}
