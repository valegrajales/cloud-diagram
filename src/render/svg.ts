import type { Architecture, Scene, SceneEdge } from '../types.js';
import { escapeXml as esc, sha256 } from '../paths.js';
import { fontAsset } from '../layout/text.js';
import { arrowHead } from '../layout/geometry.js';
import { BOUNDARY_LABELS, COLORS, CONNECTION, boundaryStyle, cardStyle, edgeStyle, neutralSymbol } from '../presentation.js';
function path(edge: SceneEdge): string {
  return edge.points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
}
const head = (points: { x: number; y: number }[]): string =>
  arrowHead(points).map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ');
export async function svg(scene: Scene, model: Architecture): Promise<string> {
  const { bytes } = await fontAsset();
  const topology = { view: scene.id, nodes: scene.nodes.map(n => n.id), groups: scene.groups.map(g => g.id),
    edges: scene.edges.map(e => ({ id: e.id, from: e.relationship.from, to: e.relationship.to, kind: e.relationship.kind })) };
  const ownerName = (id: string): string => model.owners.find(owner => owner.id === id)!.name;
  const text = (x: number, y: number, lines: string[], size: number, color = COLORS.ink): string =>
    lines.map((line, i) => `<text x="${x}" y="${y + i * (size === 18 ? 25 : 19)}" font-size="${size}" fill="${color}">${esc(line)}</text>`).join('');
  const result = `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}" role="img" aria-labelledby="diagram-title-${scene.id}">
<title id="diagram-title-${scene.id}">${esc(scene.title)}</title>
<desc>${esc(scene.question)}. Every arrow is directed and labeled with its operation. Bridges are crossings, not junctions. Products retain their original official artwork.</desc>
<metadata id="topology">${esc(JSON.stringify(topology))}</metadata>
<defs><style>@font-face{font-family:"Noto Sans";src:url(data:font/ttf;base64,${bytes.toString('base64')}) format("truetype")}text{font-family:"Noto Sans";font-weight:400}.node{cursor:pointer}.node:focus .card{stroke-width:3;stroke:${COLORS.blue}}.edge,.arrowhead{fill:none;stroke-linejoin:round;stroke-linecap:round}.focus-dim{opacity:.16}.selected .card{stroke-width:3;stroke:${COLORS.blue}}.traced{stroke-width:${CONNECTION.traceWidth}}</style></defs>
<rect width="${scene.width}" height="${scene.height}" fill="${COLORS.surface}"/>
<text x="32" y="34" font-size="20" fill="${COLORS.ink}">${esc(scene.title)}</text>
<text x="32" y="58" font-size="12" fill="${COLORS.muted}">${esc(model.status)} · ${esc(model.revision)} · ${esc(model.date)} · ${esc(model.title)}</text>
${scene.groups.map(group => {
    const style = boundaryStyle(group.boundary.kind);
    return `<g data-group="${group.id}" id="group-${scene.id}-${group.id}"><rect x="${group.x}" y="${group.y}" width="${group.width}" height="${group.height}" rx="4" fill="${COLORS.group}" fill-opacity="${Math.max(.15, .45 - group.depth * .1)}" stroke="${style.color}" stroke-width="${style.width}" stroke-dasharray="${style.dash}"/><text x="${group.x + 20}" y="${group.y + 28}" font-size="16" fill="${COLORS.ink}">${esc(group.boundary.name)}</text><text x="${group.x + 20}" y="${group.y + 48}" font-size="11" fill="${COLORS.muted}">${esc(BOUNDARY_LABELS[group.boundary.kind])} · ${esc(ownerName(group.boundary.owner))}</text></g>`;
  }).join('')}
${scene.edges.map(edge => {
    const style = edgeStyle(edge.relationship.kind);
    return `<g data-edge="${edge.id}" data-from="${edge.relationship.from}" data-to="${edge.relationship.to}" data-kind="${edge.relationship.kind}"><title>${esc(edge.label.text)} (${esc(edge.relationship.kind)})</title><path class="edge" id="edge-${scene.id}-${edge.id}" d="${path(edge)}" stroke="${style.color}" stroke-width="${CONNECTION.width}" ${style.dash ? `stroke-dasharray="${style.dash}"` : ''}/><path class="arrowhead" data-arrowhead="${edge.id}" d="${head(edge.points)}" stroke="${style.color}" stroke-width="${CONNECTION.width}"/></g>`;
  }).join('')}
${scene.edges.flatMap(edge => edge.crossings.map(point => {
    const horizontal = edge.points.slice(1).some((b, i) => b.y === point.y && edge.points[i].y === point.y && point.x > Math.min(b.x, edge.points[i].x) && point.x < Math.max(b.x, edge.points[i].x));
    const style = edgeStyle(edge.relationship.kind);
    const radius = CONNECTION.crossingRadius, span = radius + 1;
    return `<g aria-label="Crossing, not a junction" data-crossing="${edge.id}"><circle cx="${point.x}" cy="${point.y}" r="${radius}" fill="${COLORS.surface}"/><path d="${horizontal ? `M${point.x - span},${point.y} Q${point.x},${point.y - radius * 2} ${point.x + span},${point.y}` : `M${point.x},${point.y - span} Q${point.x + radius * 2},${point.y} ${point.x},${point.y + span}`}" fill="none" stroke="${style.color}" stroke-width="${CONNECTION.width}"/></g>`;
  })).join('')}
${scene.edges.map(edge => `<g data-edge-label="${edge.id}"><rect x="${edge.label.x}" y="${edge.label.y}" width="${edge.label.width}" height="${edge.label.height}" rx="4" fill="${COLORS.surface}"/><text font-size="13" fill="${COLORS.ink}">${edge.label.lines.map((line, index) => `<tspan x="${edge.label.x + 9}" y="${edge.label.y + 17 + index * 18}">${esc(line)}</tspan>`).join('')}</text></g>`).join('')}
${scene.nodes.map(node => {
    const nameY = node.y + 30, productY = nameY + node.lines.length * 25 + 2;
    const style = cardStyle(node.component.kind);
    return `<g class="node" id="node-${scene.id}-${node.id}" data-node="${node.id}" tabindex="0" role="button" aria-label="${esc(node.component.name)}">
<title>${esc(node.component.name)} — ${esc(node.component.role)} — ${esc(ownerName(node.component.owner))}</title>
<rect class="card" x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="5" fill="${COLORS.surface}" stroke="${style.color}" stroke-width="1" stroke-dasharray="${style.dash}"/>
${node.icon ? `<image data-icon="${node.icon.id}" data-sha256="${node.icon.sha256}" x="${node.x + 16}" y="${node.y + 20}" width="48" height="48" preserveAspectRatio="xMidYMid meet" href="${node.icon.dataUrl}"/>` :
      `<g data-neutral-symbol="${node.component.kind}" transform="translate(${node.x + 16},${node.y + 20})" stroke="${COLORS.muted}" stroke-width="1.5" stroke-linejoin="round">${neutralSymbol(node.component.kind).map(shape => shape.type === 'line' ?
        `<path fill="none" d="${shape.points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' ')}"/>` :
        shape.type === 'ellipse' ? `<ellipse cx="${shape.x + shape.width / 2}" cy="${shape.y + shape.height / 2}" rx="${shape.width / 2}" ry="${shape.height / 2}" fill="${COLORS.surface}"/>` :
          `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" rx="2" fill="${COLORS.surface}"/>`).join('')}</g>`}
${text(node.x + 80, nameY, node.lines, 18)}
${text(node.x + 80, productY, node.serviceLines, 13, COLORS.muted)}
${node.ownerLabel ? `<text x="${node.x + 16}" y="${node.y + node.height - 14}" font-size="11" fill="${COLORS.muted}">${esc(node.ownerLabel)}</text>` : ''}
</g>`;
  }).join('')}
${scene.legend.map(entry => {
    const style = edgeStyle(entry.kind), points = [{ x: entry.x, y: entry.y + 10 }, { x: entry.x + 42, y: entry.y + 10 }];
    return `<g data-legend="${entry.kind}"><path class="edge" d="M${points[0].x},${points[0].y} L${points[1].x},${points[1].y}" stroke="${style.color}" stroke-width="${CONNECTION.width}" ${style.dash ? `stroke-dasharray="${style.dash}"` : ''}/><path class="arrowhead" d="${head(points)}" stroke="${style.color}" stroke-width="${CONNECTION.width}"/><text x="${entry.x + 52}" y="${entry.y + 14}" font-size="12" fill="${COLORS.muted}">${esc(entry.label)}</text></g>`;
  }).join('')}
</svg>`;
  if (sha256(bytes).length !== 64) throw new Error('FONT_HASH: invalid font.');
  return result;
}
