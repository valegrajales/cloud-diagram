import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, resolve } from 'node:path';
import { scenarios } from '../examples/scenarios.js';
import { ROOT, json, readJson } from '../src/paths.js';
import { assertArchitecture } from '../src/validate.js';
import { generate } from '../src/delivery.js';
import type { Architecture } from '../src/types.js';

interface Expectation { text: string; passed: boolean; evidence: string }
interface Metadata { eval_id: number; eval_name: string; assertions: string[] }
interface Grading { expectations: Expectation[]; summary: { passed: number; failed: number; total: number; pass_rate: number } }
const workspace = resolve(process.argv[2] ?? join(ROOT, 'skills', 'azure-diagram-workspace', 'iteration-1'));
const renderRoot = process.argv[3] ? resolve(process.argv[3]) : undefined;
if (renderRoot) await mkdir(renderRoot, { recursive: false });
const arms = ['with_skill', 'without_skill'] as const;
const sorted = (values: string[]): string[] => [...values].sort();
const rows = <T extends { id: string }>(items: T[], project: (item: T) => unknown): object =>
  Object.fromEntries([...items].sort((a, b) => a.id.localeCompare(b.id)).map(item => [item.id, project(item)]));
function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, normalize(v)]));
  return value;
}
const equivalent = (a: unknown, b: unknown): boolean => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
function comparison(expected: object, actual: object): { passed: boolean; evidence: string } {
  const a = new Map(Object.entries(expected)), b = new Map(Object.entries(actual));
  const missing = [...a.keys()].filter(id => !b.has(id)), extra = [...b.keys()].filter(id => !a.has(id));
  const changed = [...a.keys()].filter(id => b.has(id) && !equivalent(a.get(id), b.get(id)));
  const passed = !missing.length && !extra.length && !changed.length;
  return { passed, evidence: passed ? `All ${a.size} confirmed entries match; no additional entries.` :
    `Missing: ${missing.join(', ') || 'none'}; extra: ${extra.join(', ') || 'none'}; changed: ${changed.join(', ') || 'none'}.` };
}
function facts(model: Architecture): object[] {
  return [
    rows(model.components, n => ({ name: n.name, kind: n.service && ['service', 'application', 'data', 'external'].includes(n.kind) ? 'product' : n.kind, service: n.service,
      config: n.config ?? {}, members: sorted(n.members ?? []), detailView: n.detailView })),
    {
      owners: rows(model.owners, n => n.name),
      boundaries: rows(model.boundaries, n => ({ name: n.name, kind: n.kind, owner: n.owner, parent: n.parent })),
      placement: rows(model.components, n => ({ owner: n.owner, memberships: sorted(n.memberships), publicAccess: n.publicAccess ?? 'unknown' }))
    },
    rows(model.relationships, e => ({ from: e.from, to: e.to, kind: e.kind, label: e.label,
      access: e.access, protocol: e.protocol, optional: e.optional, data: e.data })),
    {
      views: rows(model.views, v => ({ kind: v.kind, direction: v.direction, nodes: sorted(v.nodes), groups: sorted(v.groups), edges: sorted(v.edges),
        flows: sorted(v.flows) })),
      flows: rows(model.flows, f => f.steps)
    }
  ];
}
const results: { eval_id: number; configuration: string; run_number: number; result: Grading['summary']; expectations: Expectation[] }[] = [];
const deliveries: object[] = [];
for (const name of (await readdir(workspace)).filter(name => /^eval-\d+-/.test(name)).sort((a, b) =>
  Number(a.split('-')[1]) - Number(b.split('-')[1]))) {
  const directory = join(workspace, name), metadata = await readJson<Metadata>(join(directory, 'eval_metadata.json'));
  for (const arm of arms) {
    const run = join(directory, arm), output = join(run, 'outputs');
    let expectations: Expectation[];
    if (metadata.eval_name === 'ambiguous-private-api') {
      try {
        const independent = await readJson<{ expectations: Expectation[] }>(join(run, 'independent-grading.json'));
        if (independent.expectations.length !== metadata.assertions.length ||
            independent.expectations.some((e, i) => e.text !== metadata.assertions[i] || typeof e.passed !== 'boolean' || !e.evidence)) {
          throw new Error('Independent clarification grading does not match the predeclared assertions.');
        }
        expectations = independent.expectations;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        expectations = metadata.assertions.map(text => ({ text, passed: false, evidence: 'Pending independent semantic review of clarification questions; not presumed passed.' }));
      }
    } else {
      let model: Architecture | undefined, failure = '';
      try { model = await assertArchitecture(await readJson<unknown>(join(output, 'architecture.json'))); }
      catch (error) { failure = error instanceof Error ? error.message : String(error); }
      expectations = [{ text: metadata.assertions[0], passed: !!model, evidence: model ? 'Actual Ajv schema and Azure semantic validation passed.' : failure }];
      if (model) {
        const expected = scenarios.find(build => build().id === metadata.eval_name)!(), left = facts(expected), right = facts(model);
        for (let i = 0; i < left.length; i++) expectations.push({ text: metadata.assertions[i + 1], ...comparison(left[i], right[i]) });
        const evidence = new Map(model.evidence.map(item => [item.id, item]));
        const unconfirmed = [...model.boundaries, ...model.components, ...model.relationships, ...model.decisions].filter(entity =>
          !entity.evidence.some(id => ['requirement', 'confirmation'].includes(evidence.get(id)?.kind ?? '') && !!evidence.get(id)?.source.trim()));
        expectations.push({ text: metadata.assertions[5], passed: !unconfirmed.length,
          evidence: unconfirmed.length ? `Missing direct requirement/confirmation: ${unconfirmed.map(entity => entity.id).join(', ')}.` :
            'Every boundary, component, operation and decision cites a nonempty direct requirement/confirmation source; factual equality is checked separately.' });
        if (renderRoot) {
          const delivery = join(renderRoot, `${metadata.eval_id}-${metadata.eval_name}-${arm}`);
          try {
            const receipt = await generate(join(output, 'architecture.json'), delivery, join(ROOT, '.cache', 'icons'));
            await copyFile(join(delivery, 'overview.png'), join(output, 'overview.png'), constants.COPYFILE_EXCL);
            deliveries.push({ eval: metadata.eval_name, arm, authoringPassed: expectations.every(e => e.passed),
              accepted: true, directory: delivery, views: receipt.views.length });
          } catch (error) {
            deliveries.push({ eval: metadata.eval_name, arm, accepted: false, error: error instanceof Error ? error.message : String(error) });
          }
        }
      } else for (const text of metadata.assertions.slice(1)) expectations.push({ text, passed: false, evidence: 'No valid canonical model; facts cannot be accepted.' });
    }
    const passed = expectations.filter(e => e.passed).length, total = expectations.length;
    const summary = { passed, failed: total - passed, total, pass_rate: passed / total };
    await writeFile(join(run, 'grading.json'), json({ expectations, summary, user_notes_summary: {
      uncertainties: ['Authoring token counts and execution duration were not supplied by the runtime. One run per case/arm, not repeated sampling.'],
      needs_review: [], workarounds: []
    } }));
    results.push({ eval_id: metadata.eval_id, configuration: arm, run_number: 1, result: summary, expectations });
    console.log(`${metadata.eval_name}/${arm}: ${passed}/${total}`);
  }
}
function stats(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return { mean, stddev: values.length > 1 ? Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1)) : 0,
    min: Math.min(...values), max: Math.max(...values) };
}
const runSummary = Object.fromEntries(arms.map(arm => [arm, { pass_rate: stats(results.filter(run => run.configuration === arm).map(run => run.result.pass_rate)) }]));
const notes = [
  'Real paired authoring by fresh independent agents, not fixed-JSON renderer regression. One run per case/configuration.',
  'Identical detailed confirmed briefs, schema, catalog and CLI validation access. Only the skill arm reads the new skill/model contract. Input isolation is prompt-enforced, not a filesystem sandbox.',
  'Execution duration, token count, tool-call counts and executor model ID were not supplied; these metrics are deliberately omitted, not zero-filled.',
  'The shipped aggregator zero-fills missing time/tokens and expects an additional run-N directory. This manual benchmark preserves its viewer schema without fabricating those metrics.',
  'Grader correction after independent review: product-only briefs do not fix service/application/data/external classification, and an omitted unspecified public-access value is equivalent to unknown. Initial stricter grades are preserved as benchmark-projection-v1.json.',
  'The mechanical flow projection remains conservative: it rejects extra named flows not requested in a confirmed-only brief. The independent semantic reviewer treated connected graph-derived presentation paths as a noncritical caveat rather than failure; both judgments are retained.',
  'Structured briefs and a strong shared validator can make assertions non-discriminating. A tie is not evidence that the skill improves quality or efficiency.',
  'Render acceptance is recorded separately from authoring scores. Human visual preference and approval are not inferred from automated grades.'
];
await writeFile(join(workspace, 'benchmark.json'), json({
  metadata: { skill_name: 'azure-diagram', skill_path: 'skills/azure-diagram', executor_model: 'Runtime-selected; exact executor ID not exposed',
    analyzer_model: 'gpt-6.1-sol', timestamp: new Date().toISOString(), evals_run: [...new Set(results.map(r => r.eval_id))], runs_per_configuration: 1 },
  runs: results, run_summary: { ...runSummary, delta: { pass_rate: (runSummary.with_skill.pass_rate.mean - runSummary.without_skill.pass_rate.mean).toFixed(4) } }, notes
}));
if (renderRoot) await writeFile(join(renderRoot, 'render-results.json'), json({ deliveries }));
await writeFile(join(workspace, 'analysis.json'), json({
  cases: results.length / 2, arms: 2, genuineAuthoringRuns: results.length, telemetry: 'unmeasured',
  completePasses: Object.fromEntries(arms.map(arm => [arm, results.filter(run => run.configuration === arm && run.result.failed === 0).length])),
  nonDiscriminatingAssertions: [...new Set(results.flatMap(run => run.expectations.map(e => e.text)))].filter(text => {
    const matching = results.flatMap(run => run.expectations.filter(e => e.text === text));
    return matching.every(e => e.passed);
  }),
  notes
}));
if (deliveries.some(result => 'accepted' in result && result.accepted === false)) process.exitCode = 1;
