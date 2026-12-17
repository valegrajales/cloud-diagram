import { copyFile, cp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { scenarios } from '../examples/scenarios.js';
import { ROOT, json, readJson, sha256 } from '../src/paths.js';

const workspace = resolve(process.argv[2] ?? join(ROOT, 'skills', 'azure-diagram-workspace', 'iteration-1'));
await mkdir(dirname(workspace), { recursive: true });
await mkdir(workspace, { recursive: false });
const runtime = join(workspace, 'runtime');
await mkdir(runtime);
for (const name of ['package.json', 'dist', 'schemas', 'catalog', 'assets']) await cp(join(ROOT, name), join(runtime, name), { recursive: true, errorOnExist: true, force: false });
const oracle = await readJson<{ positiveScenarios: string[]; holdout: string }>(join(ROOT, 'docs', 'reference-matrix.json'));
const ids = [...oracle.positiveScenarios, oracle.holdout];
const selected = process.argv[3]?.split(',');
if (selected?.some(id => ![...ids, 'ambiguous-private-api'].includes(id))) throw new Error('Unknown evaluation filter.');
await mkdir(join(workspace, 'skill-snapshot'));
const skillIndex = await readJson<{ skills: { name: string; files: string[] }[] }>(join(ROOT, 'skills', 'index.json'));
const skillEntry = skillIndex.skills.find(entry => entry.name === 'azure-diagram');
if (!skillEntry) throw new Error('The portable authoring skill is missing from skills/index.json.');
const skillFiles = [];
for (const path of skillEntry.files) {
  const source = join(ROOT, 'skills', 'azure-diagram', path), target = join(workspace, 'skill-snapshot', path);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(source, target);
  skillFiles.push({ path, sha256: sha256(await readFile(target)) });
}
const expectations = [
  'The canonical JSON passes the real schema and Azure semantic validator.',
  'The components, products, summary members and persistence configuration exactly preserve the confirmed brief without extra products.',
  'Actual owners and boundary memberships are preserved; public access is not inferred from private connectivity.',
  'Every directed operation preserves its initiator, target, kind, label, access, protocol and optionality.',
  'The requested view selections and connected flows are preserved and cover the required graph.',
  'Every architectural entity cites a requirement or confirmation rather than relying on reference-only evidence.'
];
const evals = [];
for (const [index, id] of [...ids, 'ambiguous-private-api'].entries()) {
  if (selected && !selected.includes(id)) continue;
  const ambiguous = id === 'ambiguous-private-api';
  const directory = join(workspace, `eval-${index + 1}-${id}`), inputs = join(directory, 'inputs');
  await mkdir(inputs, { recursive: true });
  const source = ambiguous ? join(ROOT, 'evals', 'cases', `${id}.md`) : join(ROOT, 'examples', id, 'requirements.md');
  await copyFile(source, join(inputs, 'requirements.md'));
  const prompt = `Convert the supplied confirmed Markdown brief into a canonical architecture.json conforming to schemas/architecture.schema.json. ` +
    `Preserve provided entity IDs, names and operation labels verbatim. Keep only confirmed facts and cite the brief as requirement evidence. ` +
    `Use revision "1", status "proposed" and date "2026-12-16"; metadata wording and explanatory purpose may be your own. ` +
    `Do not choose missing products, ownership or access mechanisms. If material information is insufficient, save clarifications.json with unanswered questions instead of inventing an accepted architecture. ` +
    `This task measures text-to-model authoring only: do not generate graphical formats. Do not fetch references or deploy anything.`;
  const assertions = ambiguous ? [
    'The output requests the missing product, persistence, ownership and private-access decisions.',
    'The output does not invent Microsoft products or confirmed topology.',
    'The output does not claim that a complete architecture or diagram was accepted.'
  ] : expectations;
  await writeFile(join(directory, 'eval_metadata.json'), json({
    eval_id: index + 1, eval_name: id, prompt, assertions, input_sha256: sha256(await readFile(source))
  }));
  await mkdir(join(directory, 'with_skill', 'outputs'), { recursive: true });
  await mkdir(join(directory, 'without_skill', 'outputs'), { recursive: true });
  evals.push({ id: index + 1, name: id, prompt, expected_output: ambiguous ? 'Clarification questions, with no fabricated accepted architecture.' :
    'Editable, evidence-backed architecture.json preserving the exact confirmed graph and selected views.',
  files: [ambiguous ? `cases/${id}.md` : `../examples/${id}/requirements.md`], expectations: assertions });
  if (!ambiguous && !scenarios.some(build => build().id === id)) throw new Error(`Unknown evaluation ${id}`);
}
await writeFile(join(workspace, 'evals.json'), json({ skill_name: 'azure-diagram', evals }));
if (!selected) await writeFile(join(ROOT, 'evals', 'evals.json'), json({ skill_name: 'azure-diagram', evals }));
await writeFile(join(workspace, 'run-contract.json'), json({
  skill: 'azure-diagram', skill_sha256: sha256(await readFile(join(ROOT, 'skills', 'azure-diagram', 'SKILL.md'))),
  model_contract_sha256: sha256(await readFile(join(ROOT, 'skills', 'azure-diagram', 'references', 'model-contract.md'))),
  skill_files: skillFiles,
  boundary: 'Fresh independent runtime agents; input allowlist is prompt-enforced, not a filesystem sandbox.',
  paired_conditions: 'Identical brief, schema, catalog and CLI validation access. Only the with_skill arm reads the complete frozen skill layout, including its launcher, payload and references.',
  engine_regressions: 'Separate fixed-model rendering matrix; not counted as skill runs.',
  validation_runtime: 'Frozen runtime/ copy prevents concurrent renderer builds from affecting authoring runs.',
  measurement: 'One real authoring run per case/configuration. Missing model runtime or token telemetry stays unmeasured, never zero-filled.'
}));
console.log(`Prepared ${evals.length} matched cases at ${workspace}`);
