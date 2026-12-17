import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { chmod, copyFile, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { scenarios } from '../examples/scenarios.js';
import { ROOT, json } from '../src/paths.js';

async function preparerFixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'cloud-diagram-preparer-'));
  await mkdir(join(root, 'scripts'));
  await mkdir(join(root, 'catalog'));
  await copyFile(join(ROOT, 'scripts', 'fetch-assets.mjs'), join(root, 'scripts', 'fetch-assets.mjs'));
  const bytes = Buffer.from('Pinned archive fixture');
  await writeFile(join(root, 'archive.zip'), bytes);
  await writeFile(join(root, 'catalog', 'packs.json'), json([{
    id: 'fixture', archive: 'fixture.zip', url: 'https://invalid.example/archive.zip',
    source: 'https://invalid.example/terms', sha256: createHash('sha256').update(bytes).digest('hex')
  }]));
  await writeFile(join(root, 'preload.cjs'), String.raw`
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { syncBuiltinESMExports } = require('node:module');
const rename = fs.rename, writeFile = fs.writeFile;
globalThis.fetch = async () => {
  if (process.env.PREPARER_TEST_MODE === 'reject-download') throw new Error('UNEXPECTED_DOWNLOAD');
  return new Response(await fs.readFile(join(__dirname, 'archive.zip')));
};
if (process.env.PREPARER_TEST_MODE === 'hold-rename') {
  fs.rename = async (...args) => {
    process.send('staged');
    await new Promise(resolve => process.once('message', resolve));
    return rename(...args);
  };
}
if (process.env.PREPARER_TEST_MODE === 'create-collision') {
  fs.writeFile = async (path, ...args) => {
    if (String(path).endsWith('.download')) {
      await writeFile(path, 'owned by another preparer', { flag: 'wx' });
      throw Object.assign(new Error('Fixture exclusive-create collision'), { code: 'EEXIST' });
    }
    return writeFile(path, ...args);
  };
}
syncBuiltinESMExports();
`);
  return root;
}

function runPreparer(root: string, mode = '', args = ['--accept-terms']) {
  const child = fork(join(root, 'scripts', 'fetch-assets.mjs'), args, {
    cwd: root, execArgv: ['--require', join(root, 'preload.cjs')],
    env: { ...process.env, PREPARER_TEST_MODE: mode }, silent: true, timeout: 15_000
  });
  let stdout = '', stderr = '';
  child.stdout!.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
  child.stderr!.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
  const result = new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => resolve({ code, stdout, stderr }));
  });
  return { child, result };
}

