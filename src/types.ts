export type BoundaryKind = 'tenant' | 'subscription' | 'resource-group' | 'region' | 'zone' |
  'vnet' | 'subnet' | 'security' | 'workspace' | 'cluster' | 'functional' | 'on-premises';
export type EdgeKind = 'request' | 'read' | 'write' | 'event' | 'identity' | 'telemetry' |
  'peering' | 'dns-link' | 'private-link' | 'vnet-integration' | 'association' | 'conversion';
export interface Evidence {
  id: string;
  kind: 'requirement' | 'confirmation' | 'reference';
  source: string;
  statement: string;
}
export interface Boundary {
  id: string;
  name: string;
  kind: BoundaryKind;
  owner: string;
  parent?: string;
  evidence: string[];
}
export interface Component {
  id: string;
  name: string;
  kind: 'actor' | 'application' | 'service' | 'data' | 'external' | 'summary';
  service?: string;
  role: string;
  owner: string;
  memberships: string[];
  evidence: string[];
  publicAccess?: 'enabled' | 'disabled' | 'unknown' | 'not-applicable';
  config?: {
    hosting?: 'multitenant' | 'ase' | 'injected' | 'saas';
    mode?: 'external' | 'internal' | 'outbound-integration' | 'private-endpoint' | 'none';
    tier?: string;
    target?: string;
    integrationSubnet?: string;
    waf?: boolean;
    parentResource?: string;
    persists?: boolean;
  };
  members?: string[];
  detailView?: string;
}
export interface Relationship {
  id: string;
  from: string;
  to: string;
  kind: EdgeKind;
  label: string;
  protocol?: string;
  access: 'public' | 'private' | 'logical' | 'unknown';
  optional: boolean;
  data?: string;
  evidence: string[];
}
export interface Flow {
  id: string;
  name: string;
  steps: string[];
}
export interface View {
  id: string;
  title: string;
  question: string;
  kind: 'overview' | 'network' | 'data' | 'operations';
  nodes: string[];
  edges: string[];
  groups: string[];
  flows: string[];
  direction: 'RIGHT' | 'DOWN';
}
export interface Architecture {
  schemaVersion: '1.0';
  id: string;
  title: string;
  purpose: string;
  revision: string;
  date: string;
  status: 'proposed' | 'declared' | 'observed';
  scope: { included: string[]; excluded: string[] };
  owners: { id: string; name: string }[];
  evidence: Evidence[];
  decisions: { id: string; question: string; status: 'confirmed' | 'unresolved'; answer?: string; evidence: string[] }[];
  boundaries: Boundary[];
  components: Component[];
  relationships: Relationship[];
  flows: Flow[];
  views: View[];
}
export interface Diagnostic {
  code: string;
  path: string;
  message: string;
  action: string;
}
export interface ServiceEntry {
  id: string;
  name: string;
  aliases: string[];
  pack: string;
  file: string;
  placement: 'paas' | 'subnet' | 'either' | 'saas';
}
export interface Pack {
  id: string;
  version: string;
  url: string;
  source: string;
  sha256: string;
  archive: string;
}
export interface IconLock {
  version: 1;
  assets: Record<string, { pack: string; path: string; sha256: string }>;
}
export interface Icon {
  id: string;
  bytes: Buffer;
  sha256: string;
  dataUrl: string;
  aspectRatio: number;
}
export interface Rect { x: number; y: number; width: number; height: number }
export interface Point { x: number; y: number }
export interface SceneNode extends Rect {
  id: string;
  component: Component;
  lines: string[];
  serviceLines: string[];
  ownerLabel: string;
  icon?: Icon;
}
export interface SceneGroup extends Rect {
  id: string;
  boundary: Boundary;
  depth: number;
}
export interface SceneEdge {
  id: string;
  relationship: Relationship;
  points: Point[];
  label: Rect & { text: string; lines: string[] };
  crossings: Point[];
}
export interface LegendEntry extends Rect { kind: EdgeKind; label: string }
export interface Scene {
  version: 1;
  id: string;
  title: string;
  question: string;
  width: number;
  height: number;
  nodes: SceneNode[];
  groups: SceneGroup[];
  edges: SceneEdge[];
  legend: LegendEntry[];
  memberships: Record<string, string[]>;
}
