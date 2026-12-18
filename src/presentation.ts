import type { BoundaryKind, Component, EdgeKind, Point, Rect, Relationship } from './types.js';

export const COLORS = {
  ink: '#242424', muted: '#5c5c5c', border: '#c4ccd4', group: '#f5f8fc',
  surface: '#ffffff', blue: '#0078d4', purple: '#5c2d91', green: '#107c10'
};
export const CONNECTION = {
  width: 1.25, traceWidth: 2, headLength: 8, headHalfWidth: 4, tipGap: 2, crossingRadius: 4
};
export const EDGE_LABELS: Record<EdgeKind, string> = {
  request: 'Request', read: 'Read', write: 'Write', event: 'Event',
  identity: 'Identity', telemetry: 'Telemetry', peering: 'VNet peering',
  'dns-link': 'DNS configuration', 'private-link': 'Private Link',
  'vnet-integration': 'Outbound integration', association: 'Logical association',
  conversion: 'Object conversion'
};
export const BOUNDARY_LABELS: Record<BoundaryKind, string> = {
  tenant: 'Tenant', subscription: 'Subscription', 'resource-group': 'Resource group',
  region: 'Region', zone: 'Availability zone', vnet: 'Virtual network', subnet: 'Subnet',
  security: 'Security boundary', workspace: 'Workspace', cluster: 'Cluster',
  functional: 'Functional stage', 'on-premises': 'On premises'
};
export function boundaryStyle(kind: BoundaryKind): { color: string; width: number; dash: string } {
  if (kind === 'vnet') return { color: COLORS.blue, width: 2, dash: '' };
  if (kind === 'subnet') return { color: '#7199b8', width: 1, dash: '4 3' };
  if (kind === 'security') return { color: COLORS.purple, width: 2, dash: '8 4' };
  return { color: '#8a949e', width: 1, dash: '6 4' };
}
export function cardStyle(kind: Component['kind']): { color: string; dash: string } {
  return { color: kind === 'actor' ? 'transparent' : COLORS.border, dash: kind === 'summary' ? '5 4' : '' };
}
export type SymbolShape = (Rect & { type: 'rectangle' | 'ellipse' }) | { type: 'line'; points: Point[] };
export function neutralSymbol(kind: Component['kind']): SymbolShape[] {
  const line = (...points: [number, number][]): SymbolShape => ({ type: 'line', points: points.map(([x, y]) => ({ x, y })) });
  const rectangle = (x: number, y: number, width: number, height: number): SymbolShape => ({ type: 'rectangle', x, y, width, height });
  const ellipse = (x: number, y: number, width: number, height: number): SymbolShape => ({ type: 'ellipse', x, y, width, height });
  if (kind === 'actor') return [ellipse(17, 1, 14, 14), line([6, 45], [6, 33], [14, 24], [34, 24], [42, 33], [42, 45])];
  if (kind === 'summary') return [rectangle(2, 2, 32, 30), rectangle(8, 8, 32, 30), rectangle(14, 14, 32, 30)];
  if (kind === 'data') return [ellipse(0, 34, 48, 12), line([0, 14], [0, 40]), line([48, 14], [48, 40]), ellipse(0, 8, 48, 12)];
  if (kind === 'external') return [rectangle(8, 2, 32, 44), line([14, 14], [34, 14]), line([14, 25], [34, 25]), ellipse(21, 35, 6, 6)];
  if (kind === 'application') return [rectangle(0, 4, 48, 38), line([0, 14], [48, 14]), line([17, 22], [11, 28], [17, 34]), line([31, 22], [37, 28], [31, 34])];
  return [];
}
export function edgeStyle(kind: string): { color: string; dash: string } {
  if (kind === 'dns-link') return { color: COLORS.purple, dash: '2 6' };
  if (kind === 'peering') return { color: COLORS.purple, dash: '10 3 2 3' };
  if (kind === 'association') return { color: COLORS.muted, dash: '6 5' };
  if (['private-link', 'vnet-integration'].includes(kind)) return { color: COLORS.blue, dash: '10 4' };
  if (kind === 'telemetry') return { color: COLORS.green, dash: '2 5' };
  if (kind === 'identity') return { color: COLORS.purple, dash: '3 4' };
  return { color: COLORS.blue, dash: '' };
}
export function edgeCaption(edge: Relationship): string {
  return [edge.label, edge.protocol, edge.access === 'logical' ? undefined : edge.access === 'unknown' ? 'access unknown' : edge.access]
    .filter(Boolean).join(' · ') + (edge.optional ? ' (optional)' : '');
}
