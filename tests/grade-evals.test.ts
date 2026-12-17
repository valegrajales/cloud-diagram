import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { protectApis, sre } from '../examples/scenarios.js';
import { ROOT, json, readJson, sha256 } from '../src/paths.js';
import type { Architecture } from '../src/types.js';

interface Grading {
  expectations: { passed: boolean; evidence: string }[];
  summary: { passed: number; failed: number; total: number; pass_rate: number };
}

test('evaluation preparation freezes all required skill files and starts its CLI without rebuilding shared dist', async () => {
  const parent = join(ROOT, '.cache', 'evaluation-tests');
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(join(parent, 'frozen-')), workspace = join(directory, 'iteration');
  try {
    const shared = await stat(join(ROOT, 'dist', 'cli.js'));
    execFileSync(process.execPath, ['--import', 'tsx', join(ROOT, 'scripts', 'prepare-evals.ts'),
      workspace, 'ambiguous-private-api'], { cwd: ROOT, encoding: 'utf8', timeout: 30_000 });
    const runtime = join(workspace, 'runtime');
    assert.deepEqual(await readFile(join(runtime, 'package.json')), await readFile(join(ROOT, 'package.json')));
    const help = execFileSync(process.execPath, [join(runtime, 'dist', 'cli.js'), '--help'], {
      cwd: directory, encoding: 'utf8', timeout: 30_000
    });
    assert.match(help, /cloud-diagram \(local; no inference, cloud or network calls\)/);
    assert.match(help, /generate architecture\.json/);
    const cache = join(directory, 'unused-cache'), launcher = join(workspace, 'skill-snapshot', 'scripts', 'cloud-diagram.mjs');
    const model = join(directory, 'source.json');
    await writeFile(model, json(sre()));
    for (const existingCache of [false, true]) {
      if (existingCache) {
        await mkdir(cache);
        await writeFile(join(cache, 'unrelated-cache.txt'), 'must not select another engine');
      }
      const options = {
        cwd: directory, encoding: 'utf8' as const, timeout: 30_000,
        env: { ...process.env, CLOUD_DIAGRAM_HOME: join(directory, 'unrelated-home'), CLOUD_DIAGRAM_CACHE: cache }
      };
      const paths = JSON.parse(execFileSync(process.execPath, [launcher, 'paths'], options)) as {
        root: string; cli: string; schema: string; catalog: string; mode: string;
      };
      assert.equal(paths.root, runtime);
      assert.equal(paths.cli, join(runtime, 'dist', 'cli.js'));
      assert.equal(paths.schema, join(runtime, 'schemas', 'architecture.schema.json'));
      assert.equal(paths.catalog, join(runtime, 'catalog', 'services.json'));
      assert.equal(paths.mode, 'frozen-evaluation');
      const validated = JSON.parse(execFileSync(process.execPath, [launcher, 'validate', model, '--json'], options));
      assert.equal(validated.valid, true);
      assert.equal(validated.iconCheck, false);
      if (!existingCache) await assert.rejects(stat(cache), { code: 'ENOENT' });
    }
    const index = await readJson<{ skills: { name: string; files: string[] }[] }>(join(ROOT, 'skills', 'index.json'));
    const entry = index.skills.find(skill => skill.name === 'azure-diagram')!;
    const contract = await readJson<{ skill_files: { path: string; sha256: string; source_sha256: string }[] }>(join(workspace, 'run-contract.json'));
    assert.deepEqual(contract.skill_files.map(file => file.path), entry.files);
    for (const file of contract.skill_files) {
      const bytes = await readFile(join(workspace, 'skill-snapshot', file.path));
      const source = await readFile(join(ROOT, 'skills', 'azure-diagram', file.path));
      assert.equal(file.source_sha256, sha256(source));
      if (file.path === 'scripts/cloud-diagram.mjs') {
        assert.deepEqual(await readFile(join(workspace, 'distribution-launcher.mjs')), source);
      } else assert.ok(bytes.equals(source));
      assert.equal(file.sha256, sha256(bytes));
    }
    assert.equal((await stat(join(ROOT, 'dist', 'cli.js'))).mtimeMs, shared.mtimeMs);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

async function grade(expected: Architecture, actual: Architecture): Promise<Grading[]> {
  const workspace = await mkdtemp(join(tmpdir(), 'cloud-diagram-grading-'));
  try {
    const manifest = await readJson<{ evals: { name: string; expectations: string[] }[] }>(join(ROOT, 'evals', 'evals.json'));
    const metadata = manifest.evals.find(entry => entry.name === expected.id)!;
    const directory = join(workspace, `eval-1-${expected.id}`);
    for (const [arm, model] of [['with_skill', expected], ['without_skill', actual]] as const) {
      const output = join(directory, arm, 'outputs');
      await mkdir(output, { recursive: true });
      await writeFile(join(output, 'architecture.json'), json(model));
    }
    await writeFile(join(directory, 'eval_metadata.json'), json({
      eval_id: 1, eval_name: expected.id, assertions: metadata.expectations
    }));
    execFileSync(process.execPath, ['--import', 'tsx', join(ROOT, 'scripts', 'grade-evals.ts'), workspace], {
      cwd: ROOT, encoding: 'utf8', timeout: 30_000
    });
    return await Promise.all(['with_skill', 'without_skill'].map(arm =>
      readJson<Grading>(join(directory, arm, 'grading.json'))));
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

const cases: { name: string; build: () => Architecture; change: (model: Architecture) => void; passed: boolean }[] = [
  {
    name: 'rejects removal of every view flow selection even when global definitions remain',
    build: protectApis, change: model => { model.views.forEach(view => { view.flows = []; }); }, passed: false
  },
  {
    name: 'rejects a missing selection in one view even when another view still selects that flow',
    build: protectApis, change: model => { model.views[1].flows = model.views[1].flows.slice(1); }, passed: false
  },
  {
    name: 'accepts equivalent reordered flow selections',
    build: protectApis, change: model => { model.views.forEach(view => { view.flows.reverse(); }); }, passed: true
  },
  {
    name: 'accepts views with no requested flow selections',
    build: sre, change: () => {}, passed: true
  }
];

for (const { name, build, change, passed } of cases) {
  test(`grading ${name}`, async () => {
    const expected = build(), actual = build();
    change(actual);
    assert.deepEqual(actual.flows, expected.flows, 'Global flow definitions must remain unchanged.');
    const [control, candidate] = await grade(expected, actual);
    assert.deepEqual(control.expectations.map(entry => entry.passed), [true, true, true, true, true, true]);
    assert.deepEqual(candidate.expectations.map(entry => entry.passed), [true, true, true, true, passed, true],
      JSON.stringify(candidate.summary));
    assert.equal(candidate.summary.passed, passed ? 6 : 5);
    assert.equal(candidate.summary.failed, passed ? 0 : 1);
    assert.equal(candidate.summary.total, 6);
  });
}
