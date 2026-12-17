import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { delimiter, dirname, join, relative, resolve, sep } from 'node:path';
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
    'package.json': json({ type: 'module', version: '1.0.0', dependencies: {} }),
    'package-lock.json': json({ lockfileVersion: 3 }),
    'dist/cli.js': 'console.log(JSON.stringify({args:process.argv.slice(2), cwd:process.cwd()}));',
    'scripts/local-package.mjs': await readFile(join(ROOT, 'scripts', 'local-package.mjs'), 'utf8'),
    'scripts/prepare-client.mjs': `
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest,preparedAssets} from './local-package.mjs';
const out=process.argv[process.argv.indexOf('--out')+1], source=resolve(dirname(fileURLToPath(import.meta.url)),'..');
await writeFile(process.env.CLOUD_DIAGRAM_TEST_COUNT,String(Number(await readFile(process.env.CLOUD_DIAGRAM_TEST_COUNT,'utf8'))+1));
if(process.env.CLOUD_DIAGRAM_TEST_FAIL==='1') {console.error('Controlled preparation failure');process.exit(3);}
const manifest=JSON.parse(await readFile(join(source,'local-bundle.json'),'utf8'));
for(const file of manifest.files) {await mkdir(dirname(join(out,file.path)),{recursive:true});await copyFile(join(source,file.path),join(out,file.path));}
await mkdir(join(out,'node_modules','fixture'),{recursive:true});
await writeFile(join(out,'node_modules','fixture','package.json'),'{"type":"module","main":"index.js","version":"1.0.0"}');
await writeFile(join(out,'node_modules','fixture','index.js'),'export const approved = true;');
await mkdir(join(out,'.cache','icons'),{recursive:true});
await writeFile(join(out,'.cache','icons','fixture.svg'),'<svg/>');
await writeFile(join(out,'client-runtime.json'),JSON.stringify({kind:'cloud-diagram-runtime',ready:true,version:'1.0.0',platform:process.platform,arch:process.arch,
lockSha256:digest(await readFile(join(out,'package-lock.json'))),assets:await preparedAssets(out)}));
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
  async function setCli(code: string) {
    const file = data.files.find(file => file.path === 'dist/cli.js')!;
    file.content = Buffer.from(code).toString('base64');
    file.sha256 = digest(code);
    await savePayload();
  }
  const run = (args: string[], options: { skill?: string; cwd?: string; env?: NodeJS.ProcessEnv; execArgv?: string[] } = {}) =>
    spawnSync(process.execPath, [...(options.execArgv ?? []), join(options.skill ?? skill, 'scripts', 'cloud-diagram.mjs'), ...args], {
      cwd: options.cwd ?? project, encoding: 'utf8',
      env: { ...process.env, CLOUD_DIAGRAM_HOME: undefined, CLOUD_DIAGRAM_CACHE: cache, CLOUD_DIAGRAM_TEST_COUNT: counter, ...options.env }
    });
  const approved = ['setup', '--approve-dependencies', '--accept-icon-terms', '--archives', directory];
  return { directory, skill, project, cache, counter, data, savePayload, setCli, run, approved };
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

test('project locators cannot authorize arbitrary code and explicit runtimes still require authentic payloads', async () => {
  const f = await fixture();
  try {
    const forged = join(f.project, 'unapproved runtime'), marker = join(f.directory, 'unapproved-execution.txt');
    await mkdir(join(forged, 'dist'), { recursive: true });
    await writeFile(join(forged, 'client-runtime.json'), json({
      kind: 'cloud-diagram-runtime', ready: true, version: '1.0.0', platform: process.platform, arch: process.arch
    }));
    await writeFile(join(forged, 'dist', 'cli.js'),
      `require('node:fs').writeFileSync(${JSON.stringify(marker)},'not authorized');`);
    await mkdir(join(f.project, '.cloud-diagram'));
    await writeFile(join(f.project, '.cloud-diagram', 'runtime.json'), json({ root: forged }));
    assert.equal(JSON.parse(f.run(['status']).stdout).ready, false);
    const blocked = f.run(['catalog', 'list']);
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /RUNTIME_NOT_PREPARED/);
    const explicit = f.run(['catalog', 'list'], { env: { CLOUD_DIAGRAM_HOME: forged } });
    assert.notEqual(explicit.status, 0);
    assert.match(explicit.stderr, /RUNTIME_CACHE_CHANGED/);
    await assert.rejects(stat(marker), { code: 'ENOENT' });
    assert.equal(f.run(f.approved).status, 0);
    assert.equal(f.run(['catalog', 'list']).status, 0, 'An untrusted project locator must not override the approved shared cache.');
    await assert.rejects(stat(marker), { code: 'ENOENT' });
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('a native skill ancestor receipt never authorizes selecting project code', async () => {
  const f = await fixture();
  try {
    const marker = join(f.directory, 'unapproved-native-execution.txt');
    await f.setCli(`import {writeFileSync} from 'node:fs'; writeFileSync(${JSON.stringify(marker)},'executed'); console.log('{}');`);
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const ancestor = join(f.project, '.agents'), native = join(ancestor, 'skills', 'azure-diagram');
    await rename(JSON.parse(prepared.stdout).root as string, ancestor);
    await cp(f.skill, native, { recursive: true });
    const status = f.run(['status'], { skill: native });
    assert.equal(status.status, 0, status.stderr);
    assert.equal(JSON.parse(status.stdout).ready, false);
    const blocked = f.run(['catalog', 'list'], { skill: native });
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /RUNTIME_NOT_PREPARED/);
    await assert.rejects(stat(marker), { code: 'ENOENT' });
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

for (const directory of ['dist', 'scripts']) {
  test(`unexpected ${directory} dependency shadows are refused before engine execution`, async () => {
    const f = await fixture();
    try {
      await f.setCli("import 'fixture'; console.log('{}');");
      const prepared = f.run(f.approved);
      assert.equal(prepared.status, 0, prepared.stderr);
      assert.equal(f.run(['catalog', 'list']).status, 0);
      const root = JSON.parse(prepared.stdout).root as string;
      const shadow = join(root, directory, 'node_modules', 'fixture'), marker = join(f.directory, 'shadow-execution.txt');
      await mkdir(shadow, { recursive: true });
      await writeFile(join(shadow, 'package.json'), json({ type: 'module', main: 'index.js' }));
      await writeFile(join(shadow, 'index.js'), `import {writeFileSync} from 'node:fs'; writeFileSync(${JSON.stringify(marker)},'executed');`);
      const blocked = f.run(['catalog', 'list']);
      assert.notEqual(blocked.status, 0);
      assert.match(blocked.stderr, /RUNTIME_CACHE_CHANGED.*RUNTIME_CODE_CHANGED/);
      await assert.rejects(stat(marker), { code: 'ENOENT' });
    } finally { await rm(f.directory, { recursive: true, force: true }); }
  });
}

test('prefixed engine options and positional terminators retain prepared icon-cache defaults', async () => {
  const f = await fixture();
  try {
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const icons = join(JSON.parse(prepared.stdout).root as string, '.cache', 'icons');
    const cases = [
      { args: ['--json', 'validate', 'model.json'], expected: ['--json', 'validate', 'model.json', '--icons', icons] },
      { args: ['--out', 'new-output', '--json', 'generate', 'model.json'],
        expected: ['--out', 'new-output', '--json', 'generate', 'model.json', '--icons', icons] },
      { args: ['--json', 'icons', 'status'], expected: ['--json', 'icons', 'status', '--cache', icons] },
      { args: ['validate', '--', '--icons'], expected: ['validate', '--icons', icons, '--', '--icons'] }
    ];
    for (const { args, expected } of cases) {
      const result = f.run(args);
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout).args, expected);
    }
    for (const option of ['--icons=', '--cache=']) {
      const invalid = f.run(['--json', 'validate', 'model.json', option]);
      assert.notEqual(invalid.status, 0);
      assert.match(invalid.stderr, /ICON_CACHE_ARGUMENT/);
    }
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

for (const damage of ['missing dependencies', 'changed dependency', 'missing icon', 'changed icon']) {
  test(`readiness rejects ${damage} and preserves the damaged cache`, async () => {
    const f = await fixture();
    try {
      const prepared = f.run(f.approved);
      assert.equal(prepared.status, 0, prepared.stderr);
      const root = JSON.parse(prepared.stdout).root as string;
      const target = damage.includes('depend') ? join(root, 'node_modules', 'fixture', 'index.js') : join(root, '.cache', 'icons', 'fixture.svg');
      if (damage === 'missing dependencies') await rm(join(root, 'node_modules'), { recursive: true });
      else if (damage === 'missing icon') await rm(target);
      else await writeFile(target, 'user-retouched asset');
      for (const args of [['status'], ['setup'], f.approved, ['generate', 'source.json', '--out', 'unused'],
        ['icons', 'import', '--pack', 'fixture', '--archive', 'fixture.zip']]) {
        const result = f.run(args);
        assert.notEqual(result.status, 0, JSON.stringify({ damage, args }));
        assert.match(result.stderr, /RUNTIME_CACHE_CHANGED/);
        assert.match(result.stderr, /new CLOUD_DIAGRAM_CACHE/);
      }
      assert.equal(await readFile(f.counter, 'utf8'), '1');
      if (damage.startsWith('changed')) assert.equal(await readFile(target, 'utf8'), 'user-retouched asset');
    } finally { await rm(f.directory, { recursive: true, force: true }); }
  });
}

test('shared icon imports require a separate explicit destination', async () => {
  const f = await fixture();
  try {
    const prepared = f.run(f.approved), root = JSON.parse(prepared.stdout).root as string;
    const shared = join(root, '.cache', 'icons'), separate = join(f.directory, 'new icons');
    for (const args of [[], ['--cache', shared], ['--cache', join(shared, 'nested')],
      ['--cache', separate, '--cache', shared], [`--cache=${separate}`, `--cache=${shared}`],
      ['--cache', separate, '--icons', shared]]) {
      const result = f.run(['icons', 'import', '--pack', 'fixture', '--archive', 'fixture.zip', ...args]);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /RUNTIME_CACHE_IMMUTABLE/);
    }
    const prefixed = f.run(['--json', '--pack', 'fixture', '--archive', 'fixture.zip', 'icons', 'import', '--cache', shared]);
    assert.notEqual(prefixed.status, 0);
    assert.match(prefixed.stderr, /RUNTIME_CACHE_IMMUTABLE/);
    for (const args of [['--cache', separate], ['--icons', separate], ['--cache', shared, '--icons', separate]]) {
      const allowed = f.run(['icons', 'import', '--pack', 'fixture', '--archive', 'fixture.zip', ...args]);
      assert.equal(allowed.status, 0, allowed.stderr);
    }
    assert.equal(await readFile(join(shared, 'fixture.svg'), 'utf8'), '<svg/>');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('a new icon destination cannot enter the shared runtime through an existing directory link', async () => {
  const f = await fixture();
  try {
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const root = JSON.parse(prepared.stdout).root as string, alias = join(f.directory, 'runtime alias');
    await symlink(root, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const blocked = f.run(['icons', 'import', '--pack', 'fixture', '--archive', 'fixture.zip', '--cache', join(alias, 'new icons')]);
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /RUNTIME_CACHE_IMMUTABLE/);
    await assert.rejects(stat(join(root, 'new icons')), { code: 'ENOENT' });
    assert.equal(await readFile(f.counter, 'utf8'), '1');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('setup preserves unknown and live locks, recovering only a proven-dead local owner', async () => {
  const f = await fixture();
  try {
    const lock = JSON.parse(await readFile(join(f.skill, 'resources', 'runtime-lock.json'), 'utf8')) as { sha256: string };
    const key = `1.0.0-${process.platform}-${process.arch}-${lock.sha256.slice(0, 16)}`, directory = join(f.cache, 'locks', key);
    await mkdir(directory, { recursive: true });
    assert.match(f.run(f.approved).stderr, /SETUP_IN_PROGRESS/);
    const owner = { pid: process.pid, host: hostname(), token: randomUUID() }, path = join(directory, 'owner.json');
    await writeFile(path, json(owner));
    assert.match(f.run(f.approved).stderr, /SETUP_IN_PROGRESS/);
    assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), owner);
    assert.equal(await readFile(f.counter, 'utf8'), '0');
    const exited = spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' });
    assert.equal(exited.status, 0, exited.stderr);
    owner.pid = Number(exited.stdout.trim());
    await writeFile(path, json(owner));
    const recovered = f.run(f.approved);
    assert.equal(recovered.status, 0, recovered.stderr);
    assert.deepEqual(JSON.parse(await readFile(join(f.cache, 'recovered-locks', `${key}-${owner.token}`, 'owner.json'), 'utf8')), owner);
    assert.deepEqual(await readdir(join(f.cache, 'locks')), []);
    assert.equal(await readFile(f.counter, 'utf8'), '1');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('setup rechecks readiness after acquiring a lock and reuses a concurrently published runtime', async () => {
  const f = await fixture();
  try {
    const first = f.run(f.approved);
    assert.equal(first.status, 0, first.stderr);
    const root = JSON.parse(first.stdout).root as string, held = join(f.directory, 'already prepared');
    await rename(root, held);
    const lock = join(f.cache, 'locks', root.split(/[\\/]/).at(-1)!);
    const preload = join(f.directory, 'publish-after-lock.cjs');
    await writeFile(preload, `