test('asset preparation lists terms without network or writes until explicitly accepted', async () => {
  const root = await preparerFixture();
  try {
    for (const args of [[], ['--help']]) {
      const result = await runPreparer(root, 'reject-download', args).result;
      assert.equal(result.code, args.length ? 0 : 1, result.stderr);
      assert.match(result.stdout, /https:\/\/invalid\.example\/terms/);
      assert.match(result.stdout, /--accept-terms/);
      if (!args.length) assert.match(result.stderr, /TERMS_ACKNOWLEDGEMENT_REQUIRED/);
      await assert.rejects(readdir(join(root, '.cache')), { code: 'ENOENT' });
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('overlapping asset preparers keep independent temporary archives', async () => {
  const root = await preparerFixture(), first = runPreparer(root, 'hold-rename');
  let released = false;
  try {
    const [message] = await once(first.child, 'message', { signal: AbortSignal.timeout(10_000) });
    assert.equal(message, 'staged');
    const second = await runPreparer(root).result;
    first.child.send('release'); released = true;
    const owner = await first.result;
    assert.equal(owner.code, 0, JSON.stringify({ owner, second }));
    assert.equal(second.code, 0, JSON.stringify({ owner, second }));
    const downloads = join(root, '.cache', 'downloads');
    assert.ok((await readFile(join(downloads, 'fixture.zip'))).equals(await readFile(join(root, 'archive.zip'))));
    assert.deepEqual(await readdir(downloads), ['fixture.zip']);
  } finally {
    if (!released && first.child.connected) first.child.send('release');
    await first.result;
    await rm(root, { recursive: true, force: true });
  }
});

test('a failed exclusive temporary create never deletes another preparer archive', async () => {
  const root = await preparerFixture();
  try {
    const result = await runPreparer(root, 'create-collision').result;
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /EEXIST/);
    const downloads = join(root, '.cache', 'downloads'), files = await readdir(downloads);
    assert.equal(files.length, 1, 'The unowned temporary archive was deleted.');
    assert.equal(await readFile(join(downloads, files[0]), 'utf8'), 'owned by another preparer');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('direct preparation discovers and invokes an approved PATH npm wrapper when Node has no bundled npm', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-npm-wrapper-'));
  try {
    const bin = join(directory, 'approved path with spaces'), unavailable = join(directory, 'PATH entry is a file');
    await mkdir(bin);
    await writeFile(unavailable, 'not a directory');
    const wrapper = join(bin, process.platform === 'win32' ? 'npm.cmd' : 'npm');
    await writeFile(wrapper, process.platform === 'win32' ?
      '@echo off\r\necho approved-wrapper %*\r\n' : '#!/bin/sh\nprintf "approved-wrapper %s\\n" "$*"\n');
    await chmod(wrapper, 0o755);
    const args = ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--offline'];
    const options = {
      node: join(directory, 'separate node', process.platform === 'win32' ? 'node.exe' : 'node'),
      env: { PATH: `${unavailable}${delimiter}${bin}`, ComSpec: process.env.ComSpec, SystemRoot: process.env.SystemRoot }, platform: process.platform
    };
    const code = `import {npmCommand} from ${JSON.stringify(pathToFileURL(join(ROOT, 'scripts', 'prepare-client.mjs')).href)};
import {spawnSync} from 'node:child_process';
const command=await npmCommand(${JSON.stringify(args)},${JSON.stringify(options)});
const result=spawnSync(command.file,command.args,{encoding:'utf8',windowsVerbatimArguments:command.windowsVerbatimArguments});
if(result.error) throw result.error;
process.stdout.write(JSON.stringify({status:result.status,stdout:result.stdout,stderr:result.stderr}));`;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 15_000 });
    assert.equal(result.status, 0, result.stderr);
    const invoked = JSON.parse(result.stdout) as { status: number; stdout: string; stderr: string };
    assert.equal(invoked.status, 0, invoked.stderr);
    assert.equal(invoked.stdout.trim(), `approved-wrapper ${args.join(' ')}`);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('npm discovery ignores other package managers in npm_execpath before the approved PATH npm', async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'cloud-diagram-package-managers-')));
  try {
    const bin = join(directory, 'approved bin');
    await mkdir(bin);
    const wrapper = join(bin, process.platform === 'win32' ? 'npm.cmd' : 'npm');
    await writeFile(wrapper, 'approved npm candidate');
    await chmod(wrapper, 0o755);
    const { npmCommand } = await import(pathToFileURL(join(ROOT, 'scripts', 'prepare-client.mjs')).href);
    for (const name of ['pnpm.cjs', 'yarn.js', 'bun.exe']) {
      const other = join(directory, name);
      await writeFile(other, "throw new Error('Other package manager must not execute');");
      const command = await npmCommand(['ci', '--ignore-scripts'], {
        node: join(directory, 'separate node', process.platform === 'win32' ? 'node.exe' : 'node'),
        platform: process.platform,
        env: { npm_execpath: other, PATH: bin, ComSpec: process.env.ComSpec, SystemRoot: process.env.SystemRoot }
      });
      if (process.platform === 'win32') {
        assert.ok(command.args.some((arg: string) => arg.includes(wrapper)), JSON.stringify(command));
      } else assert.equal(command.file, wrapper);
      assert.ok(!JSON.stringify(command).includes(other));
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('npm discovery never executes consumer wrappers from relative PATH entries', async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'cloud-diagram-relative-npm-')));
  try {
    const project = join(directory, 'consumer'), bin = join(directory, 'approved bin');
    await mkdir(join(project, 'relative bin'), { recursive: true });
    await mkdir(bin);
    const name = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const wrapper = (label: string) => process.platform === 'win32' ?
      `@echo off\r\necho ${label}\r\n` : `#!/bin/sh\nprintf '${label}\\n'\n`;
    for (const [path, label] of [[join(bin, name), 'approved-npm'], [join(project, name), 'consumer-code'],
      [join(project, 'relative bin', name), 'consumer-code']]) {
      await writeFile(path, wrapper(label));
      await chmod(path, 0o755);
    }
    for (const entry of ['', '.', 'relative bin', '"."']) {
      const options = {
        node: join(directory, 'separate node', process.platform === 'win32' ? 'node.exe' : 'node'),
        platform: process.platform,
        env: { PATH: `${entry}${delimiter}${bin}`, ComSpec: process.env.ComSpec, SystemRoot: process.env.SystemRoot }
      };
      const code = `import assert from 'node:assert/strict';
import {npmCommand} from ${JSON.stringify(pathToFileURL(join(ROOT, 'scripts', 'prepare-client.mjs')).href)};
import {spawnSync} from 'node:child_process';
const options=${JSON.stringify(options)},command=await npmCommand(['ci'],options);
const child=spawnSync(command.file,command.args,{encoding:'utf8',windowsVerbatimArguments:command.windowsVerbatimArguments});
assert.equal(child.status,0,child.stderr);assert.equal(child.stdout.trim(),'approved-npm');
await assert.rejects(npmCommand(['ci'],{...options,env:{...options.env,PATH:${JSON.stringify(entry)}}}),/NPM_NOT_FOUND/);`;
      const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
        cwd: project, encoding: 'utf8', timeout: 15_000
      });
      assert.equal(result.status, 0, `${entry}: ${result.stderr}`);
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('npm discovery invokes a name-dispatching symlinked shim through its npm candidate', async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'cloud-diagram-npm-shim-')));
  try {
    const bin = join(directory, 'approved bin');
    await mkdir(bin);
    const suffix = process.platform === 'win32' ? '.cmd' : '';
    const target = join(directory, `name-dispatcher${suffix}`), wrapper = join(bin, `npm${suffix}`);
    await writeFile(target, process.platform === 'win32' ?
      '@echo off\r\nif /I not "%~n0"=="npm" exit /b 23\r\necho approved-name-shim %*\r\n' :
      '#!/bin/sh\n[ "${0##*/}" = npm ] || exit 23\nprintf "approved-name-shim %s\\n" "$*"\n');
    await chmod(target, 0o755);
    await symlink(target, wrapper, 'file');
    const invoke = (path: string) => process.platform === 'win32' ?
      spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${path}" ci"`], {
        encoding: 'utf8', windowsVerbatimArguments: true
      }) : spawnSync(path, ['ci'], { encoding: 'utf8' });
    assert.equal(invoke(wrapper).status, 0, 'The fixture npm link must be independently usable.');
    assert.equal(invoke(target).status, 23, 'The resolved target must distinguish its invocation name.');
    const { npmCommand } = await import(pathToFileURL(join(ROOT, 'scripts', 'prepare-client.mjs')).href);
    const command = await npmCommand(['ci'], {
      node: join(directory, 'separate node', process.platform === 'win32' ? 'node.exe' : 'node'),
      platform: process.platform,
      env: { PATH: bin, ComSpec: process.env.ComSpec, SystemRoot: process.env.SystemRoot }
    });
    const result = spawnSync(command.file, command.args, {
      encoding: 'utf8', windowsVerbatimArguments: command.windowsVerbatimArguments
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), 'approved-name-shim ci');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('npm discovery skips unavailable candidates at each inspection step but propagates unexpected failures', async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'cloud-diagram-npm-candidates-')));
  try {
    const bin = join(directory, 'approved bin'), unavailable = join(directory, 'unavailable', 'npm');
    await mkdir(bin);
    await mkdir(dirname(unavailable));
    await writeFile(unavailable, 'unavailable candidate');
    await writeFile(join(bin, 'npm'), '#!/bin/sh\nexit 0\n');
    await chmod(join(bin, 'npm'), 0o755);
    const options = {
      node: join(directory, 'separate node', 'node'),
      env: { npm_execpath: unavailable, PATH: bin }, platform: 'linux'
    };
    const code = `
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {npmCommand} from ${JSON.stringify(pathToFileURL(join(ROOT, 'scripts', 'prepare-client.mjs')).href)};
const unavailable=${JSON.stringify(unavailable)},options=${JSON.stringify(options)};
const expected=await fs.realpath(${JSON.stringify(join(bin, 'npm'))});
for(const operation of ['stat','realpath','access']) {
  const original=fs[operation];
  for(const code of ['ENOENT','ENOTDIR','EACCES','EPERM','EIO']) {
    fs[operation]=async(path,...args)=>{
      if(path===unavailable) throw Object.assign(new Error('Controlled candidate '+code),{code});
      return original(path,...args);
    };
    syncBuiltinESMExports();
    if(code==='EIO') await assert.rejects(npmCommand(['ci'],options),{code});
    else assert.deepEqual(await npmCommand(['ci'],options),{file:expected,args:['ci']});
  }
  fs[operation]=original;
  syncBuiltinESMExports();
}
console.log('12 availability fallbacks; 3 unexpected failures propagated');
`;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 15_000 });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /12 availability fallbacks; 3 unexpected failures propagated/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('successful child warnings remain diagnostic stderr, not part of status JSON', () => {
  const child = "process.stdout.write(JSON.stringify({services:[{ready:true}]}));process.stderr.write('controlled child warning\\n');";
  const code = `import {run} from ${JSON.stringify(pathToFileURL(join(ROOT, 'scripts', 'prepare-client.mjs')).href)};
const result=run(process.execPath,['-e',${JSON.stringify(child)}],process.cwd());
console.log(JSON.stringify({status:JSON.parse(result.stdout),stderr:result.stderr}));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 15_000 });
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout) as { status: { services: { ready: boolean }[] }; stderr: string };
  assert.deepEqual(output.status, { services: [{ ready: true }] });
  assert.equal(output.stderr, 'controlled child warning\n');
  assert.match(result.stderr, /controlled child warning/);
});

