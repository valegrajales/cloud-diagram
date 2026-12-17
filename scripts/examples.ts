import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, json } from '../src/paths.js';
import { scenarios } from '../examples/scenarios.js';

for (const build of scenarios) {
  const model = build(), directory = join(ROOT, 'examples', model.id);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'architecture.json'), json(model));
  const requirements = `# ${model.title}\n\nConfirmed simulation. Use only these facts. Reference: ${model.evidence.find(e => e.id === 'reference')!.source}\n\n` +
    `Owners: ${model.owners.map(o => `${o.id} = ${o.name}`).join('; ')}.\n\n## Boundaries\n\n` +
    (model.boundaries.map(b => `- ${b.id}: ${b.name}; type ${b.kind}; owner ${b.owner}${b.parent ? `; parent ${b.parent}` : ''}.`).join('\n') || 'No boundary placement is specified.') +
    '\n\n## Confirmed components\n\n' + model.components.map(n => `- ${n.id}: ${n.name}; ${n.service ? `exact product ${n.service}` : `kind ${n.kind}`}; owner ${n.owner}; scopes ${n.memberships.join(', ') || 'none'}; responsibility: ${n.role}.` +
      (n.config ? ` Configuration: ${JSON.stringify(n.config)}.` : '') +
      (n.publicAccess ? ` Public access: ${n.publicAccess}; do not infer a different value.` : '') +
      (n.members ? ` Summary members: ${n.members.join(', ')}; detail view ${n.detailView}.` : '')).join('\n') +
    '\n\n## Directed operations (initiator -> destination)\n\n' + model.relationships.map(e =>
      `- ${e.id}: ${e.from} -> ${e.to}; ${e.kind}; ${e.label}; access ${e.access}${e.protocol ? `; protocol ${e.protocol}` : ''}; optional ${e.optional}.`).join('\n') +
    '\n\n## Required views and routes\n\n' + model.views.map(v =>
      `- ${v.id}: ${v.kind}, ${v.direction}; components [${v.nodes.join(', ')}]; groups [${v.groups.join(', ')}]; relationships [${v.edges.join(', ')}]; flows [${v.flows.join(', ')}].`).join('\n') +
    '\n' + model.flows.map(f => `- Flow ${f.id}: ${f.steps.join(' -> ')}.`).join('\n') +
    '\n\nUnlisted products, protocols, regions, redundancy, public-access settings and connections are not authorized. Functional stages are not subnets. A Private Endpoint does not disable public access. No deployments.\n';
  await writeFile(join(directory, 'requirements.md'), requirements);
}
console.log(`Wrote ${scenarios.length} explicit simulations and editable canonical models.`);