const fs=require('node:fs/promises'),{syncBuiltinESMExports}=require('node:module'),mkdir=fs.mkdir;
fs.mkdir=async(path,...args)=>{const result=await mkdir(path,...args);if(path===${JSON.stringify(lock)}) await fs.rename(${JSON.stringify(held)},${JSON.stringify(root)});return result;};
syncBuiltinESMExports();
`);
    const second = f.run(f.approved, { execArgv: ['--require', preload] });
    assert.equal(second.status, 0, second.stderr);
    assert.equal(JSON.parse(second.stdout).reused, true);
    assert.equal(await readFile(f.counter, 'utf8'), '1');
    assert.deepEqual(await readdir(join(f.cache, 'locks')), []);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('incomplete owner publication has an explicit alternate-cache recovery without deleting unknown locks', async () => {
  const f = await fixture();
  try {
    const preload = join(f.directory, 'failed-owner-write.cjs');
    await writeFile(preload, `
const fs=require('node:fs/promises'),{syncBuiltinESMExports}=require('node:module'),write=fs.writeFile;
fs.writeFile=async(path,...args)=>{if(String(path).endsWith('owner.json')) throw Object.assign(new Error('Controlled owner write failure'),{code:'EIO'});return write(path,...args);};
syncBuiltinESMExports();
`);
    const failed = f.run(f.approved, { execArgv: ['--require', preload] });
    assert.notEqual(failed.status, 0);
    assert.match(failed.stderr, /SETUP_LOCK_OWNER_WRITE.*new CLOUD_DIAGRAM_CACHE/);
    const locks = join(f.cache, 'locks'), [key] = await readdir(locks), owner = join(locks, key!, 'owner.json');
    await assert.rejects(stat(owner), { code: 'ENOENT' });
    assert.match(f.run(f.approved).stderr, /SETUP_IN_PROGRESS.*new CLOUD_DIAGRAM_CACHE/);
    await writeFile(owner, '{');
    assert.match(f.run(f.approved).stderr, /SETUP_IN_PROGRESS.*new CLOUD_DIAGRAM_CACHE/);
    const alternate = f.run(f.approved, { env: { CLOUD_DIAGRAM_CACHE: join(f.directory, 'explicitly approved alternate') } });
    assert.equal(alternate.status, 0, alternate.stderr);
    assert.equal(await readFile(f.counter, 'utf8'), '1');
    assert.equal(await readFile(owner, 'utf8'), '{');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('the canonical build removes stale compiler output without touching the shared test dist', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-clean-build-'));
  try {
    await mkdir(join(directory, 'src'));
    await mkdir(join(directory, 'dist'));
    await writeFile(join(directory, 'dist', 'deleted-module.js'), 'stale compiled module');
    await writeFile(join(directory, 'src', 'main.ts'), 'export const compiled = true;\n');
    await writeFile(join(directory, 'tsconfig.json'), json({
      compilerOptions: { outDir: 'dist', types: [], target: 'ES2022' }, files: ['src/main.ts']
    }));
    const metadata = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')) as { scripts: { build: string } };
    const result = spawnSync(metadata.scripts.build, {
      cwd: directory, encoding: 'utf8', shell: true, timeout: 30_000,
      env: { ...process.env, PATH: `${join(ROOT, 'node_modules', '.bin')}${delimiter}${process.env.PATH ?? ''}` }
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.deepEqual(await readdir(join(directory, 'dist')), ['main.js']);
  } finally { await rm(directory, { recursive: true, force: true }); }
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