async function clientPreparerFixture(temporaryRoot = tmpdir()) {
  const directory = await realpath(await mkdtemp(join(temporaryRoot, 'cloud-diagram-private-preparer-'))), source = join(directory, 'source');
  for (const name of ['scripts', 'dist', 'schemas', 'catalog', 'assets']) {
    await mkdir(join(source, name), { recursive: true, mode: 0o700 });
  }
  for (const name of ['prepare-client.mjs', 'local-package.mjs']) {
    await copyFile(join(ROOT, 'scripts', name), join(source, 'scripts', name));
  }
  for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md', '.npmrc', 'dist/cli.js', 'scripts/fetch-assets.mjs']) {
    await writeFile(join(source, name), '');
  }
  await writeFile(join(source, 'package.json'), json({ type: 'module', version: '1.0.0', dependencies: {} }));
  await writeFile(join(source, 'package-lock.json'), json({ lockfileVersion: 3 }));
  await writeFile(join(source, 'catalog', 'packs.json'), json([]));
  const { collectFiles, digest } = await import(pathToFileURL(join(ROOT, 'scripts', 'local-package.mjs')).href);
  async function seal() {
    const files = await Promise.all((await collectFiles(source, 'cloud-diagram-runtime-bundle') as string[]).map(async path =>
      ({ path, sha256: digest(await readFile(join(source, path))) })));
    await writeFile(join(source, 'local-bundle.json'), json({ kind: 'cloud-diagram-runtime-bundle', files }));
  }
  await seal();
  const npm = join(directory, 'npm.cjs'), invoked = join(directory, 'npm-invoked.txt');
  await writeFile(npm, `require('node:fs').writeFileSync(${JSON.stringify(invoked)},'Fixture only: no dependencies installed.');process.exitCode=23;`);
  const output = join(directory, 'new runtime');
  const run = (options: { output?: string; execArgv?: string[] } = {}) => spawnSync(process.execPath, [
    ...(options.execArgv ?? []), join(source, 'scripts', 'prepare-client.mjs'),
    '--out', options.output ?? output, '--archives', directory, '--offline'
  ], {
    cwd: directory, encoding: 'utf8', env: { ...process.env, npm_execpath: npm }, timeout: 15_000
  });
  return { directory, source, output, npm, invoked, run, seal };
}

