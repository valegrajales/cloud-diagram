import type { Architecture, Point, Rect, Scene } from '../types.js';
import { escapeXml, sha256 } from '../paths.js';
import { visibleParents } from '../layout/scene.js';
import { arrowHead } from '../layout/geometry.js';
import { BOUNDARY_LABELS, COLORS, CONNECTION, boundaryStyle, cardStyle, edgeStyle, neutralSymbol } from '../presentation.js';

type Role = 'boundary' | 'boundary-label' | 'boundary-owner' | 'component' | 'icon' | 'symbol' |
  'name' | 'product' | 'owner' | 'arrow' | 'edge-label' | 'crossing' | 'crossing-mask' | 'title' | 'revision' |
  'legend-line' | 'legend-head' | 'legend-label';
export const drawioId = (role: Role, id: string): string => `${role}:${id}`;
export const DRAWIO_HEADER = '<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="cloud-diagram" compressed="false">';
export const DRAWIO_FOOTER = '</mxfile>\n';

function xml(value: string): string {
  for (const char of value) {
    const code = char.codePointAt(0)!;
    if (!(code === 9 || code === 10 || code === 13 || code >= 32 && code <= 0xd7ff ||
        code >= 0xe000 && code <= 0xfffd || code >= 0x10000 && code <= 0x10ffff)) {
      throw new Error('DRAWIO_XML_TEXT: XML 1.0 cannot represent this character; remove invalid control characters.');
    }
  }
  return escapeXml(value).replace(/\n/g, '&#xa;').replace(/\r/g, '&#xd;').replace(/\t/g, '&#x9;');
}
const number = (value: number): string => {
  if (!Number.isFinite(value)) throw new Error('DRAWIO_GEOMETRY: all coordinates must be finite.');
  return String(value);
};
const stroke = (color: string, width: number, dash = ''): string =>
  `strokeColor=${color === 'transparent' ? 'none' : color};strokeWidth=${width};dashed=${dash ? 1 : 0};${dash ? `dashPattern=${dash};fixDash=1;` : ''}`;
const lineStyle = 'edgeStyle=none;curved=0;rounded=0;html=0;startArrow=none;endArrow=none;';

