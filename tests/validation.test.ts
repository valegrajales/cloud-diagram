import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../src/validate.js';
import { catalog, resolveService } from '../src/catalog.js';
import { pilot, protectApis, scenarios } from '../examples/scenarios.js';

test('all fixed, explicitly confirmed simulations validate without inventing fields', async () => {
  for (const build of scenarios) {
    const model = build();
    assert.deepEqual(await validate(model), [], model.id);
  }
});
test('ambiguity blocks drawing instead of choosing a database or access mechanism', async () => {
  const model = pilot();
  model.decisions.push({ id: 'database-choice', question: 'Which database product is confirmed?', status: 'unresolved', evidence: [] });
  assert.ok((await validate(model)).some(d => d.code === 'CLARIFICATION_REQUIRED' && d.path === '/decisions/0'));
});
test('Private Endpoint does not inject PaaS or determine its public access', async () => {
  const model = pilot(), app = model.components.find(n => n.id === 'app')!;
  app.memberships.push('endpoints-subnet'); delete app.publicAccess;
  const codes = (await validate(model)).map(d => d.code);
  assert.ok(codes.includes('PAAS_NETWORK_PLACEMENT'));
  assert.ok(codes.includes('PUBLIC_ACCESS_UNCONFIRMED'));
});
test('App Service inbound and outbound subnets remain distinct', async () => {
  const model = pilot(), app = model.components.find(n => n.id === 'app')!;
  app.config!.integrationSubnet = 'endpoints-subnet';
  assert.ok((await validate(model)).some(d => d.code === 'APP_INTEGRATION_SHARED'));
  model.relationships.find(e => e.id === 'outbound-integration')!.from = 'integration-subnet';
  assert.ok((await validate(model)).some(d => d.code === 'INTEGRATION_DIRECTION'));
});
test('App Service separates Private Endpoints with inherited subnet membership', async () => {
  const model = pilot(), endpoint = model.components.find(node => node.id === 'app-endpoint')!;
  const security = { id: 'endpoint-security', name: 'Endpoint security', kind: 'security' as const,
    parent: 'integration-subnet', owner: 'workload', evidence: ['requirements'] };
  model.boundaries.push(security);
  endpoint.memberships = [security.id];
  assert.deepEqual((await validate(model)).map(({ code, path }) => ({ code, path })), [
    { code: 'APP_INTEGRATION_SHARED', path: `/components/${model.components.findIndex(node => node.id === 'app')}` }
  ]);
  security.parent = 'endpoints-subnet';
  assert.deepEqual(await validate(model), []);
});
test('every App Service integration edge matches its confirmed outbound subnet', async () => {
  const model = pilot(), app = model.components.find(node => node.id === 'app')!;
  const integration = model.relationships.find(edge => edge.id === 'outbound-integration')!;
  const extra = { ...integration, id: 'conflicting-integration', to: 'endpoints-subnet' };
  model.relationships.push(extra);
  model.views.find(view => view.edges.includes(integration.id))!.edges.push(extra.id);
  assert.ok((await validate(model)).some(d => d.code === 'INTEGRATION_SUBNET' &&
    d.path === `/relationships/${model.relationships.length - 1}/to`));
  extra.to = app.config!.integrationSubnet!;
  assert.deepEqual(await validate(model), []);
  delete app.config!.integrationSubnet;
  assert.ok((await validate(model)).some(d => d.code === 'INTEGRATION_SUBNET'));
});
test('DNS links and subnet ownership cannot be confused with request traffic', async () => {
  const model = pilot();
  model.components.find(n => n.id === 'dns')!.memberships = ['endpoints-subnet'];
  model.relationships.find(e => e.id === 'dns-vnet')!.to = 'app';
  const codes = (await validate(model)).map(d => d.code);
  assert.ok(codes.includes('DNS_PLACEMENT'));
  assert.ok(codes.includes('DNS_LINK'));
});
test('view coverage, stable IDs and directed connected routes are checked', async () => {
  const model = pilot();
  model.relationships.find(e => e.id === 'app-pe-link')!.from = 'app';
  model.views.forEach(view => { view.edges = view.edges.filter(id => id !== 'dns-vnet'); });
  model.components.push(structuredClone(model.components[0]));
  const codes = (await validate(model)).map(d => d.code);
  assert.ok(codes.includes('DUPLICATE_ID'));
  assert.ok(codes.includes('FLOW_DISCONNECTED'));
  assert.ok(codes.includes('UNCOVERED_EDGE'));
});
test('generic aliases require an explicit product choice', async () => {
  const model = pilot();
  model.components.find(n => n.id === 'app')!.service = 'Foundry';
  assert.ok((await validate(model)).some(d => d.code === 'SERVICE_AMBIGUOUS'));
  assert.equal(resolveService('Foundry', await catalog()).length, 2);
});
test('APIM mode and tier control injection and outbound integration independently', async () => {
  const model = protectApis(), apim = model.components.find(node => node.service === 'azure.apim')!;
  delete apim.config!.mode;
  assert.ok((await validate(model)).some(d => d.code === 'APIM_MODE_REQUIRED'));
  apim.config!.mode = 'internal'; apim.config!.tier = 'standard-v2';
  assert.ok((await validate(model)).some(d => d.code === 'APIM_INJECTION_TIER'));
  apim.config!.mode = 'outbound-integration'; apim.config!.tier = 'premium';
  assert.ok((await validate(model)).some(d => d.code === 'APIM_INTEGRATION_TIER'));
  assert.ok((await validate(model)).some(d => d.code === 'APIM_MODE_PLACEMENT'));
});
test('non-injected APIM and AI Gateway cannot belong to a VNet or subnet', async () => {
  for (const service of ['azure.apim', 'azure.ai-gateway']) {
    for (const mode of ['none', 'private-endpoint', 'outbound-integration'] as const) {
      const model = protectApis(), apim = model.components.find(node => node.service === 'azure.apim')!;
      apim.service = service;
      apim.config = { mode, tier: mode === 'outbound-integration' ? 'standard-v2' : 'standard' };
      for (const boundary of model.boundaries.filter(boundary => ['vnet', 'subnet'].includes(boundary.kind))) {
        apim.memberships = [boundary.id];
        assert.ok((await validate(model)).some(d => d.code === 'APIM_MODE_PLACEMENT'),
          `${service}/${mode}/${boundary.id}`);
      }
      apim.memberships = [];
      assert.deepEqual(await validate(model), [], `${service}/${mode}/outside-network`);
    }
  }
});
test('references alone cannot confirm solution-specific topology', async () => {
  const model = pilot();
  model.components[0].evidence = ['reference'];
  assert.ok((await validate(model)).some(d => d.code === 'UNCONFIRMED'));
});
test('cycles and invented summary shortcuts fail before layout', async () => {
  const model = pilot();
  model.boundaries.find(b => b.id === 'vnet')!.parent = 'endpoints-subnet';
  assert.ok((await validate(model)).some(d => d.code === 'BOUNDARY_CYCLE'));
});
