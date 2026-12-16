import { Ajv } from 'ajv';
import { join } from 'node:path';
import { ROOT, readJson } from './paths.js';
import { catalog, resolveService } from './catalog.js';
import type { Architecture, Boundary, Component, Diagnostic } from './types.js';

const ruleSource = 'https://learn.microsoft.com/en-us/';
export const RULE_SOURCES = {
  privateEndpoint: ruleSource + 'azure/private-link/private-endpoint-overview',
  appService: ruleSource + 'azure/app-service/overview-private-endpoint',
  integration: ruleSource + 'azure/app-service/overview-vnet-integration',
  dns: ruleSource + 'azure/dns/private-dns-virtual-network-links',
  apim: ruleSource + 'azure/api-management/virtual-network-concepts'
};

export async function validate(input: unknown): Promise<Diagnostic[]> {
  const ajv = new Ajv({ allErrors: true, strict: true });
  const check = ajv.compile<Architecture>(await readJson<object>(join(ROOT, 'schemas', 'architecture.schema.json')));
  if (!check(input)) return (check.errors ?? []).map(error => ({
    code: 'SCHEMA', path: error.instancePath || '/',
    message: `${error.message} (${JSON.stringify(error.params)})`,
    action: 'Correct this field using schemas/architecture.schema.json; do not infer missing architectural decisions.'
  }));
  const model = input;
  const errors: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, action: string): void => {
    errors.push({ code, path, message, action });
  };
  const entries = await catalog();
  const boundaries = new Map(model.boundaries.map(item => [item.id, item]));
  const nodes = new Map(model.components.map(item => [item.id, item]));
  const edges = new Map(model.relationships.map(item => [item.id, item]));
  const owners = new Set(model.owners.map(item => item.id));
  const evidence = new Map(model.evidence.map(item => [item.id, item]));
  const views = new Map(model.views.map(item => [item.id, item]));
  const flows = new Map(model.flows.map(item => [item.id, item]));
  for (const field of ['owners', 'evidence', 'decisions', 'boundaries', 'components', 'relationships', 'flows', 'views'] as const) {
    const seen = new Set<string>();
    model[field].forEach((item, index) => {
      if (seen.has(item.id)) add('DUPLICATE_ID', `/${field}/${index}/id`, item.id, 'Use one stable unique ID per entity.');
      seen.add(item.id);
    });
  }
  for (const id of nodes.keys()) if (boundaries.has(id)) add('DUPLICATE_ID', '/components', id, 'Component and boundary IDs share a namespace; rename one.');
  const confirmed = (ids: string[], path: string): void => {
    for (const id of ids) if (!evidence.has(id)) add('EVIDENCE_REF', path, `Unknown evidence ${id}.`, 'Link to an existing explicit requirement or confirmation.');
    if (!ids.some(id => evidence.get(id)?.kind !== 'reference' && evidence.has(id))) {
      add('UNCONFIRMED', path, 'A published reference is not confirmation that this solution uses its topology.', 'Obtain a requirement or confirmed answer and cite it.');
    }
  };
  const lineage = (id: string): Boundary[] => {
    const result: Boundary[] = [];
    const seen = new Set<string>();
    let current = boundaries.get(id);
    while (current && !seen.has(current.id)) {
      seen.add(current.id); result.push(current); current = current.parent ? boundaries.get(current.parent) : undefined;
    }
    return result;
  };
  const memberships = (node: Component): Boundary[] =>
    [...new Map(node.memberships.flatMap(lineage).map(b => [b.id, b])).values()];
  model.decisions.forEach((decision, i) => {
    if (decision.status === 'unresolved') add('CLARIFICATION_REQUIRED', `/decisions/${i}`, decision.question, 'Ask this question and record its confirmed answer before drawing.');
    else {
      confirmed(decision.evidence, `/decisions/${i}/evidence`);
      if (!decision.answer) add('DECISION_ANSWER', `/decisions/${i}`, decision.question, 'Record the confirmed answer.');
    }
  });
  model.boundaries.forEach((boundary, i) => {
    const path = `/boundaries/${i}`;
    confirmed(boundary.evidence, `${path}/evidence`);
    if (!owners.has(boundary.owner)) add('OWNER_REF', `${path}/owner`, boundary.owner, 'Declare its actual owner.');
    if (boundary.parent && !boundaries.has(boundary.parent)) add('BOUNDARY_REF', `${path}/parent`, boundary.parent, 'Reference an existing boundary.');
    if (boundary.parent && lineage(boundary.parent).some(parent => parent.id === boundary.id)) add('BOUNDARY_CYCLE', path, boundary.id, 'Remove cyclic containment.');
    if (boundary.kind === 'subnet' && boundaries.get(boundary.parent ?? '')?.kind !== 'vnet') add('SUBNET_PARENT', path, boundary.name, 'A subnet must have its actual VNet as parent.');
    if (['tenant', 'subscription', 'resource-group', 'region', 'zone', 'workspace', 'functional'].includes(boundary.kind) &&
        boundary.parent && ['vnet', 'subnet'].includes(boundaries.get(boundary.parent)?.kind ?? '')) {
      add('BOUNDARY_AXIS', path, 'Administrative or functional scope is not network placement.', 'Keep scope and network as separate memberships or views.');
    }
  });
  model.components.forEach((node, i) => {
    const path = `/components/${i}`;
    confirmed(node.evidence, `${path}/evidence`);
    if (!owners.has(node.owner)) add('OWNER_REF', `${path}/owner`, node.owner, 'Declare the component owner.');
    node.memberships.forEach(id => {
      if (!boundaries.has(id)) add('BOUNDARY_REF', `${path}/memberships`, id, 'Declare the boundary before referencing it.');
    });
    const all = memberships(node);
    const subnets = all.filter(b => b.kind === 'subnet');
    const service = entries.find(entry => entry.id === node.service);
    if (node.kind === 'service' && !node.service) add('PRODUCT_REQUIRED', path, node.name, 'Confirm the Microsoft product and its canonical catalog ID.');
    if (node.service && !service) {
      const candidates = resolveService(node.service, entries);
      add(candidates.length > 1 ? 'SERVICE_AMBIGUOUS' : 'SERVICE_UNKNOWN', `${path}/service`, node.service,
        candidates.length ? `Choose the confirmed canonical ID: ${candidates.map(c => c.id).join(', ')}.` : 'Run cloud-diagram catalog find <exact-product>; add a verified mapping if unavailable.');
    }
    if (!node.service && resolveService(node.name, entries).length) add('PRODUCT_AS_NEUTRAL', path, node.name, 'A named Microsoft product requires its verified official icon, not a neutral shape.');
    if (service?.placement === 'paas' || service?.placement === 'saas') {
      if (all.some(b => b.kind === 'vnet' || b.kind === 'subnet')) {
        add('PAAS_NETWORK_PLACEMENT', `${path}/memberships`, `${service.name} is not deployed inside a VNet by a private endpoint.`,
          `Place the endpoint in its subnet and the PaaS outside; represent the actual link. See ${RULE_SOURCES.privateEndpoint}`);
      }
    }
    if (subnets.length > 1) add('MULTIPLE_SUBNETS', path, node.name, 'A resource placement cannot occupy multiple subnets; use explicit interfaces/endpoints.');
    if (node.service === 'azure.private-endpoint') {
      if (subnets.length !== 1) add('PE_SUBNET', path, node.name, 'Declare exactly one endpoint subnet.');
      const target = nodes.get(node.config?.target ?? '');
      if (!target || target.id === node.id) add('PE_TARGET', `${path}/config/target`, 'Private Endpoint target is missing or invalid.', 'Confirm its exact target resource.');
      if (!model.relationships.some(e => e.kind === 'private-link' && e.from === node.id && e.to === target?.id)) add('PE_LINK', path, node.name, 'Add a directed private-link relationship from endpoint to its target.');
      if (target && !target.publicAccess) add('PUBLIC_ACCESS_UNCONFIRMED', path, target.name, 'Record publicAccess as enabled, disabled, or unknown independently of the endpoint.');
    }
    if (node.service === 'azure.app-service') {
      if (node.config?.hosting !== 'multitenant') add('APP_HOSTING', path, node.name, 'Confirm multitenant hosting, or use the distinct ASE product for a subnet-deployed environment.');
      if (node.config?.integrationSubnet) {
        const subnet = boundaries.get(node.config.integrationSubnet);
        if (subnet?.kind !== 'subnet') add('APP_INTEGRATION_SUBNET', path, node.name, 'Reference a declared integration subnet, not an inbound private endpoint.');
        if (model.components.some(n => n.service === 'azure.private-endpoint' && memberships(n).some(boundary => boundary.id === node.config!.integrationSubnet))) {
          add('APP_INTEGRATION_SHARED', path, node.name, 'App Service outbound integration and Private Endpoints require separate subnets.');
        }
        if (!model.relationships.some(e => e.kind === 'vnet-integration' && e.from === node.id && e.to === subnet?.id)) add('APP_INTEGRATION_EDGE', path, node.name, 'Show outbound integration from app to integration subnet.');
      }
    }
    if (node.service === 'azure.private-dns' && all.some(b => b.kind === 'vnet' || b.kind === 'subnet')) add('DNS_PLACEMENT', path, node.name, 'Private DNS zones link to VNets; they are not deployed in the VNet.');
    if (node.service === 'azure.apim' || node.service === 'azure.ai-gateway') {
      const mode = node.config?.mode;
      const tier = node.config?.tier?.toLowerCase();
      if (!mode || !tier) add('APIM_MODE_REQUIRED', path, node.name, 'Confirm APIM networking mode and tier; do not infer injection from private access.');
      const injected = mode === 'internal' || mode === 'external';
      if (injected && !['developer', 'premium', 'premium-v2'].includes(tier ?? '')) add('APIM_INJECTION_TIER', path, node.name, `Classic injection requires Developer/Premium; Premium v2 injection has its own support. See ${RULE_SOURCES.apim}`);
      if (injected && subnets.length !== 1) add('APIM_INJECTION_SUBNET', path, node.name, 'Place the injected gateway in exactly one declared subnet.');
      if (!injected && all.some(boundary => boundary.kind === 'vnet' || boundary.kind === 'subnet')) {
        add('APIM_MODE_PLACEMENT', path, node.name, 'Outbound integration or a private endpoint does not deploy APIM inside a VNet or subnet.');
      }
      if (mode === 'outbound-integration' && !['standard-v2', 'premium-v2'].includes(tier ?? '')) add('APIM_INTEGRATION_TIER', path, node.name, 'Confirm a supported v2 tier for outbound VNet integration.');
    }
    if (node.service === 'azure.foundry-project' &&
        nodes.get(node.config?.parentResource ?? '')?.service !== 'azure.foundry') add('FOUNDRY_PROJECT_PARENT', path, node.name, 'Reference its distinct Foundry resource using config.parentResource.');
    if (node.kind === 'summary') {
      if (!node.members?.length || !node.detailView || !views.has(node.detailView)) add('SUMMARY_DETAIL', path, node.name, 'Declare summary members and a valid detailView.');
      for (const member of node.members ?? []) {
        if (!nodes.has(member) || member === node.id || !views.get(node.detailView ?? '')?.nodes.includes(member)) add('SUMMARY_MEMBER', path, member, 'Every summary member must be a real component visible in the linked detail.');
      }
    } else if (node.members || node.detailView) add('SUMMARY_KIND', path, node.name, 'Only explicit summary nodes can collapse components.');
  });
  model.relationships.forEach((edge, i) => {
    const path = `/relationships/${i}`;
    confirmed(edge.evidence, `${path}/evidence`);
    const from = nodes.get(edge.from) ?? boundaries.get(edge.from);
    const to = nodes.get(edge.to) ?? boundaries.get(edge.to);
    if (!from || !to) add('EDGE_ENDPOINT', path, `${edge.from} -> ${edge.to}`, 'Resolve both directed endpoints.');
    if (edge.from === edge.to) add('SELF_EDGE', path, edge.id, 'Represent distinct operations as separate components; self routes are unsupported.');
    if (edge.kind === 'dns-link' && !(nodes.get(edge.from)?.service === 'azure.private-dns' && boundaries.get(edge.to)?.kind === 'vnet')) add('DNS_LINK', path, edge.id, 'Use Private DNS zone -> VNet with kind dns-link; this is an association, not request traffic.');
    if (edge.kind === 'peering' && !(boundaries.get(edge.from)?.kind === 'vnet' && boundaries.get(edge.to)?.kind === 'vnet')) add('PEERING_ENDPOINT', path, edge.id, 'Peering connects two distinct VNets, not workloads.');
    if (edge.kind === 'vnet-integration') {
      const app = nodes.get(edge.from);
      if (!(app?.service === 'azure.app-service' && boundaries.get(edge.to)?.kind === 'subnet')) {
        add('INTEGRATION_DIRECTION', path, edge.id, 'VNet integration is outbound App Service -> integration subnet, never inbound access.');
      } else if (app.config?.integrationSubnet !== edge.to) {
        add('INTEGRATION_SUBNET', `${path}/to`, edge.id, 'Target the App Service config.integrationSubnet; confirm and record that subnet before drawing integration.');
      }
    }
    if ((nodes.get(edge.from)?.kind === 'summary' || nodes.get(edge.to)?.kind === 'summary') && edge.kind !== 'association') add('SUMMARY_SHORTCUT', path, edge.id, 'Use a labeled logical association, not an invented direct runtime hop, for a collapsed group.');
    if (edge.access === 'public' && nodes.get(edge.to)?.publicAccess === 'disabled') add('PUBLIC_CONTRADICTION', path, edge.id, 'Resolve the public route versus disabled public endpoint contradiction.');
    if (edge.kind === 'private-link' && (nodes.get(edge.from)?.service !== 'azure.private-endpoint' || nodes.get(edge.from)?.config?.target !== edge.to)) add('PRIVATE_LINK_TARGET', path, edge.id, 'Private-link must point from its declared Private Endpoint to that endpoint target.');
    if (edge.kind === 'telemetry' && ['read', 'request'].includes(edge.label.toLowerCase())) add('EDGE_SEMANTICS', path, edge.id, 'Use an operation label that distinguishes telemetry from application requests.');
  });
  model.flows.forEach((flow, i) => {
    const sequence = flow.steps.map(id => edges.get(id));
    flow.steps.forEach(id => { if (!edges.has(id)) add('FLOW_EDGE', `/flows/${i}`, id, 'Reference an existing relationship.'); });
    sequence.forEach((edge, step) => {
      const previous = sequence[step - 1];
      if (previous && edge && previous.to !== edge.from) add('FLOW_DISCONNECTED', `/flows/${i}/steps/${step}`, `${previous.id} -> ${edge.id}`, 'A traversal must be a connected directed path; split side operations into a separate flow.');
      if (edge && ['dns-link', 'peering', 'association'].includes(edge.kind) && sequence.length > 1) add('FLOW_ASSOCIATION', `/flows/${i}`, edge.id, 'Associations describe configuration, not serial request hops. Use a separate single-step flow.');
    });
  });
  if (model.views[0].kind !== 'overview') add('OVERVIEW_FIRST', '/views/0', 'The landing view must be an overview.', 'Place the overview first.');
  const coveredNodes = new Set<string>(), coveredEdges = new Set<string>();
  model.views.forEach((view, i) => {
    const path = `/views/${i}`;
    if (view.nodes.length > 12) add('VIEW_DENSITY', path, `${view.nodes.length} primary nodes`, 'Split into focused views of at most 12 primary nodes; use explicit summaries for overview.');
    const selected = new Set([...view.nodes, ...view.groups]);
    view.nodes.forEach(id => { coveredNodes.add(id); if (!nodes.has(id)) add('VIEW_NODE', path, id, 'Select an existing component.'); });
    view.groups.forEach(id => { if (!boundaries.has(id)) add('VIEW_GROUP', path, id, 'Select an existing boundary.'); });
    view.edges.forEach(id => {
      coveredEdges.add(id);
      const edge = edges.get(id);
      if (!edge || !selected.has(edge.from) || !selected.has(edge.to)) add('VIEW_EDGE', path, id, 'Include both actual endpoints of every selected relationship; do not silently abbreviate it.');
    });
    view.flows.forEach(id => {
      const flow = flows.get(id);
      if (!flow || flow.steps.some(step => !view.edges.includes(step))) add('VIEW_FLOW', path, id, 'A view can trace only a flow whose complete edges are visible.');
    });
    const axes = new Set(view.groups.map(id => boundaries.get(id)?.kind).filter(Boolean));
    if (axes.has('functional') && (axes.has('subnet') || axes.has('vnet'))) add('VIEW_AXES', path, view.title, 'Keep functional stages distinct from physical network containment.');
  });
  nodes.forEach(node => { if (!coveredNodes.has(node.id)) add('UNCOVERED_NODE', '/views', node.id, 'Include this required component in at least one view.'); });
  edges.forEach(edge => { if (!coveredEdges.has(edge.id)) add('UNCOVERED_EDGE', '/views', edge.id, 'Include this required relationship in at least one view.'); });
  return errors;
}

export class ValidationError extends Error {
  constructor(public readonly diagnostics: Diagnostic[]) {
    super(diagnostics.map(d => `${d.code} ${d.path}: ${d.message}\n  Action: ${d.action}`).join('\n'));
    this.name = 'ValidationError';
  }
}
export async function assertArchitecture(input: unknown): Promise<Architecture> {
  const diagnostics = await validate(input);
  if (diagnostics.length) throw new ValidationError(diagnostics);
  return input as Architecture;
}
