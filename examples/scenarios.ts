import type { Architecture, BoundaryKind, Component, EdgeKind, Relationship, View } from '../src/types.js';

export function base(id: string, title: string, source: string): Architecture {
  return {
    schemaVersion: '1.0', id, title, purpose: 'Confirmed simulation for architecture communication, not a deployment.',
    revision: '1', date: '2026-12-16', status: 'proposed',
    scope: { included: ['Only the products, placements and directed operations explicitly listed in this simulation.'],
      excluded: ['Availability, regions, SKUs and security settings not explicitly stated.', 'Deployment and operational security certification.'] },
    owners: [{ id: 'workload', name: 'Workload team' }, { id: 'platform', name: 'Platform team' }, { id: 'consumer', name: 'Consumers' }],
    evidence: [
      { id: 'requirements', kind: 'requirement', source: `${id}/requirements.md`, statement: 'The component, boundary and directed-flow lists in this simulation are explicitly confirmed.' },
      { id: 'reference', kind: 'reference', source, statement: 'Structural inspiration only; unlisted products and settings are out of scope.' }
    ],
    decisions: [], boundaries: [], components: [], relationships: [], flows: [], views: []
  };
}
function boundary(m: Architecture, id: string, name: string, kind: BoundaryKind, parent?: string, owner = 'workload'): void {
  m.boundaries.push({ id, name, kind, owner, ...(parent ? { parent } : {}), evidence: ['requirements'] });
}
function node(m: Architecture, id: string, name: string, service?: string, memberships: string[] = [], extra: Partial<Component> = {}): void {
  m.components.push({ id, name, kind: service ? 'service' : 'application', ...(service ? { service } : {}),
    role: service ? 'Declared solution responsibility' : 'Custom workload component',
    owner: 'workload', memberships, evidence: ['requirements'], ...extra });
}
function edge(m: Architecture, id: string, from: string, to: string, label: string, kind: EdgeKind = 'request', extra: Partial<Relationship> = {}): void {
  m.relationships.push({ id, from, to, kind, label, access: 'logical', optional: false, evidence: ['requirements'], ...extra });
}
function view(m: Architecture, id: string, title: string, kind: View['kind'], ids: string[], groups: string[] = [], direction: View['direction'] = 'RIGHT', edgeIds?: string[]): void {
  const selected = new Set([...ids, ...groups]);
  m.views.push({ id, title, question: kind === 'network' ? 'Where do connections enter, leave and cross boundaries?' :
    kind === 'data' ? 'Who initiates each operation and who owns the persisted data?' :
    kind === 'operations' ? 'Which side operations support the request path?' : 'What is the main solution path?',
    kind, nodes: ids, groups, edges: edgeIds ?? m.relationships.filter(e => selected.has(e.from) && selected.has(e.to)).map(e => e.id),
    flows: [], direction });
}
function flow(m: Architecture, id: string, name: string, steps: string[]): void {
  m.flows.push({ id, name, steps });
  m.views.filter(v => steps.every(step => v.edges.includes(step))).forEach(v => v.flows.push(id));
}
export function pilot(): Architecture {
  const m = base('private-web-pilot', 'Private web application', 'https://learn.microsoft.com/en-us/azure/architecture/icons/');
  boundary(m, 'subscription', 'Workload subscription', 'subscription');
  boundary(m, 'vnet', 'Workload VNet', 'vnet', 'subscription');
  boundary(m, 'gateway-subnet', 'Application Gateway subnet', 'subnet', 'vnet');
  boundary(m, 'endpoints-subnet', 'Private Endpoint subnet', 'subnet', 'vnet');
  boundary(m, 'integration-subnet', 'App integration subnet', 'subnet', 'vnet');
  node(m, 'clients', 'Public clients', undefined, [], { kind: 'actor', owner: 'consumer', role: 'Initiate web requests' });
  node(m, 'gateway', 'Web gateway + WAF', 'azure.application-gateway', ['gateway-subnet'], { role: 'Inspect and proxy web traffic', config: { waf: true }, publicAccess: 'enabled' });
  node(m, 'waf', 'WAF policy', 'azure.waf', ['subscription'], { role: 'Application Gateway request protection' });
  node(m, 'app-endpoint', 'Web private endpoint', 'azure.private-endpoint', ['endpoints-subnet'], { role: 'Private inbound interface', config: { target: 'app' } });
  node(m, 'app', 'Web application', 'azure.app-service', ['subscription'], { role: 'Process requests and persist orders', publicAccess: 'unknown', config: { hosting: 'multitenant', integrationSubnet: 'integration-subnet' } });
  node(m, 'sql-endpoint', 'SQL private endpoint', 'azure.private-endpoint', ['endpoints-subnet'], { role: 'Private database interface', config: { target: 'sql' } });
  node(m, 'sql', 'Orders database', 'azure.sql-database', ['subscription'], { role: 'Persist orders', publicAccess: 'unknown', config: { persists: true } });
  node(m, 'dns', 'Private DNS zones', 'azure.private-dns', ['subscription'], { role: 'Resolve app and SQL private names' });
  node(m, 'persistence', 'Orders persistence', undefined, [], { kind: 'summary', role: 'Private data path; open detail',
    members: ['sql-endpoint', 'sql'], detailView: 'data' });
  edge(m, 'ingress', 'clients', 'gateway', '1 Web request', 'request', { protocol: 'HTTPS', access: 'public' });
  edge(m, 'waf-policy', 'waf', 'gateway', 'WAF policy', 'association');
  edge(m, 'gateway-app-pe', 'gateway', 'app-endpoint', '2 Proxy request', 'request', { protocol: 'HTTPS', access: 'private' });
  edge(m, 'app-pe-link', 'app-endpoint', 'app', '3 Private Link', 'private-link', { access: 'private' });
  edge(m, 'outbound-integration', 'app', 'integration-subnet', '4 Outbound integration', 'vnet-integration', { access: 'private' });
  edge(m, 'integration-sql-pe', 'integration-subnet', 'sql-endpoint', '5 Write orders', 'write', { protocol: 'TDS/TLS', access: 'private' });
  edge(m, 'sql-pe-link', 'sql-endpoint', 'sql', '6 Private Link', 'private-link', { access: 'private' });
  edge(m, 'dns-vnet', 'dns', 'vnet', 'VNet DNS link', 'dns-link');
  edge(m, 'data-summary', 'app', 'persistence', 'Data path in detail', 'association');
  view(m, 'overview', 'Solution', 'overview', ['clients', 'gateway', 'app-endpoint', 'app', 'persistence'], [], 'RIGHT',
    ['ingress', 'gateway-app-pe', 'app-pe-link', 'data-summary']);
  view(m, 'network', 'Inbound & DNS', 'network', ['gateway', 'waf', 'app-endpoint', 'app', 'dns'],
    ['subscription', 'vnet', 'gateway-subnet', 'endpoints-subnet'], 'RIGHT');
  m.views[m.views.length - 1].question = 'How do WAF, private inbound and DNS relate without placing App Service inside the VNet?';
  view(m, 'data', 'Data path', 'data', ['app', 'sql-endpoint', 'sql'], ['integration-subnet', 'vnet'], 'RIGHT',
    ['outbound-integration', 'integration-sql-pe', 'sql-pe-link']);
  flow(m, 'web-request', 'Public ingress to application', ['ingress', 'gateway-app-pe', 'app-pe-link']);
  flow(m, 'order-write', 'Application writes orders', ['outbound-integration', 'integration-sql-pe', 'sql-pe-link']);
  return m;
}
export function polyglot(): Architecture {
  const m = base('polyglot', 'Polyglot persistence', 'https://learn.microsoft.com/en-us/azure/architecture/databases/idea/combine-relational-nosql');
  node(m, 'clients', 'Client applications', undefined, [], { kind: 'actor', owner: 'consumer', role: 'Call domain APIs' });
  node(m, 'apim', 'API gateway', 'azure.apim', [], { role: 'Route to seven domain services', config: { mode: 'none', tier: 'standard' } });
  node(m, 'domains', 'Seven domain services', undefined, [], { kind: 'summary', role: 'Four NoSQL and three relational owners',
    members: ['profile', 'session', 'catalog', 'cart', 'orders', 'inventory', 'payments'], detailView: 'domain-services' });
  edge(m, 'client-api', 'clients', 'apim', 'Call APIs', 'request', { protocol: 'HTTPS' });
  edge(m, 'domains-summary', 'apim', 'domains', 'Routes shown in detail', 'association');
  const names = ['profile', 'session', 'catalog', 'cart', 'orders', 'inventory', 'payments'];
  names.forEach((name, i) => {
    m.owners.push({ id: `team-${name}`, name: `${name[0].toUpperCase() + name.slice(1)} team` });
    node(m, name, `${name[0].toUpperCase() + name.slice(1)} service`, undefined, [], { owner: `team-${name}`, role: 'Own its domain data exclusively' });
    node(m, `${name}-store`, `${name[0].toUpperCase() + name.slice(1)} data`, i < 4 ? 'azure.cosmos-db' : 'azure.sql-database', [], { owner: `team-${name}`, role: 'Private domain persistence', config: { persists: true } });
    edge(m, `route-${name}`, 'apim', name, `Route ${name}`);
    edge(m, `store-${name}`, name, `${name}-store`, `Write ${name}`, 'write');
  });
  edge(m, 'cart-session', 'cart', 'session', 'Read session API', 'read');
  edge(m, 'inventory-catalog', 'inventory', 'catalog', 'Read catalog API', 'read');
  edge(m, 'orders-catalog', 'orders', 'catalog', 'Read catalog API', 'read');
  view(m, 'overview', 'Solution', 'overview', ['clients', 'apim', 'domains']);
  view(m, 'domain-services', 'Domain APIs', 'data', ['apim', ...names], [], 'DOWN');
  view(m, 'nosql', 'NoSQL ownership', 'data', names.slice(0, 4).flatMap(name => [name, `${name}-store`]), [], 'DOWN');
  view(m, 'relational', 'Relational ownership', 'data', names.slice(4).flatMap(name => [name, `${name}-store`]), [], 'DOWN');
  return m;
}
export function sre(): Architecture {
  const m = base('sre', 'Scalable cloud applications & SRE', 'https://learn.microsoft.com/en-us/azure/architecture/example-scenario/apps/scalable-apps-performance-modeling-site-reliability');
  node(m, 'clients', 'Client applications', undefined, [], { kind: 'actor', owner: 'consumer', role: 'Initiate API requests' });
  for (const [id, name, product, role] of [
    ['front-door', 'Global entry', 'azure.front-door', 'Terminate public HTTPS and apply WAF'],
    ['apim', 'API management', 'azure.apim', 'Apply API policies'],
    ['agc', 'Container ingress', 'azure.agc', 'Distribute requests to AKS'],
    ['aks', 'Domain workloads', 'azure.aks', 'Process API requests'],
    ['cosmos', 'Product and profile data', 'azure.cosmos-db', 'Persist flexible data'],
    ['sql', 'Transaction data', 'azure.sql-database', 'Persist orders and payments'],
    ['storage', 'Content storage', 'azure.storage', 'Store files and media'],
    ['redis', 'API cache', 'azure.redis', 'Cache API responses'],
    ['entra', 'Workforce identity', 'entra.id', 'Authenticate independently of routing'],
    ['monitor', 'Platform telemetry', 'azure.monitor', 'Observe each request layer'],
    ['insights', 'Application telemetry', 'azure.insights', 'Collect request traces']
  ]) node(m, id, name, product, [], { role, ...(id === 'apim' ? { config: { mode: 'none', tier: 'standard' } } : {}) });
  const path = ['clients', 'front-door', 'apim', 'agc', 'aks'];
  path.slice(1).forEach((id, i) => edge(m, `request-${i + 1}`, path[i], id, `${i + 1} API request`, 'request', { protocol: 'HTTPS' }));
  for (const id of ['cosmos', 'sql', 'storage']) edge(m, `read-${id}`, 'aks', id, 'Read workload data', 'read');
  edge(m, 'api-cache', 'apim', 'redis', 'Read cache', 'read');
  edge(m, 'auth', 'clients', 'entra', 'Authenticate', 'identity', { protocol: 'OIDC' });
  for (const id of ['front-door', 'apim', 'agc', 'aks']) edge(m, `metrics-${id}`, id, 'monitor', 'Emit metrics', 'telemetry');
  edge(m, 'traces', 'aks', 'insights', 'Emit traces', 'telemetry');
  view(m, 'overview', 'Request path', 'overview', path, [], 'DOWN');
  view(m, 'data', 'Stores and cache', 'data', ['apim', 'aks', 'cosmos', 'sql', 'storage', 'redis'], [], 'DOWN');
  view(m, 'operations', 'Identity & operations', 'operations', ['clients', 'front-door', 'apim', 'agc', 'aks', 'entra', 'monitor', 'insights'], [], 'DOWN',
    ['auth', 'metrics-front-door', 'metrics-apim', 'metrics-agc', 'metrics-aks', 'traces']);
  flow(m, 'request', 'API request', ['request-1', 'request-2', 'request-3', 'request-4']);
  return m;
}
export function protectApis(): Architecture {
  const m = base('protect-apis', 'Protect APIs', 'https://learn.microsoft.com/en-us/azure/architecture/web-apps/api-management/architectures/protect-apis');
  boundary(m, 'vnet', 'API VNet', 'vnet');
  for (const id of ['ag', 'apim', 'aks', 'ase']) boundary(m, `${id}-subnet`, `${id.toUpperCase()} subnet`, 'subnet', 'vnet');
  node(m, 'external', 'External clients', undefined, [], { kind: 'actor', owner: 'consumer', role: 'Call external API URLs' });
  node(m, 'internal', 'Internal clients', undefined, ['vnet'], { kind: 'actor', owner: 'consumer', role: 'Call internal API URLs' });
  node(m, 'gateway', 'API web gateway', 'azure.application-gateway', ['ag-subnet'], { role: 'Proxy approved URL patterns', config: { waf: true }, publicAccess: 'enabled' });
  node(m, 'waf', 'API WAF policy', 'azure.waf', [], { role: 'Inspect incoming requests' });
  node(m, 'apim', 'Internal API gateway', 'azure.apim', ['apim-subnet'], { role: 'Apply internal API policies', config: { mode: 'internal', tier: 'premium' } });
  node(m, 'aks', 'Container APIs', 'azure.aks', ['aks-subnet'], { role: 'Host container backends' });
  node(m, 'ase', 'Isolated web APIs', 'azure.ase', ['ase-subnet'], { role: 'Host isolated web backends' });
  node(m, 'sinkpool', 'Empty sinkpool', undefined, ['ag-subnet'], { kind: 'data', role: 'No target; reject unmatched URLs' });
  edge(m, 'external-ingress', 'external', 'gateway', 'External URLs', 'request', { protocol: 'HTTPS', access: 'public' });
  edge(m, 'internal-ingress', 'internal', 'gateway', 'Internal URLs', 'request', { protocol: 'HTTPS', access: 'private' });
  edge(m, 'proxy-apim', 'gateway', 'apim', 'Proxy approved API', 'request', { protocol: 'HTTPS', access: 'private' });
  edge(m, 'apply-waf', 'waf', 'gateway', 'Apply WAF policy', 'association');
  edge(m, 'unmatched', 'gateway', 'sinkpool', 'Unmatched URLs', 'request');
  edge(m, 'api-aks', 'apim', 'aks', 'Call container API', 'request', { access: 'private' });
  edge(m, 'api-ase', 'apim', 'ase', 'Call web API', 'request', { access: 'private' });
  view(m, 'overview', 'API paths', 'overview', ['external', 'internal', 'gateway', 'apim', 'aks', 'ase'], [], 'DOWN');
  view(m, 'network', 'Network controls', 'network', m.components.map(n => n.id), m.boundaries.map(b => b.id), 'DOWN');
  flow(m, 'external-api', 'External API request', ['external-ingress', 'proxy-apim', 'api-aks']);
  flow(m, 'internal-api', 'Internal API request', ['internal-ingress', 'proxy-apim', 'api-ase']);
  return m;
}
export function mainframe(): Architecture {
  const m = base('mainframe', 'Modernize mainframe data', 'https://learn.microsoft.com/en-us/azure/architecture/example-scenario/mainframe/modernize-mainframe-data-to-azure');
  boundary(m, 'onprem', 'On-premises systems', 'on-premises');
  boundary(m, 'azure', 'Azure subscription', 'subscription');
  node(m, 'source', 'Mainframe files and Db2', undefined, ['onprem'], { kind: 'external', role: 'Source objects and records' });
  node(m, 'conversion', 'Object conversion', undefined, ['onprem'], { role: 'Convert object definitions, not ingestion' });
  node(m, 'runtime', 'Self-hosted runtime', undefined, ['onprem'], { role: 'Extract source records' });
  node(m, 'adf', 'Data ingestion', 'azure.data-factory', ['azure'], { role: 'Orchestrate ingestion' });
  node(m, 'transform', 'Data transformation', 'fabric.notebook', [], { role: 'Convert and transform records' });
  node(m, 'sql', 'Relational target', 'azure.sql-database', ['azure'], { role: 'Persist migrated relational records', config: { persists: true } });
  node(m, 'storage', 'File target', 'azure.storage', ['azure'], { role: 'Persist migrated files', config: { persists: true } });
  edge(m, 'extract-definitions', 'source', 'conversion', 'Extract definitions', 'conversion');
  edge(m, 'create-objects', 'conversion', 'sql', 'Create target objects', 'conversion');
  edge(m, 'extract-records', 'runtime', 'source', 'Read records', 'read');
  edge(m, 'orchestrate', 'adf', 'runtime', 'Orchestrate extraction');
  edge(m, 'ingest', 'adf', 'transform', 'Transform records', 'event');
  edge(m, 'write-sql', 'transform', 'sql', 'Write relational data', 'write');
  edge(m, 'write-files', 'transform', 'storage', 'Write file data', 'write');
  view(m, 'overview', 'Migration paths', 'overview', ['source', 'conversion', 'adf', 'transform', 'sql', 'storage'], ['onprem', 'azure'], 'RIGHT',
    ['extract-definitions', 'create-objects', 'ingest', 'write-sql', 'write-files']);
  view(m, 'data', 'Extraction & transformation', 'data', m.components.map(n => n.id), ['onprem', 'azure'], 'DOWN');
  return m;
}
export function netapp(): Architecture {
  const m = base('netapp', 'Azure NetApp Files analytics', 'https://learn.microsoft.com/en-us/azure/architecture/solution-ideas/articles/analytics-netapp-object-api');
  for (const id of ['gateway-vnet', 'databricks-vnet', 'workload-vnet']) boundary(m, id, id.replaceAll('-', ' '), 'vnet');
  boundary(m, 'gateway-subnet', 'Gateway VM subnet', 'subnet', 'gateway-vnet');
  boundary(m, 'databricks-subnet', 'Databricks subnet', 'subnet', 'databricks-vnet');
  boundary(m, 'anf-subnet', 'Delegated ANF subnet', 'subnet', 'workload-vnet');
  boundary(m, 'apps-subnet', 'Application subnet', 'subnet', 'workload-vnet');
  node(m, 'onelake', 'OneLake shortcut', 'fabric.onelake', [], { role: 'Reference existing ANF files' });
  node(m, 'gateway', 'Windows data gateway', 'microsoft.data-gateway', ['gateway-subnet'], { role: 'Initiate outbound cloud connection and read ANF' });
  node(m, 'endpoint', 'Object REST API', 'azure.netapp', ['anf-subnet'], { role: 'S3-compatible interface on ANF' });
  node(m, 'files', 'Shared NFS / SMB files', undefined, ['anf-subnet'], { kind: 'data', role: 'One underlying ANF dataset', config: { persists: true } });
  node(m, 'writers', 'Existing application VMs', 'azure.vm', ['apps-subnet'], { role: 'Write NFS and SMB files' });
  node(m, 'databricks', 'Alternative Spark analytics', 'azure.databricks', ['databricks-subnet'], { role: 'Read through Hadoop S3A without OneLake' });
  node(m, 'notebook', 'Fabric processing', 'fabric.notebook', [], { role: 'Read referenced data and derive tables' });
  edge(m, 'shortcut-gateway', 'onelake', 'gateway', 'Shortcut connection', 'association');
  edge(m, 'gateway-outbound', 'gateway', 'onelake', 'Outbound cloud connection', 'request', { protocol: 'HTTPS' });
  edge(m, 'gateway-read', 'gateway', 'endpoint', 'Read objects', 'read', { protocol: 'HTTPS/S3', access: 'private' });
  edge(m, 'databricks-read', 'databricks', 'endpoint', 'Alternative S3A read', 'read', { protocol: 'HTTPS', access: 'private', optional: true });
  edge(m, 'endpoint-files', 'endpoint', 'files', 'Access existing files', 'read', { access: 'private' });
  edge(m, 'nfs-smb-write', 'writers', 'files', 'Write shared files', 'write', { protocol: 'NFS/SMB', access: 'private' });
  edge(m, 'notebook-read', 'notebook', 'onelake', 'Read shortcut', 'read');
  edge(m, 'gateway-peering', 'gateway-vnet', 'workload-vnet', 'VNet peering', 'peering');
  edge(m, 'databricks-peering', 'databricks-vnet', 'workload-vnet', 'VNet peering', 'peering');
  view(m, 'overview', 'Analytics alternatives', 'overview', m.components.map(n => n.id), [], 'DOWN');
  view(m, 'network', 'Peered networks', 'network', ['gateway', 'endpoint', 'files', 'writers', 'databricks'], m.boundaries.map(b => b.id), 'RIGHT');
  flow(m, 'fabric-read', 'Gateway reads existing files', ['gateway-read', 'endpoint-files']);
  flow(m, 's3a-read', 'Alternative S3A read', ['databricks-read', 'endpoint-files']);
  return m;
}
export function fabricBi(): Architecture {
  const m = base('fabric-bi', 'Enterprise BI with Microsoft Fabric', 'https://learn.microsoft.com/en-us/azure/architecture/example-scenario/analytics/enterprise-bi-microsoft-fabric');
  for (const id of ['ingest', 'store', 'process', 'serve']) boundary(m, `${id}-stage`, id[0].toUpperCase() + id.slice(1), 'functional');
  node(m, 'source', 'SQL data source', 'azure.sql-database', [], { role: 'Provide business data' });
  node(m, 'pipeline', 'Batch ingestion', 'fabric.pipeline', ['ingest-stage'], { role: 'Load batch changes' });
  node(m, 'eventstream', 'Real-time ingestion', 'fabric.eventstream', ['ingest-stage'], { role: 'Ingest events independently' });
  node(m, 'onelake', 'OneLake storage', 'fabric.onelake', ['store-stage'], { role: 'Unified logical storage' });
  node(m, 'lakehouse', 'Lakehouse tables', 'fabric.lakehouse', ['store-stage'], { role: 'Persist batch tables', config: { persists: true } });
  node(m, 'warehouse', 'Enterprise warehouse', 'fabric.warehouse', ['store-stage'], { role: 'Persist dimensional data', config: { persists: true } });
  node(m, 'eventhouse', 'Eventhouse events', 'fabric.eventhouse', ['store-stage'], { role: 'Persist real-time events', config: { persists: true } });
  node(m, 'notebook', 'Batch transformation', 'fabric.notebook', ['process-stage'], { role: 'Transform lakehouse data' });
  node(m, 'semantic', 'BI semantic model', 'fabric.semantic-model', ['serve-stage'], { role: 'Model enterprise measures' });
  node(m, 'powerbi', 'Business reports', 'power-bi', ['serve-stage'], { role: 'Query the semantic model' });
  node(m, 'entra', 'BI identity', 'entra.id', [], { role: 'Authenticate business users', owner: 'platform' });
  node(m, 'users', 'Business users', undefined, [], { kind: 'actor', owner: 'consumer', role: 'View reports' });
  edge(m, 'extract', 'pipeline', 'source', 'Read changed rows', 'read');
  edge(m, 'load', 'pipeline', 'lakehouse', 'Load batch tables', 'write');
  edge(m, 'lakehouse-storage', 'lakehouse', 'onelake', 'OneLake storage', 'association');
  edge(m, 'warehouse-storage', 'warehouse', 'onelake', 'OneLake storage', 'association');
  edge(m, 'events', 'source', 'eventstream', 'Emit CDC events', 'event', { optional: true });
  edge(m, 'store-events', 'eventstream', 'eventhouse', 'Persist event stream', 'write');
  edge(m, 'transform-read', 'notebook', 'lakehouse', 'Read batch tables', 'read');
  edge(m, 'transform-write', 'notebook', 'warehouse', 'Write dimensions', 'write');
  edge(m, 'model-read', 'semantic', 'warehouse', 'Read dimensions', 'read');
  edge(m, 'report-query', 'powerbi', 'semantic', 'Query measures', 'read');
  edge(m, 'view-report', 'users', 'powerbi', 'View reports', 'request');
  edge(m, 'identity', 'users', 'entra', 'Authenticate', 'identity');
  view(m, 'overview', 'Business intelligence', 'overview', ['source', 'pipeline', 'lakehouse', 'notebook', 'warehouse', 'semantic', 'powerbi', 'users'], [], 'DOWN');
  view(m, 'storage', 'Batch storage & processing', 'data', ['pipeline', 'lakehouse', 'warehouse', 'onelake', 'notebook'], ['ingest-stage', 'store-stage', 'process-stage'], 'DOWN');
  view(m, 'realtime', 'Real-time & access', 'data', ['source', 'eventstream', 'eventhouse', 'users', 'powerbi', 'entra'], [], 'DOWN');
  flow(m, 'bi-query', 'User reads business measures', ['view-report', 'report-query', 'model-read']);
  flow(m, 'realtime-path', 'Independent real-time path', ['events', 'store-events']);
  return m;
}
export function landingZone(variant: 'standalone' | 'platform' | 'gateway' | 'foundry-chat'): Architecture {
  const id = variant === 'foundry-chat' ? variant : `alz-${variant}`;
  const m = base(id, variant === 'foundry-chat' ? 'Baseline Microsoft Foundry chat' : `AI Landing Zone / ${variant}`,
    variant === 'foundry-chat' ? 'https://learn.microsoft.com/en-us/azure/architecture/ai-ml/architecture/baseline-microsoft-foundry-landing-zone' :
      'https://azure.github.io/AI-Landing-Zones/#reference-architectures');
  boundary(m, 'workload-subscription', 'Workload subscription', 'subscription');
  boundary(m, 'spoke', 'Workload spoke VNet', 'vnet', 'workload-subscription');
  boundary(m, 'ingress-subnet', 'Gateway subnet', 'subnet', 'spoke');
  boundary(m, 'pe-subnet', 'Private Endpoint subnet', 'subnet', 'spoke');
  boundary(m, 'integration-subnet', 'App integration subnet', 'subnet', 'spoke');
  node(m, 'users', 'Chat users', undefined, [], { kind: 'actor', owner: 'consumer', role: 'Initiate chat requests' });
  node(m, 'gateway', 'Chat web gateway', 'azure.application-gateway', ['ingress-subnet'], { role: 'Inspect and proxy chat', config: { waf: true } });
  node(m, 'app', 'Chat application', 'azure.app-service', ['workload-subscription'], { role: 'Serve chat UI', publicAccess: 'unknown', config: { hosting: 'multitenant', integrationSubnet: 'integration-subnet' } });
  node(m, 'app-pe', 'App private endpoint', 'azure.private-endpoint', ['pe-subnet'], { role: 'Private chat ingress', config: { target: 'app' } });
  node(m, 'foundry', 'Workload Foundry resource', 'azure.foundry', ['workload-subscription'], { role: 'Own workload models', publicAccess: 'unknown' });
  node(m, 'project', 'Chat Foundry project', 'azure.foundry-project', ['workload-subscription'], { role: 'Expose workload AI project', config: { parentResource: 'foundry' } });
  node(m, 'foundry-pe', 'Foundry private endpoint', 'azure.private-endpoint', ['pe-subnet'], { role: 'Private model ingress', config: { target: 'foundry' } });
  node(m, 'dns', 'Private DNS zones', 'azure.private-dns', ['workload-subscription'], { role: 'Resolve private service endpoints', owner: variant === 'standalone' ? 'workload' : 'platform' });
  edge(m, 'chat-ingress', 'users', 'gateway', '1 Chat request', 'request', { protocol: 'HTTPS' });
  edge(m, 'private-ingress', 'gateway', 'app-pe', '2 Proxy chat', 'request', { access: 'private' });
  edge(m, 'app-link', 'app-pe', 'app', '3 Private Link', 'private-link', { access: 'private' });
  edge(m, 'app-integration', 'app', 'integration-subnet', 'Outbound integration', 'vnet-integration', { access: 'private' });
  edge(m, 'model-call', 'app', variant === 'gateway' ? 'ai-gateway' : 'foundry-pe', 'Call AI model', 'request', { protocol: 'HTTPS', access: 'private' });
  edge(m, 'foundry-link', 'foundry-pe', 'foundry', 'Private Link', 'private-link', { access: 'private' });
  edge(m, 'project-association', 'foundry', 'project', 'Contains project', 'association');
  edge(m, 'dns-spoke', 'dns', 'spoke', 'DNS VNet link', 'dns-link');
  if (variant !== 'standalone') {
    boundary(m, 'platform-subscription', 'Platform subscription', 'subscription', undefined, 'platform');
    boundary(m, 'hub', 'Platform hub VNet', 'vnet', 'platform-subscription', 'platform');
    boundary(m, 'firewall-subnet', 'AzureFirewallSubnet', 'subnet', 'hub', 'platform');
    node(m, 'firewall', 'Controlled egress', 'azure.firewall', ['firewall-subnet'], { role: 'Inspect workload egress', owner: 'platform' });
    edge(m, 'peering', 'spoke', 'hub', 'Hub-spoke peering', 'peering');
    edge(m, 'egress', 'integration-subnet', 'firewall', 'Controlled outbound', 'request', { access: 'private' });
  }
  if (variant === 'gateway') {
    boundary(m, 'ai-subscription', 'Shared AI subscription', 'subscription', undefined, 'platform');
    boundary(m, 'ai-vnet', 'AI Gateway VNet', 'vnet', 'ai-subscription', 'platform');
    boundary(m, 'ai-subnet', 'AI Gateway subnet', 'subnet', 'ai-vnet', 'platform');
    node(m, 'ai-gateway', 'Shared AI Gateway', 'azure.ai-gateway', ['ai-subnet'], { role: 'Govern shared model consumption', owner: 'platform', config: { mode: 'internal', tier: 'premium' } });
    edge(m, 'ai-forward', 'ai-gateway', 'foundry-pe', 'Forward model call', 'request', { protocol: 'HTTPS', access: 'private' });
  }
  if (variant === 'foundry-chat') {
    node(m, 'agent', 'Chat agent runtime', 'azure.agent-service', ['workload-subscription'], { role: 'Orchestrate chat operations' });
    node(m, 'state', 'Exclusive agent state', 'azure.cosmos-db', ['workload-subscription'], { role: 'Persist only agent state', config: { persists: true } });
    edge(m, 'agent-project', 'project', 'agent', 'Invoke chat agent');
    edge(m, 'agent-state', 'agent', 'state', 'Write agent state', 'write');
  }
  const summaryIds = ['users', 'gateway', 'app-pe', 'app', ...(variant === 'gateway' ? ['ai-gateway'] : []), 'foundry-pe', 'foundry', 'project'];
  view(m, 'overview', 'Chat solution', 'overview', summaryIds, [], 'DOWN',
    m.relationships.filter(e => summaryIds.includes(e.from) && summaryIds.includes(e.to)).map(e => e.id));
  const netIds = ['gateway', 'app', 'app-pe', 'foundry-pe', 'foundry', 'dns', ...(variant !== 'standalone' ? ['firewall'] : [])];
  const netGroups = m.boundaries.filter(b => !['ai-subscription', 'ai-vnet', 'ai-subnet'].includes(b.id)).map(b => b.id);
  view(m, 'network', 'Platform & private network', 'network', netIds, netGroups, 'RIGHT');
  view(m, 'data', 'AI ownership & models', 'data', ['app', 'foundry-pe', 'foundry', 'project',
    ...(variant === 'gateway' ? ['ai-gateway'] : []), ...(variant === 'foundry-chat' ? ['agent', 'state'] : [])], [], 'RIGHT');
  if (variant === 'gateway') view(m, 'ai-network', 'Shared AI deployment', 'network', ['ai-gateway', 'foundry-pe', 'foundry'],
    ['ai-subscription', 'ai-vnet', 'ai-subnet', 'workload-subscription', 'spoke', 'pe-subnet'], 'RIGHT');
  flow(m, 'chat-request', 'Public chat ingress', ['chat-ingress', 'private-ingress', 'app-link']);
  flow(m, 'model-request', 'AI inference request', ['model-call', ...(variant === 'gateway' ? ['ai-forward'] : []), 'foundry-link']);
  return m;
}
export function holdout(): Architecture {
  const m = base('event-driven-research', 'Event-driven research intake', 'Unseen acceptance scenario');
  boundary(m, 'workspace', 'Research workspace', 'workspace');
  node(m, 'researcher', 'Researcher', undefined, [], { kind: 'actor', owner: 'consumer', role: 'Submit a study request' });
  node(m, 'intake', 'Research intake', 'power-platform.apps', [], { role: 'Capture study request' });
  node(m, 'workflow', 'Approval workflow', 'power-platform.automate', [], { role: 'Approve and publish request' });
  node(m, 'events', 'Study events', 'azure.event-hubs', [], { role: 'Buffer approved requests' });
  node(m, 'stream', 'Study event ingestion', 'fabric.eventstream', ['workspace'], { role: 'Ingest approved requests' });
  node(m, 'store', 'Study event history', 'fabric.eventhouse', ['workspace'], { role: 'Persist event history', config: { persists: true } });
  edge(m, 'submit', 'researcher', 'intake', 'Submit study');
  edge(m, 'approve', 'intake', 'workflow', 'Request approval');
  edge(m, 'publish', 'workflow', 'events', 'Publish approved study', 'event');
  edge(m, 'consume', 'events', 'stream', 'Deliver study event', 'event');
  edge(m, 'persist', 'stream', 'store', 'Write event history', 'write');
  view(m, 'overview', 'Research intake', 'overview', m.components.map(n => n.id), [], 'DOWN');
  view(m, 'data', 'Research persistence', 'data', ['events', 'stream', 'store'], ['workspace']);
  flow(m, 'study', 'Approved study', ['submit', 'approve', 'publish', 'consume', 'persist']);
  return m;
}
export const scenarios = [pilot, polyglot, sre, protectApis, mainframe, netapp, fabricBi,
  () => landingZone('foundry-chat'), () => landingZone('standalone'), () => landingZone('platform'), () => landingZone('gateway'), holdout];
