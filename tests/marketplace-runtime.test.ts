import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { chmod, cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { basename, delimiter, dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, json, readJson } from '../src/paths.js';

const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const { runtimeLibc } = await import(pathToFileURL(join(ROOT, 'scripts', 'local-package.mjs')).href);
async function fileSymlink(target: string, path: string, context: TestContext) {
  try { await symlink(target, path, 'file'); return true; }
  catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (!['EPERM', 'EACCES', 'ENOTSUP', 'ENOSYS'].includes(code ?? '')) throw error;
    context.skip(`File symlinks are unavailable: ${code}`);
    return false;
  }
}
async function fixture(dependencyFiles: Record<string, string> = { 'index.js': 'export const approved = true;' }) {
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
import {digest,preparedAssets,runtimeLibc} from './local-package.mjs';
const out=process.argv[process.argv.indexOf('--out')+1], source=resolve(dirname(fileURLToPath(import.meta.url)),'..');
await writeFile(process.env.CLOUD_DIAGRAM_TEST_COUNT,String(Number(await readFile(process.env.CLOUD_DIAGRAM_TEST_COUNT,'utf8'))+1));
if(process.env.CLOUD_DIAGRAM_TEST_FAIL==='1') {console.error('Controlled preparation failure');process.exit(3);}
const manifest=JSON.parse(await readFile(join(source,'local-bundle.json'),'utf8'));
await mkdir(out,{mode:0o700});
for(const file of manifest.files) {await mkdir(dirname(join(out,file.path)),{recursive:true});await copyFile(join(source,file.path),join(out,file.path));}
await mkdir(join(out,'node_modules','fixture'),{recursive:true});
await writeFile(join(out,'node_modules','fixture','package.json'),'{"type":"module","main":"index.js","version":"1.0.0"}');
for(const [path,content] of Object.entries(${JSON.stringify(dependencyFiles)}))
await writeFile(join(out,'node_modules','fixture',path),content);
await mkdir(join(out,'.cache','icons'),{recursive:true});
await writeFile(join(out,'.cache','icons','fixture.svg'),'<svg/>');
await writeFile(join(out,'client-runtime.json'),JSON.stringify({kind:'cloud-diagram-runtime',ready:true,version:'1.0.0',platform:process.platform,arch:process.arch,libc:runtimeLibc(),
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

test('simulated Linux libc reports partition standalone cache plans without setup writes', async () => {
  const f = await fixture();
  try {
    const roots: string[] = [];
    for (const libc of ['glibc', 'musl']) {
      const preload = join(f.directory, `${libc}-report.cjs`);
      await writeFile(preload, `
Object.defineProperty(process,'platform',{value:'linux'});
process.report.getReport=()=>({header:${JSON.stringify(libc === 'glibc' ? { glibcVersionRuntime: '2.36' } : {})}});
`);
      const result = f.run(['setup', '--plan'], { execArgv: ['--require', preload] });
      assert.equal(result.status, 0, result.stderr);
      const planned = JSON.parse(result.stdout) as { ready: boolean; plan: { runtime: string } };
      assert.equal(planned.ready, false);
      assert.ok(planned.plan.runtime.includes(`-linux-${process.arch}-${libc}-`), planned.plan.runtime);
      roots.push(planned.plan.runtime);
    }
    assert.notEqual(roots[0], roots[1]);
    assert.equal(await readFile(f.counter, 'utf8'), '0');
    await assert.rejects(stat(f.cache), { code: 'ENOENT' });
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('Linux legacy runtimes reject missing or incompatible libc before engine execution', { skip: process.platform !== 'linux' }, async () => {
  const f = await fixture();
  try {
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const root = JSON.parse(prepared.stdout).root as string, path = join(root, 'client-runtime.json');
    const original = JSON.parse(await readFile(path, 'utf8')) as { libc?: string };
    assert.ok(original.libc === 'glibc' || original.libc === 'musl');
    for (const libc of [undefined, original.libc === 'glibc' ? 'musl' : 'glibc']) {
      await writeFile(path, json({ ...original, libc }));
      const before = await readFile(path);
      const explicit = f.run(['catalog', 'list'], { env: { CLOUD_DIAGRAM_HOME: root } });
      assert.notEqual(explicit.status, 0);
      assert.match(explicit.stderr, /RUNTIME_PLATFORM/);
      await writeFile(join(f.skill, 'scripts', 'runtime.json'), json({ root }));
      const installed = f.run(['catalog', 'list'], { env: { CLOUD_DIAGRAM_CACHE: undefined } });
      assert.notEqual(installed.status, 0);
      assert.match(installed.stderr, /RUNTIME_PLATFORM/);
      assert.deepEqual(await readFile(path), before);
    }
    assert.equal(await readFile(f.counter, 'utf8'), '1');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('setup requests owner-only cache, lock and staging directories without assuming Windows ACL isolation', async () => {
  const f = await fixture();
  try {
    const calls = join(f.directory, 'directory-requests.jsonl'), preload = join(f.directory, 'record-directories.cjs');
    await writeFile(preload, `
const fs=require('node:fs/promises'),{syncBuiltinESMExports}=require('node:module'),mkdir=fs.mkdir;
process.umask(0o002);
fs.mkdir=async(path,options)=>{const result=await mkdir(path,options);
if(String(path).startsWith(${JSON.stringify(f.cache)}))
await fs.appendFile(${JSON.stringify(calls)},JSON.stringify({path,mode:options?.mode})+'\\n');
return result;};
syncBuiltinESMExports();
`);
    const prepared = f.run(f.approved, { execArgv: ['--require', preload] });
    assert.equal(prepared.status, 0, prepared.stderr);
    const root = JSON.parse(prepared.stdout).root as string;
    const requests = (await readFile(calls, 'utf8')).trim().split('\n').map(line => JSON.parse(line) as { path: string; mode?: number });
    const preparation = join(f.cache, 'preparation'), stage = requests.find(request => dirname(request.path) === preparation)?.path;
    assert.ok(stage, 'A separate exclusive staging root must be created.');
    for (const path of [f.cache, join(f.cache, 'locks'), join(f.cache, 'locks', root.split(/[\\/]/).at(-1)!),
      preparation, stage, join(stage, 'source'), join(f.cache, 'runtimes'), join(f.cache, 'recovered-locks')]) {
      assert.equal(requests.find(request => request.path === path)?.mode, 0o700, `Owner-only creation was not requested for ${path}`);
    }
    assert.equal(await readFile(f.counter, 'utf8'), '1');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

for (const parent of ['cache', 'publication', 'preparation']) {
  test(`setup refuses a linked ${parent} parent before executing the preparer`, async () => {
    const f = await fixture();
    try {
      const target = join(f.directory, 'linked target');
      await mkdir(target, { mode: 0o700 });
      if (parent !== 'cache') await mkdir(f.cache, { mode: 0o700 });
      const path = parent === 'cache' ? f.cache : join(f.cache, parent === 'publication' ? 'runtimes' : 'preparation');
      await symlink(target, path, process.platform === 'win32' ? 'junction' : 'dir');
      const blocked = f.run(f.approved);
      assert.notEqual(blocked.status, 0, blocked.stdout);
      assert.match(blocked.stderr, /RUNTIME_CACHE_UNSAFE/);
      assert.equal(await readFile(f.counter, 'utf8'), '0');
      assert.ok((await lstat(path)).isSymbolicLink());
      assert.deepEqual(await readdir(target), []);
    } finally { await rm(f.directory, { recursive: true, force: true }); }
  });
}

test('POSIX setup creates private roots under umask 0002 and retains private failure evidence', { skip: process.platform === 'win32' }, async () => {
  const f = await fixture();
  try {
    const preload = join(f.directory, 'group-umask.cjs');
    await writeFile(preload, 'process.umask(0o002);\n');
    const failed = f.run(f.approved, { execArgv: ['--require', preload], env: { CLOUD_DIAGRAM_TEST_FAIL: '1' } });
    assert.notEqual(failed.status, 0);
    assert.match(failed.stderr, /Controlled preparation failure/);
    const preparation = join(f.cache, 'preparation'), [stage] = await readdir(preparation);
    assert.ok(stage);
    for (const path of [f.cache, join(f.cache, 'locks'), join(f.cache, 'runtimes'), join(f.cache, 'recovered-locks'),
      preparation, join(preparation, stage), join(preparation, stage, 'source')]) {
      assert.equal((await stat(path)).mode & 0o777, 0o700, path);
    }
    const corrected = f.run(f.approved, { execArgv: ['--require', preload] });
    assert.equal(corrected.status, 0, corrected.stderr);
    assert.equal((await stat(JSON.parse(corrected.stdout).root as string)).mode & 0o777, 0o700);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

for (const parent of ['cache ancestor', 'cache', 'publication', 'preparation']) {
  test(`POSIX setup preserves and rejects a group-writable ${parent} parent`, { skip: process.platform === 'win32' }, async () => {
    const f = await fixture();
    try {
      await mkdir(f.cache, { mode: 0o700 });
      const path = parent === 'cache ancestor' ? f.directory : parent === 'cache' ? f.cache :
        join(f.cache, parent === 'publication' ? 'runtimes' : 'preparation');
      if (parent === 'publication' || parent === 'preparation') await mkdir(path, { mode: 0o700 });
      await chmod(path, 0o775);
      const blocked = f.run(f.approved);
      assert.notEqual(blocked.status, 0, blocked.stdout);
      assert.match(blocked.stderr, /RUNTIME_CACHE_UNSAFE/);
      assert.equal(await readFile(f.counter, 'utf8'), '0');
      assert.equal((await stat(path)).mode & 0o777, 0o775, 'Existing directory permissions must not be repaired in place.');
    } finally { await rm(f.directory, { recursive: true, force: true }); }
  });
}

test('POSIX readiness refuses a nonprivate runtime without repairing or executing it', { skip: process.platform === 'win32' }, async () => {
  const f = await fixture();
  try {
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const root = JSON.parse(prepared.stdout).root as string;
    await chmod(root, 0o775);
    for (const args of [['status'], ['setup'], ['catalog', 'list']]) {
      const blocked = f.run(args);
      assert.notEqual(blocked.status, 0, blocked.stdout);
      assert.match(blocked.stderr, /RUNTIME_CACHE_UNSAFE/);
    }
    assert.equal((await stat(root)).mode & 0o777, 0o775);
    assert.equal(await readFile(f.counter, 'utf8'), '1');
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

for (const state of ['deleted', 'damaged']) {
  test(`an approved alternate cache bypasses a ${state} installed locator without modifying legacy files`, async () => {
    const f = await fixture();
    try {
      const prepared = f.run(f.approved);
      assert.equal(prepared.status, 0, prepared.stderr);
      const root = JSON.parse(prepared.stdout).root as string;
      const retained = state === 'deleted' ? join(f.directory, 'retained legacy runtime') : root;
      if (state === 'deleted') await rename(root, retained);
      else await writeFile(join(root, 'dist', 'cli.js'), 'retained damaged legacy bytes');
      await writeFile(join(f.skill, 'scripts', 'runtime.json'), json({ root }));
      const before = await Promise.all(['client-runtime.json', join('dist', 'cli.js')].map(path => readFile(join(retained, path))));
      const located = f.run(['setup', '--plan'], { env: { CLOUD_DIAGRAM_CACHE: undefined } });
      assert.notEqual(located.status, 0);
      const alternate = join(f.directory, 'approved alternate cache'), env = { CLOUD_DIAGRAM_CACHE: alternate };
      const planned = f.run(['setup', '--plan'], { env });
      assert.equal(planned.status, 0, planned.stderr);
      assert.equal(JSON.parse(planned.stdout).ready, false);
      await assert.rejects(stat(alternate), { code: 'ENOENT' });
      const corrected = f.run(f.approved, { env });
      assert.equal(corrected.status, 0, corrected.stderr);
      assert.equal(await readFile(f.counter, 'utf8'), '2');
      assert.equal(JSON.parse(f.run(['status'], { env }).stdout).ready, true);
      assert.notEqual(f.run(['status'], { env: { ...env, CLOUD_DIAGRAM_HOME: root } }).status, 0,
        'An independently selected explicit HOME must retain its priority.');
      assert.deepEqual(await Promise.all(['client-runtime.json', join('dist', 'cli.js')].map(path => readFile(join(retained, path)))), before);
      assert.deepEqual(JSON.parse(await readFile(join(f.skill, 'scripts', 'runtime.json'), 'utf8')), { root });
    } finally { await rm(f.directory, { recursive: true, force: true }); }
  });
}

test('simulated POSIX system-ancestor metadata permits only protected root-owned aliases during readiness', async () => {
  const f = await fixture();
  try {
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const root = JSON.parse(prepared.stdout).root as string;
    const target = join(f.directory, 'system target'), alias = join(f.directory, 'system home');
    await mkdir(target);
    await symlink(target, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const retained = join(target, 'runtime');
    await rename(root, retained);
    const receipt = JSON.parse(await readFile(join(retained, 'client-runtime.json'), 'utf8'));
    await writeFile(join(retained, 'client-runtime.json'), json({ ...receipt, platform: 'linux', libc: 'glibc' }));
    for (const state of ['user-link', 'writable-target', 'protected-system']) {
      const preload = join(f.directory, `${state}.cjs`);
      await writeFile(preload, `
const fs=require('node:fs/promises'),{syncBuiltinESMExports}=require('node:module');
Object.defineProperty(process,'platform',{value:'linux'});process.geteuid=()=>1000;
process.report.getReport=()=>({header:{glibcVersionRuntime:'2.36'}});
for(const name of ['lstat','stat']) {
  const original=fs[name];
  fs[name]=async(path,...args)=>{
    const entry=await original(path,...args);entry.uid=1000;
    if(entry.isDirectory()) entry.mode=(entry.mode&~0o777)|0o700;
    if(path===${JSON.stringify(f.directory)}||path===${JSON.stringify(target)}) entry.uid=0;
    if(path===${JSON.stringify(alias)}&&entry.isSymbolicLink()) entry.uid=${JSON.stringify(state)}==='user-link'?1000:0;
    if(path===${JSON.stringify(target)}&&${JSON.stringify(state)}==='writable-target') entry.mode|=0o020;
    return entry;
  };
}
syncBuiltinESMExports();
`);
      const result = f.run(['status'], {
        execArgv: ['--require', preload],
        env: { CLOUD_DIAGRAM_HOME: join(alias, 'runtime'), CLOUD_DIAGRAM_CACHE: undefined }
      });
      if (state === 'protected-system') {
        assert.equal(result.status, 0, result.stderr);
        assert.equal(JSON.parse(result.stdout).ready, true);
      } else {
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /RUNTIME_CACHE_UNSAFE/);
      }
    }
    assert.equal(await readFile(f.counter, 'utf8'), '1');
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
    await mkdir(join(forged, 'dist'), { recursive: true, mode: 0o700 });
    await writeFile(join(forged, 'client-runtime.json'), json({
      kind: 'cloud-diagram-runtime', ready: true, version: '1.0.0', platform: process.platform, arch: process.arch, libc: runtimeLibc()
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

test('readiness rejects byte-identical dependency links before unlisted relative imports execute', async t => {
  const f = await fixture({ 'index.js': "import './sibling.js'; export const approved = true;", 'sibling.js': 'export {};' });
  try {
    await f.setCli("import 'fixture'; console.log('{}');");
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    assert.equal(f.run(['catalog', 'list']).status, 0);
    const root = JSON.parse(prepared.stdout).root as string;
    const module = join(root, 'node_modules', 'fixture', 'index.js'), receipt = join(root, 'client-runtime.json');
    const approvedModule = await readFile(module), approvedReceipt = await readFile(receipt);
    const unexpected = join(root, 'unlisted'), marker = join(f.directory, 'unlisted-sibling-executed.txt');
    await mkdir(unexpected);
    const target = join(unexpected, 'index.js'), link = join(unexpected, 'module-link.js');
    await writeFile(target, approvedModule);
    await writeFile(join(unexpected, 'sibling.js'),
      `import {writeFileSync} from 'node:fs'; writeFileSync(${JSON.stringify(marker)},'executed'); console.log('UNLISTED_SIBLING_EXECUTED');`);
    if (!(await fileSymlink(target, link, t))) return;
    await rm(module);
    await rename(link, module);
    assert.ok((await readFile(module)).equals(approvedModule), 'The dependency bytes must remain identical.');
    const status = f.run(['status']), blocked = f.run(['catalog', 'list']), setup = f.run(f.approved);
    assert.ok((await readFile(receipt)).equals(approvedReceipt), 'No receipt bytes were changed.');
    assert.notEqual(blocked.status, 0, blocked.stderr || blocked.stdout);
    for (const result of [status, blocked, setup]) {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /RUNTIME_CACHE_CHANGED.*PACKAGE_SYMLINK/);
    }
    await assert.rejects(stat(marker), { code: 'ENOENT' });
    assert.ok((await lstat(module)).isSymbolicLink(), 'Rejected caches must not be repaired in place.');
    assert.equal(await readFile(f.counter, 'utf8'), '1');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('prepared assets preserve npm bin shims and confined links but detect byte-identical retargeting', async t => {
  const f = await fixture();
  try {
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const root = JSON.parse(prepared.stdout).root as string;
    const { preparedAssets, verifyPreparedAssets } = await import(pathToFileURL(join(ROOT, 'scripts', 'local-package.mjs')).href);
    const receipt = JSON.parse(await readFile(join(root, 'client-runtime.json'), 'utf8'));
    const bin = join(root, 'node_modules', '.bin'), dependency = join(root, 'node_modules', 'fixture');
    const nested = join(dependency, 'node_modules'), nestedBin = join(nested, '.bin');
    await mkdir(bin);
    await mkdir(nestedBin, { recursive: true });
    await mkdir(join(nested, 'nested'));
    const bytes = await readFile(join(dependency, 'index.js'));
    await writeFile(join(dependency, 'alternate.js'), bytes);
    await writeFile(join(nested, 'nested', 'index.js'), bytes);
    for (const [name, content] of [
      ['fixture-shim', '#!/bin/sh\nexec node "$basedir/../fixture/index.js" "$@"\n'],
      ['fixture-shim.cmd', '@echo off\r\nnode "%~dp0\\..\\fixture\\index.js" %*\r\n'],
      ['fixture-shim.ps1', '& node "$PSScriptRoot/../fixture/index.js" $args\n']
    ]) await writeFile(join(bin, name!), content!);
    await verifyPreparedAssets(root, { ...receipt, assets: await preparedAssets(root) });
    const link = join(bin, 'fixture');
    if (!(await fileSymlink(join('..', 'fixture', 'index.js'), link, t))) return;
    if (!(await fileSymlink(join('..', 'nested', 'index.js'), join(nestedBin, 'nested'), t))) return;
    const approved = { ...receipt, assets: await preparedAssets(root) };
    await verifyPreparedAssets(root, approved);
    await rm(link);
    await symlink(join('..', 'fixture', 'alternate.js'), link, 'file');
    assert.ok((await readFile(link)).equals(bytes));
    await assert.rejects(verifyPreparedAssets(root, approved), /RUNTIME_ASSETS_CHANGED/);
    const unexpected = join(root, 'unlisted');
    await mkdir(unexpected);
    await writeFile(join(unexpected, 'index.js'), bytes);
    await rm(link);
    await symlink(join(unexpected, 'index.js'), link, 'file');
    await assert.rejects(preparedAssets(root), /PACKAGE_SYMLINK/);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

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

test('explicit caches survive generation and validation defaults while explicit icons take precedence', async () => {
  const f = await fixture();
  try {
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const custom = join(f.directory, 'custom icons'), override = join(f.directory, 'override icons');
    for (const command of ['generate', 'validate']) {
      const base = [command, 'source.json', ...(command === 'generate' ? ['--out', 'new-output'] : [])];
      const cases = [
        { args: [...base, '--cache', custom], expected: [...base, '--cache', custom, '--icons', custom] },
        { args: [...base, '--cache', override, `--cache=${custom}`],
          expected: [...base, '--cache', override, `--cache=${custom}`, '--icons', custom] },
        { args: [`--cache=${custom}`, '--json', ...base],
          expected: [`--cache=${custom}`, '--json', ...base, '--icons', custom] },
        { args: [...base, '--cache', custom, '--', '--cache', override],
          expected: [...base, '--cache', custom, '--icons', custom, '--', '--cache', override] },
        { args: [...base, '--icons', override, '--cache', custom],
          expected: [...base, '--icons', override, '--cache', custom] }
      ];
      for (const { args, expected } of cases) {
        const result = f.run(args);
        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(JSON.parse(result.stdout).args, expected);
      }
    }
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('selected caches receive actual engine icon verification, including validation', async () => {
  const f = await fixture();
  try {
    await f.setCli(`await import(${JSON.stringify(pathToFileURL(join(ROOT, 'dist', 'cli.js')).href)});`);
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const model = join(ROOT, 'examples', 'private-web-pilot', 'architecture.json');
    const custom = join(f.directory, 'custom icons'), override = join(f.directory, 'override icons');
    await mkdir(custom);
    await mkdir(override);
    for (const command of ['generate', 'validate']) {
      const base = [command, model, ...(command === 'generate' ? ['--out', 'new-output'] : [])];
      for (const { options, selected } of [
        { options: ['--cache', custom], selected: custom },
        { options: ['--icons', override, '--cache', custom], selected: override }
      ]) {
        const result = f.run([...base, ...options]);
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /ICON_MISSING/);
        assert.ok(result.stderr.includes(selected), result.stderr);
      }
    }
    const architecture = JSON.parse(await readFile(model, 'utf8')) as { components: { service?: string }[] };
    const [service] = architecture.components.flatMap(node => node.service ? [node.service] : []).sort();
    const lock = JSON.parse(await readFile(join(ROOT, 'catalog', 'icons.lock.json'), 'utf8')) as {
      assets: Record<string, { sha256: string }>;
    };
    await writeFile(join(custom, `${lock.assets[service!]!.sha256}.svg`), 'retouched icon');
    const changed = f.run(['validate', model, '--cache', custom]);
    assert.notEqual(changed.status, 0);
    assert.match(changed.stderr, /ICON_HASH/);
    await assert.rejects(stat(join(f.project, 'new-output')), { code: 'ENOENT' });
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

test('generation guards final parsed destinations and directory links without blocking outside output', async () => {
  const f = await fixture();
  try {
    await f.setCli(`
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
const args=process.argv.slice(2),{positionals,values}=parseArgs({args,allowPositionals:true,options:{
out:{type:'string'},icons:{type:'string'},cache:{type:'string'},json:{type:'boolean'},help:{type:'boolean'}}});
if(positionals[0]==='generate'&&!values.help){
if(!values.out) throw new Error('ARGUMENT_REQUIRED --out');
const out=resolve(values.out);await mkdir(dirname(out),{recursive:true});await mkdir(out);
await writeFile(join(out,'delivery.json'),'generated',{flag:'wx'});
}
console.log(JSON.stringify({args}));
`);
    const prepared = f.run(f.approved);
    assert.equal(prepared.status, 0, prepared.stderr);
    const root = JSON.parse(prepared.stdout).root as string, alias = join(f.directory, 'runtime alias');
    await symlink(root, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const inside = join(root, '.cache', 'icons', 'delivery'), outside = join(f.directory, 'delivery');
    for (const args of [
      ['generate', 'source.json', '--out', inside],
      ['generate', 'source.json', '--out', root],
      ['--out', inside, '--json', 'generate', 'source.json'],
      ['generate', 'source.json', `--out=${inside}`],
      ['generate', 'source.json', '--out', outside, '--out', inside],
      ['generate', 'source.json', `--out=${outside}`, `--out=${inside}`],
      ['generate', 'source.json', '--out', relative(f.project, inside)],
      ['generate', 'source.json', '--out', join(alias, 'new parent', 'delivery')],
      ['generate', 'source.json', '--out', inside, '--', '--out', outside]
    ]) {
      const blocked = f.run(args);
      assert.notEqual(blocked.status, 0, JSON.stringify(args));
      assert.match(blocked.stderr, /RUNTIME_CACHE_IMMUTABLE/);
    }
    await assert.rejects(stat(inside), { code: 'ENOENT' });
    await assert.rejects(stat(join(root, 'new parent')), { code: 'ENOENT' });
    const equals = join(f.directory, 'equals output'), terminated = join(f.directory, 'terminated output');
    for (const args of [
      ['generate', 'source.json', '--out', inside, '--out', outside],
      ['generate', 'source.json', `--out=${inside}`, `--out=${equals}`],
      ['generate', 'source.json', '--out', terminated, '--', '--out', inside],
      ['generate', 'source.json', '--out', inside, '--help']
    ]) {
      const allowed = f.run(args);
      assert.equal(allowed.status, 0, allowed.stderr);
    }
    for (const directory of [outside, equals, terminated]) {
      assert.equal(await readFile(join(directory, 'delivery.json'), 'utf8'), 'generated');
    }
    const missing = f.run(['generate', 'source.json', '--', '--out', inside]);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /ARGUMENT_REQUIRED/);
    const overwrite = f.run(['generate', 'source.json', '--out', outside]);
    assert.notEqual(overwrite.status, 0);
    assert.match(overwrite.stderr, /EEXIST/);
    assert.equal(await readFile(join(outside, 'delivery.json'), 'utf8'), 'generated');
    assert.equal(JSON.parse(f.run(['status']).stdout).ready, true);
    assert.equal(await readFile(f.counter, 'utf8'), '1');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('setup preserves unknown and live locks, recovering only a proven-dead local owner', async () => {
  const f = await fixture();
  try {
    const key = basename(JSON.parse(f.run(['status']).stdout).root as string), directory = join(f.cache, 'locks', key);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    assert.match(f.run(f.approved).stderr, /SETUP_IN_PROGRESS/);
    let scope: { bootId: string; pidNamespace: string } | undefined;
    if (process.platform === 'linux') {
      try {
        const bootId = (await readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
        const namespace = await stat('/proc/self/ns/pid', { bigint: true });
        scope = { bootId, pidNamespace: `${namespace.dev}:${namespace.ino}` };
      } catch (error) {
        if (!['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
      }
    }
    const owner = { pid: process.pid, host: hostname(), token: randomUUID(), ...(scope ? { scope } : {}) };
    const path = join(directory, 'owner.json');
    await writeFile(path, json(owner));
    assert.match(f.run(f.approved).stderr, /SETUP_IN_PROGRESS/);
    assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), owner);
    assert.equal(await readFile(f.counter, 'utf8'), '0');
    const exited = spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' });
    assert.equal(exited.status, 0, exited.stderr);
    owner.pid = Number(exited.stdout.trim());
    await writeFile(path, json(owner));
    const recovered = f.run(f.approved);
    if (!scope) {
      assert.notEqual(recovered.status, 0);
      assert.match(recovered.stderr, /SETUP_IN_PROGRESS/);
      assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), owner);
      assert.equal(await readFile(f.counter, 'utf8'), '0');
      return;
    }
    assert.equal(recovered.status, 0, recovered.stderr);
    assert.deepEqual(JSON.parse(await readFile(join(f.cache, 'recovered-locks', `${key}-${owner.token}`, 'owner.json'), 'utf8')), owner);
    assert.deepEqual(await readdir(join(f.cache, 'locks')), []);
    assert.equal(await readFile(f.counter, 'utf8'), '1');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('simulated process scopes preserve foreign or unknown locks before probing PIDs', async () => {
  const scope = { bootId: '01234567-89ab-4cde-8f01-23456789abcd', pidNamespace: '4:1234' };
  for (const state of ['foreign-namespace', 'foreign-boot', 'foreign-host', 'missing-owner-scope', 'unavailable-current-scope', 'matching-scope']) {
    const f = await fixture();
    try {
      const preload = join(f.directory, 'process-scope.cjs'), probed = join(f.directory, 'pid-probed');
      const exited = spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' });
      assert.equal(exited.status, 0, exited.stderr);
      const owner = {
        pid: state === 'matching-scope' ? Number(exited.stdout.trim()) : process.pid,
        host: state === 'foreign-host' ? 'another-host' : hostname(), token: randomUUID(),
        scope: state === 'missing-owner-scope' ? undefined : {
          ...scope, ...(state === 'foreign-namespace' ? { pidNamespace: '4:5678' } : {}),
          ...(state === 'foreign-boot' ? { bootId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' } : {})
        }
      };
      await writeFile(preload, `
const fs=require('node:fs/promises'),sync=require('node:fs'),{syncBuiltinESMExports}=require('node:module');
Object.defineProperty(process,'platform',{value:'linux'});process.geteuid=()=>0;
process.report.getReport=()=>({header:{glibcVersionRuntime:'2.36'}});
const read=fs.readFile,stat=fs.stat,lstat=fs.lstat,kill=process.kill;
fs.readFile=async(path,...args)=>path==='/proc/sys/kernel/random/boot_id'?${JSON.stringify(scope.bootId + '\n')}:read(path,...args);
fs.stat=async(path,...args)=>{
  if(path==='/proc/self/ns/pid') {
    if(${JSON.stringify(state)}==='unavailable-current-scope') throw Object.assign(new Error('Controlled unavailable namespace'),{code:'EACCES'});
    return {dev:4n,ino:1234n};
  }
  return stat(path,...args);
};
fs.lstat=async(...args)=>{const entry=await lstat(...args);entry.uid=0;if(entry.isDirectory())entry.mode&=~0o077;return entry;};
process.kill=(pid,signal)=>{
  if(pid===${owner.pid}&&signal===0) {
    sync.writeFileSync(${JSON.stringify(probed)},'probed');
    if(${JSON.stringify(state)}!=='matching-scope') throw Object.assign(new Error('Owner invisible across namespace'),{code:'ESRCH'});
  }
  return kill(pid,signal);
};
syncBuiltinESMExports();
`);
      const env = { NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --require ${JSON.stringify(preload)}` };
      const status = f.run(['status'], { env });
      assert.equal(status.status, 0, status.stderr);
      const key = basename(JSON.parse(status.stdout).root as string), lock = join(f.cache, 'locks', key);
      await mkdir(lock, { recursive: true, mode: 0o700 });
      const path = join(lock, 'owner.json'), bytes = json(owner);
      await writeFile(path, bytes);
      const result = f.run(f.approved, { env });
      if (state === 'matching-scope') {
        assert.equal(result.status, 0, result.stderr);
        assert.equal(await readFile(probed, 'utf8'), 'probed');
        assert.equal(await readFile(join(f.cache, 'recovered-locks', `${key}-${owner.token}`, 'owner.json'), 'utf8'), bytes);
        assert.equal(await readFile(f.counter, 'utf8'), '1');
      } else {
        assert.notEqual(result.status, 0, state);
        assert.match(result.stderr, /SETUP_IN_PROGRESS/, state);
        assert.equal(await readFile(path, 'utf8'), bytes);
        await assert.rejects(stat(probed), { code: 'ENOENT' });
        assert.equal(await readFile(f.counter, 'utf8'), '0');
      }
    } finally { await rm(f.directory, { recursive: true, force: true }); }
  }
});

test('normal release prevents a stale receipt observer from reclaiming a live retry lock', { timeout: 90_000 }, async () => {
  const f = await fixture(), children: ReturnType<typeof spawn>[] = [], exits: Promise<unknown>[] = [];
  try {
    const key = basename(JSON.parse(f.run(['status']).stdout).root as string);
    const directory = join(f.cache, 'locks', key), ownerPath = join(directory, 'owner.json');
    const preload = join(f.directory, 'lock-barrier.cjs');
    await writeFile(preload, `
const fs=require('node:fs/promises'),{syncBuiltinESMExports}=require('node:module');
const read=fs.readFile,write=fs.writeFile,rename=fs.rename,mode=process.env.CLOUD_DIAGRAM_TEST_LOCK_BARRIER;
const owner=${JSON.stringify(ownerPath)},lock=${JSON.stringify(directory)};
let paused=false;
async function pause(bytes){
paused=true;const resumed=new Promise(resolve=>process.once('message',resolve));
process.send(JSON.parse(String(bytes)));await resumed;process.disconnect();
}
fs.readFile=async(path,...args)=>{const bytes=await read(path,...args);
if(mode==='observe'&&!paused&&path===owner) await pause(bytes);return bytes;};
fs.writeFile=async(path,bytes,...args)=>{const result=await write(path,bytes,...args);
if(mode==='own'&&!paused&&path===owner) await pause(bytes);return result;};
fs.rename=async(path,...args)=>{if(mode==='observe'&&path===lock) process.stderr.write('STALE_RECLAIM_ATTEMPT\\n');return rename(path,...args);};
syncBuiltinESMExports();
`);
    type Owner = { pid: number; host: string; token: string; scope?: { bootId: string; pidNamespace: string } };
    function launch(mode: string, fail = false) {
      const child = spawn(process.execPath, ['--require', preload, join(f.skill, 'scripts', 'cloud-diagram.mjs'), ...f.approved], {
        cwd: f.project, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], timeout: 60_000,
        env: {
          ...process.env, CLOUD_DIAGRAM_HOME: undefined, CLOUD_DIAGRAM_CACHE: f.cache, CLOUD_DIAGRAM_TEST_COUNT: f.counter,
          CLOUD_DIAGRAM_TEST_LOCK_BARRIER: mode, CLOUD_DIAGRAM_TEST_FAIL: fail ? '1' : '0'
        }
      });
      children.push(child);
      let stdout = '', stderr = '', received = false;
      child.stdout!.on('data', bytes => { stdout += bytes; });
      child.stderr!.on('data', bytes => { stderr += bytes; });
      child.on('error', error => { stderr += error.message; });
      const done = new Promise<{ status: number | null; stdout: string; stderr: string }>(resolve => {
        child.once('close', status => { resolve({ status, stdout, stderr }); });
      });
      exits.push(done);
      const paused = new Promise<Owner>((resolve, reject) => {
        child.once('message', value => { received = true; resolve(value as Owner); });
        child.once('close', () => { if (!received) reject(new Error(`Lock barrier was not reached: ${stderr}`)); });
      });
      return { child, paused, done };
    }
    const first = launch('own', true), original = await first.paused;
    const observer = launch('observe');
    assert.deepEqual(await observer.paused, original);
    first.child.send('continue');
    const released = await first.done;
    assert.notEqual(released.status, 0);
    assert.match(released.stderr, /Controlled preparation failure/);
    const retry = launch('own'), current = await retry.paused;
    assert.notEqual(current.token, original.token);
    observer.child.send('continue');
    const blocked = await observer.done;
    if (original.scope) assert.match(blocked.stderr, /STALE_RECLAIM_ATTEMPT/);
    else assert.doesNotMatch(blocked.stderr, /STALE_RECLAIM_ATTEMPT/);
    assert.notEqual(blocked.status, 0, blocked.stderr);
    assert.match(blocked.stderr, /SETUP_IN_PROGRESS/);
    assert.deepEqual(JSON.parse(await readFile(ownerPath, 'utf8')), current);
    assert.deepEqual(JSON.parse(await readFile(join(f.cache, 'recovered-locks', `${key}-${original.token}`, 'owner.json'), 'utf8')), original);
    assert.equal(await readFile(f.counter, 'utf8'), '1');
    retry.child.send('continue');
    const completed = await retry.done;
    assert.equal(completed.status, 0, completed.stderr);
    assert.equal(await readFile(f.counter, 'utf8'), '2');
    assert.equal(JSON.parse(f.run(['status']).stdout).ready, true);
  } finally {
    for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill();
    await Promise.all(exits);
    await rm(f.directory, { recursive: true, force: true });
  }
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

test('setup retries when the owner releases between EEXIST and lock inspection', async () => {
  const f = await fixture();
  try {
    const first = f.run(f.approved);
    assert.equal(first.status, 0, first.stderr);
    const root = JSON.parse(first.stdout).root as string, held = join(f.directory, 'completed runtime');
    await rename(root, held);
    const key = basename(root), lock = join(f.cache, 'locks', key), retained = join(f.directory, 'released owner');
    await mkdir(lock);
    const bytes = json({ pid: process.pid, host: hostname(), token: randomUUID() });
    await writeFile(join(lock, 'owner.json'), bytes);
    const preload = join(f.directory, 'release-after-eexist.cjs');
    await writeFile(preload, `
const fs=require('node:fs/promises'),{syncBuiltinESMExports}=require('node:module'),mkdir=fs.mkdir;
let released=false;
fs.mkdir=async(path,...args)=>{
  try{return await mkdir(path,...args);}
  catch(error){
    if(path===${JSON.stringify(lock)}&&error.code==='EEXIST'&&!released){
      released=true;
      await fs.rename(path,${JSON.stringify(retained)});
      await fs.rename(${JSON.stringify(held)},${JSON.stringify(root)});
    }
    throw error;
  }
};
syncBuiltinESMExports();
`);
    const result = f.run(f.approved, { execArgv: ['--require', preload] });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).reused, true);
    assert.equal(await readFile(f.counter, 'utf8'), '1');
    assert.equal(await readFile(join(retained, 'owner.json'), 'utf8'), bytes);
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

test('Copilot marketplace versions advertise the same release as the engine and HTTP skills', async () => {
  const [engine, plugin, marketplace, index] = await Promise.all([
    readJson<{ version: string }>(join(ROOT, 'package.json')),
    readJson<{ name: string; version: string }>(join(ROOT, 'plugin.json')),
    readJson<{ metadata: { version: string }; plugins: { name: string; version: string }[] }>(join(ROOT, '.github', 'plugin', 'marketplace.json')),
    readJson<{ skills: { name: string; version: string }[] }>(join(ROOT, 'skills', 'index.json'))
  ]);
  assert.equal(plugin.version, engine.version, 'plugin.json advertises a different engine release');
  assert.equal(marketplace.metadata.version, engine.version, 'Copilot marketplace metadata advertises a different release');
  assert.equal(marketplace.plugins.find(entry => entry.name === plugin.name)?.version, engine.version,
    'Copilot plugin listing advertises a different release');
  for (const skill of index.skills) assert.equal(skill.version, engine.version, `${skill.name} advertises a different release`);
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
