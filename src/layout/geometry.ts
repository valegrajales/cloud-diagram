import type { Architecture, Point, Rect, Scene } from '../types.js';
import { CONNECTION } from '../presentation.js';

export interface Segment { a: Point; b: Point }
export function collinearOverlap(a: Point, b: Point, c: Point, d: Point): boolean {
  if (a.x === b.x && c.x === d.x && a.x === c.x) {
    return Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y)) < Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y));
  }
  if (a.y === b.y && c.y === d.y && a.y === c.y) {
    return Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x)) < Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x));
  }
  return false;
}
export function perimeter(rect: Rect): Segment[] {
  const a = { x: rect.x, y: rect.y }, b = { x: rect.x + rect.width, y: rect.y };
  const c = { x: b.x, y: rect.y + rect.height }, d = { x: rect.x, y: c.y };
  return [{ a, b }, { a: b, b: c }, { a: c, b: d }, { a: d, b: a }];
}
export function arrowHead(points: Point[]): Point[] {
  const end = points.at(-1)!, previous = points.at(-2)!;
  const dx = Math.sign(end.x - previous.x), dy = Math.sign(end.y - previous.y);
  const tip = { x: end.x - dx * CONNECTION.tipGap, y: end.y - dy * CONNECTION.tipGap };
  return [
    { x: tip.x - dx * CONNECTION.headLength - dy * CONNECTION.headHalfWidth,
      y: tip.y - dy * CONNECTION.headLength + dx * CONNECTION.headHalfWidth },
    tip,
    { x: tip.x - dx * CONNECTION.headLength + dy * CONNECTION.headHalfWidth,
      y: tip.y - dy * CONNECTION.headLength - dx * CONNECTION.headHalfWidth }
  ];
}

