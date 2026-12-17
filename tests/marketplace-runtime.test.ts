import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { ROOT, json } from '../src/paths.js';

const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
async function fixture() {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'cloud-diagram-marketplace-')));
  const skill = join(directory, 'independent skill'), project = join(directory, 'consumer'), cache = join(directory, 'private cache');
  await mkdir(join(skill, 'scripts'), { recursive: true });
  await mkdir(join(skill, 'resources'));
  await mkdir(project);
  const counter = join(directory, 'preparations.txt');
  await writeFile(counter, '0');
  await cp(join(ROOT, 'scripts', 'skill-runtime.mjs'), join(skill, 'scripts', 'cloud-diagram.mjs'));
  const sources: Record<string, string> = {
    'package.json': json({ type: 'module', version: '1.0.0' }),
    'dist/cli.js': 'console.log(JSON.stringify({args:process.argv.slice(2), cwd:process.cwd()}));',
    'scripts/prepare-client.mjs': `
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const out=process.argv[process.argv.indexOf('--out')+1], source=resolve(dirname(fileURLToPath(import.meta.url)),'..');
await writeFile(process.env.CLOUD_DIAGRAM_TEST_COUNT,String(Number(await readFile(process.env.CLOUD_DIAGRAM_TEST_COUNT,'utf8'))+1));
if(process.env.CLOUD_DIAGRAM_TEST_FAIL==='1') {console.error('Controlled preparation failure');process.exit(3);}
const manifest=JSON.parse(await readFile(join(source,'local-bundle.json'),'utf8'));
for(const file of manifest.files) {await mkdir(dirname(join(out,file.path)),{recursive:true});await copyFile(join(source,file.path),join(out,file.path));}
await writeFile(join(out,'client-runtime.json'),JSON.stringify({kind:'cloud-diagram-runtime',ready:true,version:'1.0.0',platform:process.platform,arch:process.arch}));
`,
    'scripts/fetch-assets.mjs': "throw new Error('UNEXPECTED_DOWNLOAD: existing test archives were supplied');"
  };
  const files = Object.entries(sources).sort(([a], [b]) => a.localeCompare(b, 'en')).map(([path, text]) => ({
    path, sha256: digest(text), content: Buffer.from(text).toString('base64')
  }));
  const data = { kind: 'cloud-diagram-runtime-payload', version: '1.0.0', files };
  async function savePayload() {
    const bytes = json(data);
    await writeFile(join(skill, 'resources', 'runtime.json'), bytes);
    await writeFile(join(skill, 'resources', 'runtime-lock.json'), json({
      kind: 'cloud-diagram-skill-runtime', version: '1.0.0', sha256: digest(bytes), dependencies: {}, packs: []
    }));
  }
  await savePayload();
  const run = (args: string[], options: { skill?: string; cwd?: string; env?: NodeJS.ProcessEnv } = {}) =>
    spawnSync(process.execPath, [join(options.skill ?? skill, 'scripts', 'cloud-diagram.mjs'), ...args], {
      cwd: options.cwd ?? project, encoding: 'utf8',
      env: { ...process.env, CLOUD_DIAGRAM_HOME: undefined, CLOUD_DIAGRAM_CACHE: cache, CLOUD_DIAGRAM_TEST_COUNT: counter, ...options.env }
    });
  const approved = ['setup', '--approve-dependencies', '--accept-icon-terms', '--archives', directory];
  return { directory, skill, project, cache, counter, data, savePayload, run, approved };
}