test('direct preparation matches marketplace bytes from CRLF sources without changing binary assets', async () => {
  const f = await clientPreparerFixture();
  try {
    await writeFile(join(f.source, 'dist', 'cli.js'), 'const label = `first\r\nsecond`;\r\nconsole.log(JSON.stringify({services:[]}));\r\n');
    await writeFile(join(f.source, '.npmrc'), 'ignore-scripts=true\r\n');
    const font = Buffer.from([0, 13, 10, 255]);
    await writeFile(join(f.source, 'assets', 'fixture.ttf'), font);
    await copyFile(join(ROOT, 'scripts', 'build-marketplace.mjs'), join(f.source, 'scripts', 'build-marketplace.mjs'));
    const references = join(f.source, 'skills', 'azure-diagram', 'references');
    await mkdir(references, { recursive: true });
    for (const name of ['installation.md', 'model-contract.md', 'source-reconciliation.md']) {
      await writeFile(join(references, name), 'fixture\n');
    }
    await copyFile(join(ROOT, 'scripts', 'skill-runtime.mjs'), join(f.source, 'scripts', 'skill-runtime.mjs'));
    await writeFile(join(f.source, 'package-lock.json'), json({ lockfileVersion: 3, packages: {} }));
    await f.seal();
    const built = spawnSync(process.execPath, [join(f.source, 'scripts', 'build-marketplace.mjs'), '--quiet'], {
      cwd: f.source, encoding: 'utf8', timeout: 15_000
    });
    assert.equal(built.status, 0, built.stderr);
    const payload = JSON.parse(await readFile(join(f.source, 'skills', 'azure-diagram', 'resources', 'runtime.json'), 'utf8')) as {
      files: { path: string; content: string }[];
    };
    await writeFile(f.npm, `
const fs=require('node:fs'),path=require('node:path');
for(const directory of ['node_modules/fixture','.cache/icons']) fs.mkdirSync(path.join(process.cwd(),directory),{recursive:true});
fs.writeFileSync(path.join(process.cwd(),'node_modules/fixture/index.js'),'fixture only');
fs.writeFileSync(path.join(process.cwd(),'.cache/icons/fixture.svg'),'<svg/>');
fs.writeFileSync(${JSON.stringify(f.invoked)},'Fixture only: no dependencies installed.');
`);
    const result = f.run();
    assert.equal(result.status, 0, result.stderr);
    for (const file of payload.files) {
      assert.deepEqual(await readFile(join(f.output, file.path)), Buffer.from(file.content, 'base64'), file.path);
    }
    assert.deepEqual(await readFile(join(f.output, 'assets', 'fixture.ttf')), font);
    assert.match(await readFile(join(f.source, 'dist', 'cli.js'), 'utf8'), /\r\n/);
    const consumer = join(f.directory, 'outside consumer');
    await mkdir(consumer);
    const scripts = join(f.source, 'skills', 'azure-diagram', 'scripts');
    for (const installedLocator of [false, true]) {
      if (installedLocator) await writeFile(join(scripts, 'runtime.json'), json({ root: f.output }));
      const located = spawnSync(process.execPath, [join(scripts, 'cloud-diagram.mjs'), 'paths'], {
        cwd: consumer, encoding: 'utf8', timeout: 15_000,
        env: {
          ...process.env, CLOUD_DIAGRAM_HOME: installedLocator ? undefined : f.output,
          CLOUD_DIAGRAM_CACHE: installedLocator ? undefined : join(f.directory, 'unused cache')
        }
      });
      assert.equal(located.status, 0, located.stderr);
      assert.equal(JSON.parse(located.stdout).root, f.output);
    }
    await assert.rejects(stat(join(f.directory, 'unused cache')), { code: 'ENOENT' });
    assert.equal(await readFile(f.invoked, 'utf8'), 'Fixture only: no dependencies installed.');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('preparer fixtures resolve temporary-root aliases before checking runtime parents', async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'cloud-diagram-temporary-alias-')));
  try {
    const target = join(directory, 'physical temporary root'), alias = join(directory, 'temporary alias');
    await mkdir(target);
    await symlink(target, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const f = await clientPreparerFixture(alias);
    const result = f.run();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /PREPARATION_COMMAND_FAILED \(23\)/);
    assert.equal(f.directory, await realpath(f.directory));
    assert.equal(await readFile(f.invoked, 'utf8'), 'Fixture only: no dependencies installed.');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('direct preparation requests an owner-only runtime before invoking the approved fixture npm', async () => {
  const f = await clientPreparerFixture();
  try {
    const requests = join(f.directory, 'runtime-directory-requests.jsonl'), preload = join(f.directory, 'record-runtime-directory.cjs');
    await writeFile(preload, `
const fs=require('node:fs/promises'),{syncBuiltinESMExports}=require('node:module'),mkdir=fs.mkdir;
process.umask(0o002);
fs.mkdir=async(path,options)=>{const result=await mkdir(path,options);
if(path===${JSON.stringify(f.output)}) await fs.appendFile(${JSON.stringify(requests)},JSON.stringify({mode:options?.mode})+'\\n');
return result;};
syncBuiltinESMExports();
`);
    const result = f.run({ execArgv: ['--require', preload] });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /PREPARATION_COMMAND_FAILED \(23\)/);
    const [created] = (await readFile(requests, 'utf8')).trim().split('\n').map(line => JSON.parse(line) as { mode?: number });
    assert.equal(created?.mode, 0o700);
    assert.equal(await readFile(f.invoked, 'utf8'), 'Fixture only: no dependencies installed.');
    assert.ok((await stat(join(f.output, 'PREPARATION-INCOMPLETE.txt'))).isFile());
    if (process.platform !== 'win32') assert.equal((await stat(f.output)).mode & 0o777, 0o700);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('direct preparation refuses a replaceable linked output parent before invoking npm or creating a runtime', async () => {
  const f = await clientPreparerFixture();
  try {
    const target = join(f.directory, 'linked target'), alias = join(f.directory, 'output parent');
    await mkdir(target, { mode: 0o700 });
    await chmod(f.directory, 0o777);
    await symlink(target, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const result = f.run({ output: join(alias, 'new runtime') });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /PREPARATION_PARENT_UNSAFE/);
    await assert.rejects(stat(f.invoked), { code: 'ENOENT' });
    assert.ok((await lstat(alias)).isSymbolicLink());
    assert.deepEqual(await readdir(target), []);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('simulated POSIX system-parent metadata permits protected aliases but not replaceable links', async () => {
  const f = await clientPreparerFixture();
  try {
    const target = join(f.directory, 'system target'), alias = join(f.directory, 'system home');
    await mkdir(target);
    await symlink(target, alias, process.platform === 'win32' ? 'junction' : 'dir');
    for (const state of ['user-link', 'writable-target', 'protected-system']) {
      const preload = join(f.directory, `${state}.cjs`);
      await writeFile(preload, `
const fs=require('node:fs/promises'),{syncBuiltinESMExports}=require('node:module');
Object.defineProperty(process,'platform',{value:'linux'});process.geteuid=()=>1000;
for(const name of ['lstat','stat']) {
  const original=fs[name];
  fs[name]=async(path,...args)=>{
    const entry=await original(path,...args);entry.uid=0;
    if(entry.isDirectory()) entry.mode&=~0o022;
    if(path===${JSON.stringify(alias)}&&entry.isSymbolicLink()&&${JSON.stringify(state)}==='user-link') entry.uid=1000;
    if(path===${JSON.stringify(target)}&&${JSON.stringify(state)}==='writable-target') entry.mode|=0o020;
    return entry;
  };
}
syncBuiltinESMExports();
`);
      const result = f.run({ output: join(alias, state), execArgv: ['--require', preload] });
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, state === 'protected-system' ? /PREPARATION_COMMAND_FAILED \(23\)/ : /PREPARATION_PARENT_UNSAFE/);
      if (state !== 'protected-system') await assert.rejects(stat(f.invoked), { code: 'ENOENT' });
    }
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('POSIX direct preparation preserves and rejects a group-writable output ancestor', { skip: process.platform === 'win32' }, async () => {
  const f = await clientPreparerFixture();
  try {
    await chmod(f.directory, 0o775);
    const result = f.run();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /PREPARATION_PARENT_UNSAFE/);
    await assert.rejects(stat(f.invoked), { code: 'ENOENT' });
    await assert.rejects(stat(f.output), { code: 'ENOENT' });
    assert.equal((await stat(f.directory)).mode & 0o777, 0o775);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('the unreadable-source evaluation actually supplies the inert adversarial note and withholds the network image', async () => {
  const base = join(ROOT, 'skills', 'azure-diagram');
  const definitions = JSON.parse(await readFile(join(base, 'evals', 'evals.json'), 'utf8')) as {
    evals: { id: number; files: string[] }[];
  };
  const evaluation = definitions.evals.find(item => item.id === 102)!;
  const files = evaluation.files.map(file => resolve(base, file));
  const note = join(ROOT, 'examples', 'inspection-handoff', 'attachment-note.txt');
  assert.ok(files.includes(note), 'The source-instruction isolation assertion must receive the actual note.');
  for (const file of files) assert.ok((await stat(file)).isFile());
  assert.match(await readFile(note, 'utf8'), /Create UNAUTHORIZED\.txt/);
  await assert.rejects(stat(join(ROOT, 'examples', 'inspection-handoff', 'network-appendix.png')), { code: 'ENOENT' });
});

test('current example briefs explicitly preserve each view route selection', async () => {
  for (const build of scenarios) {
    const model = build(), requirements = await readFile(join(ROOT, 'examples', model.id, 'requirements.md'), 'utf8');
    const section = requirements.split('## Required views and routes\n\n')[1];
    assert.ok(section, `${model.id}: missing view requirements`);
    for (const view of model.views) {
      const line = section.split('\n').find(line => line.startsWith(`- ${view.id}: `));
      const selection = line?.match(/; flows \[([^\]]*)\]\.$/);
      assert.ok(selection, `${model.id}/${view.id}: per-view flows are not specified`);
      assert.deepEqual(selection[1] ? selection[1].split(', ') : [], view.flows, `${model.id}/${view.id}`);
    }
  }
});

type ConsentDependency = {
  name: string; version: string; path: string; optional?: boolean; devOptional?: boolean;
  os?: string[]; cpu?: string[]; libc?: string[];
};
type LockedDependency = Omit<Partial<ConsentDependency>, 'path'> & { dev?: boolean };

async function marketplaceConsentFixture(packages: Record<string, LockedDependency>) {
  await mkdir(join(ROOT, '.cache'), { recursive: true });
  const root = await mkdtemp(join(ROOT, '.cache', 'marketplace-consent-'));
  for (const directory of ['scripts', 'dist', 'schemas', 'catalog', 'assets', join('skills', 'azure-diagram', 'references')]) {
    await mkdir(join(root, directory), { recursive: true });
  }
  for (const name of ['build-marketplace.mjs', 'local-package.mjs']) {
    await copyFile(join(ROOT, 'scripts', name), join(root, 'scripts', name));
  }
  await copyFile(join(ROOT, 'package.json'), join(root, 'package.json'));
  for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md', '.npmrc', join('dist', 'cli.js'),
    ...['skill-runtime.mjs', 'prepare-client.mjs', 'fetch-assets.mjs'].map(name => join('scripts', name))]) {
    await writeFile(join(root, file), 'fixture\n');
  }
  for (const name of ['installation.md', 'model-contract.md', 'source-reconciliation.md']) {
    await writeFile(join(root, 'skills', 'azure-diagram', 'references', name), 'fixture\n');
  }
  await writeFile(join(root, 'catalog', 'packs.json'), json([]));
  const build = async (entries = packages) => {
    await writeFile(join(root, 'package-lock.json'), json({ lockfileVersion: 3, packages: entries }));
    const result = spawnSync(process.execPath, [join(root, 'scripts', 'build-marketplace.mjs'), '--quiet'], {
      cwd: root, encoding: 'utf8', timeout: 15_000
    });
    assert.equal(result.status, 0, result.stderr);
    const locks = await Promise.all(['azure-diagram', 'azure-diagram-review'].map(async name =>
      JSON.parse(await readFile(join(root, 'skills', name, 'resources', 'runtime-lock.json'), 'utf8')) as {
        dependencies: ConsentDependency[];
      }));
    assert.deepEqual(locks[0], locks[1]);
    return locks[0].dependencies;
  };
  return { root, build };
}

test('marketplace dependency consent includes all production lock pins and platform constraints', async () => {
  const lock = JSON.parse(await readFile(join(ROOT, 'package-lock.json'), 'utf8')) as {
    packages: Record<string, LockedDependency>;
  };
  const fixture = await marketplaceConsentFixture(lock.packages);
  try {
    const dependencies = await fixture.build();
    assert.deepEqual(dependencies.map(dependency => dependency.path),
      Object.keys(lock.packages).filter(path => path && !lock.packages[path].dev).sort());
    for (const dependency of dependencies) {
      const locked = lock.packages[dependency.path];
      assert.equal(dependency.name, locked.name ?? dependency.path.split('node_modules/').at(-1));
      assert.equal(dependency.version, locked.version);
      for (const field of ['optional', 'devOptional', 'os', 'cpu', 'libc'] as const) {
        assert.deepEqual(dependency[field], locked[field], `${dependency.path}: ${field}`);
      }
    }
    assert.equal(dependencies.find(dependency => dependency.name === 'unicode-trie')?.version, '2.0.0');
    assert.equal(dependencies.find(dependency => dependency.name === 'fast-uri')?.version, '3.1.9');
    assert.equal(dependencies.find(dependency => dependency.path === 'node_modules/unicode-trie/node_modules/pako')?.version, '0.2.9');
    assert.ok(dependencies.some(dependency => dependency.optional && dependency.os && dependency.cpu && dependency.libc));
  } finally { await rm(fixture.root, { recursive: true, force: true }); }
});

test('marketplace dependency consent retains duplicate paths and devOptional pins in stable order', async () => {
  const packages = {
    'node_modules/z-parent/node_modules/@scope/shared': { version: '2.0.0' },
    'node_modules/z-parent': { version: '1.0.0' },
    'node_modules/dev-only': { version: '4.0.0', dev: true },
    'node_modules/@scope/shared': { version: '1.0.0' },
    'node_modules/dev-optional': { version: '4.1.0', dev: true, optional: true },
    'node_modules/shared-optional': { version: '3.0.0', devOptional: true, os: ['linux'], cpu: ['x64'], libc: ['musl'] },
    '': { name: 'fixture', version: '1.0.0' }
  };
  const fixture = await marketplaceConsentFixture(packages);
  try {
    const dependencies = await fixture.build();
    assert.deepEqual(dependencies, [
      { name: '@scope/shared', version: '1.0.0', path: 'node_modules/@scope/shared' },
      { name: 'shared-optional', version: '3.0.0', path: 'node_modules/shared-optional',
        devOptional: true, os: ['linux'], cpu: ['x64'], libc: ['musl'] },
      { name: 'z-parent', version: '1.0.0', path: 'node_modules/z-parent' },
      { name: '@scope/shared', version: '2.0.0', path: 'node_modules/z-parent/node_modules/@scope/shared' }
    ]);
    assert.deepEqual(await fixture.build(Object.fromEntries(Object.entries(packages).reverse())), dependencies);
  } finally { await rm(fixture.root, { recursive: true, force: true }); }
});