export function overlaps(a: Rect, b: Rect, gap = 0): boolean {
  return a.x < b.x + b.width + gap && a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
}
function contains(parent: Rect, child: Rect): boolean {
  return child.x >= parent.x && child.y >= parent.y &&
    child.x + child.width <= parent.x + parent.width && child.y + child.height <= parent.y + parent.height;
}
export const inflate = (rect: Rect, padding: number): Rect => ({
  x: rect.x - padding, y: rect.y - padding, width: rect.width + padding * 2, height: rect.height + padding * 2
});
export function segmentHits(a: Point, b: Point, box: Rect): boolean {
  if (a.x === b.x) return a.x > box.x && a.x < box.x + box.width &&
    Math.max(a.y, b.y) > box.y && Math.min(a.y, b.y) < box.y + box.height;
  if (a.y === b.y) return a.y > box.y && a.y < box.y + box.height &&
    Math.max(a.x, b.x) > box.x && Math.min(a.x, b.x) < box.x + box.width;
  return true;
}
export function intersection(a: Point, b: Point, c: Point, d: Point): Point | undefined {
  if (a.y === b.y && c.x === d.x && c.x > Math.min(a.x, b.x) && c.x < Math.max(a.x, b.x) &&
      a.y > Math.min(c.y, d.y) && a.y < Math.max(c.y, d.y)) return { x: c.x, y: a.y };
  if (a.x === b.x && c.y === d.y) return intersection(c, d, a, b);
  return undefined;
}
export function simplify(points: Point[]): Point[] {
  return points.filter((point, index) => {
    const previous = points[index - 1], next = points[index + 1];
    if (!previous || !next) return true;
    return !((previous.x === point.x && point.x === next.x) || (previous.y === point.y && point.y === next.y));
  });
}
function onOutline(point: Point, rect: Rect | undefined): boolean {
  if (!rect) return false;
  const right = rect.x + rect.width, bottom = rect.y + rect.height;
  // Match the native editor check's outline gap and interior epsilon.
  const inside = point.x > rect.x + 0.01 && point.x < right - 0.01 &&
    point.y > rect.y + 0.01 && point.y < bottom - 0.01;
  const nearOutline = ((Math.abs(point.x - rect.x) <= 2 || Math.abs(point.x - right) <= 2) &&
    point.y >= rect.y - 2 && point.y <= bottom + 2) ||
    ((Math.abs(point.y - rect.y) <= 2 || Math.abs(point.y - bottom) <= 2) &&
    point.x >= rect.x - 2 && point.x <= right + 2);
  return nearOutline && !inside;
}
function containmentErrors(scene: Scene, model: Architecture): string[] {
  const errors: string[] = [];
  const boundaries = new Map(model.boundaries.map(boundary => [boundary.id, boundary]));
  const components = new Map(model.components.map(component => [component.id, component]));
  const within = (membership: string, ancestor: string): boolean => {
    let id: string | undefined = membership;
    const seen = new Set<string>();
    while (id && !seen.has(id)) {
      if (id === ancestor) return true;
      seen.add(id);
      id = boundaries.get(id)?.parent;
    }
    return false;
  };
  for (let i = 0; i < scene.groups.length; i++) {
    const group = scene.groups[i];
    for (const node of scene.nodes) {
      const member = components.get(node.id)?.memberships.some(membership => within(membership, group.id)) ?? false;
      if (member && !contains(group, node)) errors.push(`NODE_CONTAINMENT ${node.id}/${group.id}`);
      if (!member && overlaps(group, node)) errors.push(`NODE_SCOPE ${node.id}/${group.id}`);
    }
    for (const other of scene.groups.slice(i + 1)) {
      if (within(other.id, group.id)) {
        if (!contains(group, other)) errors.push(`GROUP_CONTAINMENT ${other.id}/${group.id}`);
      } else if (within(group.id, other.id)) {
        if (!contains(other, group)) errors.push(`GROUP_CONTAINMENT ${group.id}/${other.id}`);
      } else if (overlaps(group, other)) errors.push(`GROUP_OVERLAP ${group.id}/${other.id}`);
    }
  }
  return errors;
}
export function geometryErrors(scene: Scene, model?: Architecture): string[] {
  const errors: string[] = model ? containmentErrors(scene, model) : [];
  const borders = scene.groups.flatMap(perimeter);
  const endpoints = new Map([...scene.nodes, ...scene.groups].map(rect => [rect.id, rect]));
  for (let i = 0; i < scene.nodes.length; i++) {
    for (const other of scene.nodes.slice(i + 1)) if (overlaps(scene.nodes[i], other, 8)) errors.push(`NODE_OVERLAP ${scene.nodes[i].id}/${other.id}`);
  }
  for (const edge of scene.edges) {
    if (edge.points.length < 2) errors.push(`ROUTE_EMPTY ${edge.id}`);
    else {
      if (!onOutline(edge.points[0], endpoints.get(edge.relationship.from))) errors.push(`ROUTE_START ${edge.id}/${edge.relationship.from}`);
      if (!onOutline(edge.points.at(-1)!, endpoints.get(edge.relationship.to))) errors.push(`ROUTE_END ${edge.id}/${edge.relationship.to}`);
    }
    for (let i = 1; i < edge.points.length; i++) {
      const a = edge.points[i - 1], b = edge.points[i];
      if (a.x !== b.x && a.y !== b.y) errors.push(`ROUTE_DIAGONAL ${edge.id}`);
      if (borders.some(border => collinearOverlap(a, b, border.a, border.b))) errors.push(`ROUTE_BOUNDARY ${edge.id}`);
      for (const node of scene.nodes) {
        if (node.id !== edge.relationship.from && node.id !== edge.relationship.to && segmentHits(a, b, inflate(node, 4))) errors.push(`ROUTE_NODE ${edge.id}/${node.id}`);
      }
    }
    for (const node of scene.nodes) if (overlaps(edge.label, inflate(node, 4))) errors.push(`LABEL_NODE ${edge.id}/${node.id}`);
    for (const other of scene.edges) {
      if (edge.id >= other.id) continue;
      if (overlaps(edge.label, other.label, 6)) errors.push(`LABEL_OVERLAP ${edge.id}/${other.id}`);
      for (let i = 1; i < edge.points.length; i++) for (let j = 1; j < other.points.length; j++) {
        if (collinearOverlap(edge.points[i - 1], edge.points[i], other.points[j - 1], other.points[j])) errors.push(`ROUTE_SHARED ${edge.id}/${other.id}`);
      }
    }
    for (const other of scene.edges) {
      if (edge.id === other.id) continue;
      for (let i = 1; i < other.points.length; i++) if (segmentHits(other.points[i - 1], other.points[i], edge.label)) errors.push(`LABEL_ROUTE ${edge.id}/${other.id}`);
    }
  }
  for (const node of scene.nodes) {
    if (node.x < 0 || node.y < 0 || node.x + node.width > scene.width || node.y + node.height > scene.height) errors.push(`NODE_BOUNDS ${node.id}`);
  }
  return [...new Set(errors)];
}