test('first-use planning and absent/partial permissions cause no setup or cache writes', async () => {
  const f = await fixture();
  try {
    for (const args of [['status'], ['setup', '--plan']]) {
      const result = f.run(args);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(JSON.parse(result.stdout).ready, false);
    }
    for (const args of [['setup'], ['setup', '--approve-dependencies'], ['setup', '--accept-icon-terms']]) {
      const result = f.run(args);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /SETUP_PERMISSION_REQUIRED/);
    }
    assert.notEqual(f.run(['paths']).status, 0);
    assert.equal(await readFile(f.counter, 'utf8'), '0');
    await assert.rejects(stat(f.cache), { code: 'ENOENT' });
    assert.deepEqual(await readdir(f.project), []);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('independently distributed skills prepare once and reuse the same versioned runtime in unrelated projects', async () => {
  const f = await fixture();
  try {
    const first = f.run(f.approved);
    assert.equal(first.status, 0, first.stderr);
    const prepared = JSON.parse(first.stdout) as { root: string; reused: boolean };
    assert.equal(prepared.reused, false);
    const reviewer = join(f.directory, 'separate reviewer'), other = join(f.directory, 'another consumer');
    await cp(f.skill, reviewer, { recursive: true });
    await mkdir(other);
    const again = f.run(['setup'], { skill: reviewer, cwd: other });
    assert.equal(again.status, 0, again.stderr);
    assert.deepEqual(JSON.parse(again.stdout), { ready: true, reused: true, root: prepared.root, version: '1.0.0' });
    assert.equal(JSON.parse(f.run(['setup', '--plan'], { skill: reviewer }).stdout).ready, true);
    assert.equal(await readFile(f.counter, 'utf8'), '1');
    const engine = f.run(['generate', 'source.json', '--out', 'new-output'], { skill: reviewer, cwd: other });
    assert.equal(engine.status, 0, engine.stderr);
    assert.deepEqual(JSON.parse(engine.stdout), {
      args: ['generate', 'source.json', '--out', 'new-output', '--icons', join(prepared.root, '.cache', 'icons')], cwd: other
    });
    assert.deepEqual(await readdir(other), []);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('failed setup retains diagnostics but activates no runtime and permits a corrected retry', async () => {
  const f = await fixture();
  try {
    const failed = f.run(f.approved, { env: { CLOUD_DIAGRAM_TEST_FAIL: '1' } });
    assert.notEqual(failed.status, 0);
    assert.match(failed.stderr, /Controlled preparation failure/);
    assert.match(failed.stderr, /No incomplete runtime was activated/);
    assert.equal(JSON.parse(f.run(['status']).stdout).ready, false);
    assert.equal((await readdir(join(f.cache, 'preparation'))).length, 1);
    assert.deepEqual(await readdir(join(f.cache, 'locks')), []);
    const corrected = f.run(f.approved);
    assert.equal(corrected.status, 0, corrected.stderr);
    assert.equal(await readFile(f.counter, 'utf8'), '2');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('corrupt payloads, unsafe file paths and retouched caches fail without overwriting existing bytes', async () => {
  const f = await fixture();
  try {
    const payloadPath = join(f.skill, 'resources', 'runtime.json'), original = await readFile(payloadPath);
    await writeFile(payloadPath, 'corrupted payload');
    assert.match(f.run(f.approved).stderr, /RUNTIME_PAYLOAD_HASH/);
    await assert.rejects(stat(f.cache), { code: 'ENOENT' });
    await writeFile(payloadPath, original);
    const previousPath = f.data.files[0]!.path;
    f.data.files[0]!.path = '../escaped.txt';
    await f.savePayload();
    assert.match(f.run(f.approved).stderr, /RUNTIME_PAYLOAD_PATH/);
    await assert.rejects(stat(join(f.directory, 'escaped.txt')), { code: 'ENOENT' });
    f.data.files[0]!.path = previousPath;
    await f.savePayload();
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const cli = join(JSON.parse(prepared.stdout).root as string, 'dist', 'cli.js');
    await writeFile(cli, 'user-retouched controlled fixture');
    assert.match(f.run(['setup']).stderr, /RUNTIME_CACHE_CHANGED: dist\/cli.js/);
    assert.equal(await readFile(cli, 'utf8'), 'user-retouched controlled fixture');
    assert.equal(await readFile(f.counter, 'utf8'), '1');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('HTTP catalog entries carry every reference and an identical authentic runtime without sibling or repository dependencies', async () => {
  const index = JSON.parse(await readFile(join(ROOT, 'skills', 'index.json'), 'utf8')) as {
    skills: { name: string; version: string; files: string[] }[];
  };
  const payloads: string[] = [];
  for (const entry of index.skills) {
    const directory = join(ROOT, 'skills', entry.name), listed = new Set(entry.files);
    const definition = await readFile(join(directory, 'SKILL.md'), 'utf8');
    for (const [, target] of definition.matchAll(/\]\(([^)#]+\.md)(?:#[^)]*)?\)/g)) {
      const resolved = relative(directory, resolve(directory, target!)).split(sep).join('/');
      assert.ok(!resolved.startsWith('../') && listed.has(resolved), `${entry.name}: missing local reference ${target}`);
    }
    for (const path of entry.files) {
      assert.ok(!path.split('/').includes('..') && !path.includes('\\') && !path.includes(':'));
      assert.ok((await stat(join(directory, path))).isFile());
    }
    const raw = await readFile(join(directory, 'resources', 'runtime.json'));
    payloads.push(digest(raw));
    const lock = JSON.parse(await readFile(join(directory, 'resources', 'runtime-lock.json'), 'utf8')) as { sha256: string; version: string };
    assert.equal(lock.sha256, digest(raw));
    assert.equal(entry.version, lock.version);
    const data = JSON.parse(raw.toString('utf8')) as { files: { path: string; sha256: string; content: string }[] };
    for (const file of data.files) {
      const decoded = Buffer.from(file.content, 'base64'), source = await readFile(join(ROOT, file.path));
      const normalized = file.path.endsWith('.ttf') ? source : Buffer.from(source.toString('utf8').replace(/\r\n/g, '\n'));
      assert.equal(digest(decoded), file.sha256);
      assert.ok(decoded.equals(normalized), `Stale embedded product file: ${file.path}`);
      assert.doesNotMatch(file.path, /(^|\/)(?:node_modules|\.cache|output|skills)(?:\/|$)|\.zip$/i);
    }
  }
  assert.equal(new Set(payloads).size, 1, 'Independent skill deliveries must share one canonical engine payload/cache key.');
});