/** Uncompressed, single-view native objects. Only visible presentation data is serialized. */
export function drawio(scene: Scene, model: Architecture): string {
  const cells: string[] = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>'];
  const parents = visibleParents(model, { nodes: scene.nodes.map(n => n.id), groups: scene.groups.map(g => g.id) });
  const rects = new Map<string, Rect>([...scene.groups, ...scene.nodes].map(item => [item.id, item]));
  const endpoint = (id: string): string => drawioId(scene.nodes.some(n => n.id === id) ? 'component' : 'boundary', id);
  const parentId = (id: string): string => parents.get(id) ? endpoint(parents.get(id)!) : '1';
  const origin = (id?: string): Point => id ? rects.get(id)! : { x: 0, y: 0 };
  const geometry = (rect: Rect): string => `<mxGeometry x="${number(rect.x)}" y="${number(rect.y)}" width="${number(rect.width)}" height="${number(rect.height)}" as="geometry"/>`;
  const vertex = (role: Role, id: string, parent: string, rect: Rect, style: string, value = ''): void => {
    cells.push(`<mxCell id="${xml(drawioId(role, id))}" value="${xml(value)}" style="${xml(style)}" vertex="1" parent="${xml(parent)}">${geometry(rect)}</mxCell>`);
  };
  const text = (role: Role, id: string, parent: string, value: string, rect: Rect, size: number, color = COLORS.ink, background = 'none'): void =>
    vertex(role, id, parent, rect, `text;html=0;whiteSpace=wrap;overflow=hidden;align=left;verticalAlign=top;spacing=0;fontFamily=Noto Sans;fontSize=${size};fontColor=${color};strokeColor=none;fillColor=${background};`, value);
  const polyline = (role: Role, id: string, parent: string, points: Point[], style: string): void => {
    const point = (p: Point, as: string): string => `<mxPoint x="${number(p.x)}" y="${number(p.y)}" as="${as}"/>`;
    cells.push(`<mxCell id="${xml(drawioId(role, id))}" style="${xml(lineStyle + style)}" edge="1" parent="${xml(parent)}"><mxGeometry relative="1" as="geometry">${point(points[0], 'sourcePoint')}${point(points.at(-1)!, 'targetPoint')}<Array as="points">${points.slice(1, -1).map(p => `<mxPoint x="${number(p.x)}" y="${number(p.y)}"/>`).join('')}</Array></mxGeometry></mxCell>`);
  };
  text('title', scene.id, '1', scene.title, { x: 32, y: 12, width: scene.width - 64, height: 32 }, 20);
  text('revision', scene.id, '1', `${model.status} · ${model.revision} · ${model.date} · ${model.title}`,
    { x: 32, y: 40, width: scene.width - 64, height: 24 }, 12, COLORS.muted);
  for (const group of [...scene.groups].sort((a, b) => a.depth - b.depth)) {
    const style = boundaryStyle(group.boundary.kind), offset = origin(parents.get(group.id)), id = endpoint(group.id);
    vertex('boundary', group.id, parentId(group.id), { ...group, x: group.x - offset.x, y: group.y - offset.y },
      `shape=rectangle;container=1;collapsible=0;recursiveResize=0;html=0;rounded=0;fillColor=${COLORS.group};fillOpacity=${Math.max(.15, .45 - group.depth * .1) * 100};${stroke(style.color, style.width, style.dash)}`);
    text('boundary-label', group.id, id, group.boundary.name, { x: 20, y: 10, width: group.width - 40, height: 25 }, 16);
    text('boundary-owner', group.id, id, `${BOUNDARY_LABELS[group.boundary.kind]} · ${model.owners.find(o => o.id === group.boundary.owner)!.name}`,
      { x: 20, y: 34, width: group.width - 40, height: 20 }, 11, COLORS.muted);
  }
  for (const node of scene.nodes) {
    const offset = origin(parents.get(node.id)), id = endpoint(node.id), style = cardStyle(node.component.kind);
    vertex('component', node.id, parentId(node.id), { ...node, x: node.x - offset.x, y: node.y - offset.y },
      `shape=rectangle;container=1;collapsible=0;recursiveResize=0;html=0;rounded=1;arcSize=5;absoluteArcSize=1;fillColor=${COLORS.surface};${stroke(style.color, 1, style.dash)}`);
    if (node.icon) {
      const data = node.icon.dataUrl.match(/^data:image\/svg\+xml;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1];
      if (!data || sha256(Buffer.from(data, 'base64')) !== node.icon.sha256) throw new Error(`DRAWIO_ICON ${node.id}: expected a verified embedded SVG.`);
      const width = node.icon.aspectRatio >= 1 ? 48 : 48 * node.icon.aspectRatio;
      const height = node.icon.aspectRatio >= 1 ? 48 / node.icon.aspectRatio : 48;
      vertex('icon', node.id, id, { x: 16 + (48 - width) / 2, y: 20 + (48 - height) / 2, width, height },
        `shape=image;html=0;aspect=fixed;imageAspect=1;image=data:image/svg+xml,${data};`);
    } else neutralSymbol(node.component.kind).forEach((shape, index) => {
      if (shape.type === 'line') polyline('symbol', `${node.id}:${index}`, id,
        shape.points.map(p => ({ x: 16 + p.x, y: 20 + p.y })), stroke(COLORS.muted, 1.5));
      else vertex('symbol', `${node.id}:${index}`, id, { ...shape, x: 16 + shape.x, y: 20 + shape.y },
        `shape=${shape.type};html=0;fillColor=${COLORS.surface};${stroke(COLORS.muted, 1.5)}`);
    });
    text('name', node.id, id, node.lines.join('\n'), { x: 80, y: 10, width: 160, height: node.lines.length * 27 }, 18);
    if (node.serviceLines.length) text('product', node.id, id, node.serviceLines.join('\n'),
      { x: 80, y: 14 + node.lines.length * 25, width: 160, height: node.serviceLines.length * 20 }, 13, COLORS.muted);
    if (node.ownerLabel) text('owner', node.id, id, node.ownerLabel, { x: 16, y: node.height - 28, width: 224, height: 20 }, 11, COLORS.muted);
  }
  const ancestors = (id: string): (string | undefined)[] => {
    const result: (string | undefined)[] = [];
    for (let parent = parents.get(id); parent; parent = parents.get(parent)) result.push(parent);
    return [...result, undefined];
  };
  for (const edge of scene.edges) {
    const from = rects.get(edge.relationship.from)!, to = rects.get(edge.relationship.to)!;
    const common = ancestors(edge.relationship.from).find(id => ancestors(edge.relationship.to).includes(id));
    const offset = origin(common), parent = common ? endpoint(common) : '1', style = edgeStyle(edge.relationship.kind);
    const start = edge.points[0], end = edge.points.at(-1)!;
    const anchor = (p: Point, rect: Rect, prefix: string): string =>
      `${prefix}X=${number((p.x - rect.x) / rect.width)};${prefix}Y=${number((p.y - rect.y) / rect.height)};${prefix}Dx=0;${prefix}Dy=0;${prefix}Perimeter=0;`;
    const points = edge.points.slice(1, -1).map(p => `<mxPoint x="${number(p.x - offset.x)}" y="${number(p.y - offset.y)}"/>`).join('');
    cells.push(`<mxCell id="${xml(drawioId('arrow', edge.id))}" style="${xml(lineStyle + stroke(style.color, CONNECTION.width, style.dash) +
      `endArrow=open;endFill=0;endSize=${CONNECTION.headLength};` + anchor(start, from, 'exit') + anchor(end, to, 'entry'))}" edge="1" parent="${xml(parent)}" source="${xml(endpoint(edge.relationship.from))}" target="${xml(endpoint(edge.relationship.to))}"><mxGeometry relative="1" as="geometry"><Array as="points">${points}</Array></mxGeometry></mxCell>`);
  }
  // Only crossing decorations use a quadratic bridge, matching the SVG; routes remain straight.
  for (const edge of scene.edges) edge.crossings.forEach((point, index) => {
    const radius = CONNECTION.crossingRadius, span = radius + 1;
    const horizontal = edge.points.slice(1).some((b, i) => b.y === point.y && edge.points[i].y === point.y &&
      point.x > Math.min(b.x, edge.points[i].x) && point.x < Math.max(b.x, edge.points[i].x));
    vertex('crossing-mask', `${edge.id}:${index}`, '1', { x: point.x - radius, y: point.y - radius,
      width: CONNECTION.crossingRadius * 2, height: CONNECTION.crossingRadius * 2 },
    `shape=ellipse;html=0;fillColor=${COLORS.surface};strokeColor=none;`);
    polyline('crossing', `${edge.id}:${index}`, '1', horizontal
      ? [{ x: point.x - span, y: point.y }, { x: point.x, y: point.y - radius * 2 }, { x: point.x + span, y: point.y }]
      : [{ x: point.x, y: point.y - span }, { x: point.x + radius * 2, y: point.y }, { x: point.x, y: point.y + span }],
    `curved=1;${stroke(edgeStyle(edge.relationship.kind).color, CONNECTION.width)}`);
  });
  for (const edge of scene.edges) {
    text('edge-label', edge.id, '1', edge.label.lines.join('\n'),
      { x: edge.label.x + 9, y: edge.label.y + 3, width: edge.label.width - 18, height: edge.label.height }, 13, COLORS.ink, COLORS.surface);
  }
  for (const entry of scene.legend) {
    const points = [{ x: entry.x, y: entry.y + 10 }, { x: entry.x + 42, y: entry.y + 10 }], style = edgeStyle(entry.kind);
    polyline('legend-line', entry.kind, '1', points, stroke(style.color, CONNECTION.width, style.dash));
    polyline('legend-head', entry.kind, '1', arrowHead(points), stroke(style.color, CONNECTION.width));
    text('legend-label', entry.kind, '1', entry.label, { x: entry.x + 52, y: entry.y, width: entry.width - 52, height: 24 }, 12, COLORS.muted);
  }
  return `${DRAWIO_HEADER}<diagram id="${xml(scene.id)}" name="${xml(scene.title)}"><mxGraphModel dx="0" dy="0" grid="0" page="1" pageScale="1" pageWidth="${number(scene.width)}" pageHeight="${number(scene.height)}" background="${COLORS.surface}"><root>${cells.join('')}</root></mxGraphModel></diagram>${DRAWIO_FOOTER}`;
}
