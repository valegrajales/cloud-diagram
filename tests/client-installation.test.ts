import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzipSync } from 'fflate';
import { ROOT, json, sha256 } from '../src/paths.js';

async function fixture() {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'cloud-diagram-client-')));
  const root = join(directory, 'tool home'), project = join(directory, 'consumer project');
  await mkdir(join(root, 'scripts'), { recursive: true, mode: 0o700 });
  await mkdir(join(root, 'dist'));
  await mkdir(project);
  for (const name of ['install-client.mjs', 'local-package.mjs']) {
    await cp(join(ROOT, 'scripts', name), join(root, 'scripts', name));
  }
  for (const name of ['azure-diagram', 'azure-diagram-review']) {
    await cp(join(ROOT, 'skills', name), join(root, 'skills', name), { recursive: true });
  }
  const metadata = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')) as { version: string };
  await writeFile(join(root, 'package.json'), json({ type: 'module', version: metadata.version, dependencies: {} }));
  await writeFile(join(root, 'package-lock.json'), json({ lockfileVersion: 3 }));
  await writeFile(join(root, 'dist', 'cli.js'),
    `console.log(JSON.stringify({args: process.argv.slice(2), cwd:process.cwd()})); if(process.argv.includes('reject')) process.exitCode=7;`);
  const payloadFiles = await Promise.all(['package.json', 'package-lock.json', 'dist/cli.js', 'scripts/local-package.mjs'].map(async path => {
    const bytes = await readFile(join(root, path));
    return { path, sha256: sha256(bytes), content: bytes.toString('base64') };
  }));
  const payload = json({ kind: 'cloud-diagram-runtime-payload', version: metadata.version, files: payloadFiles });
  for (const name of ['azure-diagram', 'azure-diagram-review']) {
    await writeFile(join(root, 'skills', name, 'resources', 'runtime.json'), payload);
    await writeFile(join(root, 'skills', name, 'resources', 'runtime-lock.json'), json({
      kind: 'cloud-diagram-skill-runtime', version: metadata.version, sha256: sha256(payload), dependencies: {}, packs: []
    }));
  }
  await mkdir(join(root, 'node_modules', 'fixture'), { recursive: true });
  await writeFile(join(root, 'node_modules', 'fixture', 'index.js'), 'approved fixture dependency');
  await mkdir(join(root, '.cache', 'icons'), { recursive: true });
  await writeFile(join(root, '.cache', 'icons', 'fixture.svg'), '<svg/>');
  const assets = await Promise.all(['.cache/icons/fixture.svg', 'node_modules/fixture/index.js'].map(async path =>
    ({ path, sha256: sha256(await readFile(join(root, path))) })));
  const { runtimeLibc } = await import(pathToFileURL(join(root, 'scripts', 'local-package.mjs')).href);
  await writeFile(join(root, 'client-runtime.json'), json({
    kind: 'cloud-diagram-runtime', ready: true, version: metadata.version, platform: process.platform, arch: process.arch,
    libc: runtimeLibc(),
    lockSha256: sha256(await readFile(join(root, 'package-lock.json'))), assets
  }));
  const run = (path: string, args: string[], cwd = project, env: NodeJS.ProcessEnv = {}) => spawnSync(process.execPath, [path, ...args], {
    cwd, encoding: 'utf8', env: {
      ...process.env, CLOUD_DIAGRAM_HOME: undefined, CLOUD_DIAGRAM_CACHE: undefined,
      LOCALAPPDATA: join(directory, 'profile-local'), XDG_CACHE_HOME: join(directory, 'profile-cache'), ...env
    }
  });
  const install = (client: string) => run(join(root, 'scripts', 'install-client.mjs'), ['--project', project, '--client', client]);
  return { directory, root, project, run, install };
}

test('native installs carry all references and resolve the shared runtime from an outside nested consumer', async () => {
  const f = await fixture();
  try {
    const installed = f.install('all');
    assert.equal(installed.status, 0, installed.stderr);
    await assert.rejects(stat(join(f.project, '.cloud-diagram')), { code: 'ENOENT' });
    for (const client of ['.github', '.opencode']) {
      const skills = join(f.project, client, 'skills'), author = join(skills, 'azure-diagram');
      const launcher = join(author, 'scripts', 'cloud-diagram.mjs');
      const nested = join(f.project, 'design', 'iteration-2');
      await mkdir(nested, { recursive: true });
      const paths = f.run(launcher, ['paths'], nested);
      assert.equal(paths.status, 0, paths.stderr);
      assert.equal(JSON.parse(paths.stdout).root, f.root);
      for (const relative of ['references/model-contract.md', 'references/source-reconciliation.md', 'references/installation.md']) {
        assert.ok((await stat(join(author, relative))).isFile());
      }
      const reviewer = join(skills, 'azure-diagram-review');
      assert.match(await readFile(join(reviewer, 'SKILL.md'), 'utf8'), /\]\(references\/source-reconciliation\.md\)/);
      assert.ok((await stat(join(reviewer, 'references', 'source-reconciliation.md'))).isFile());
      const generate = f.run(launcher, ['generate', 'source.json', '--out', 'new-output'], nested);
      assert.equal(generate.status, 0, generate.stderr);
      assert.deepEqual(JSON.parse(generate.stdout).args, ['generate', 'source.json', '--out', 'new-output', '--icons', join(f.root, '.cache', 'icons')]);
      assert.equal(JSON.parse(generate.stdout).cwd, nested);
      assert.equal(f.run(launcher, ['validate', 'reject'], nested).status, 7, 'Engine failure must not become success.');
    }
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('native install refuses existing skills before touching any other project file', async () => {
  const f = await fixture();
  try {
    const existing = join(f.project, '.opencode', 'skills', 'azure-diagram-review');
    await mkdir(existing, { recursive: true });
    await writeFile(join(existing, 'SKILL.md'), 'user-edited existing skill');
    const result = f.install('all');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /SKILL_EXISTS/);
    assert.equal(await readFile(join(existing, 'SKILL.md'), 'utf8'), 'user-edited existing skill');
    assert.deepEqual(await readdir(f.project), ['.opencode']);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('a later copy failure removes only this native installation and permits a corrected retry', async () => {
  const f = await fixture();
  try {
    const sentinel = join(f.project, '.github', 'skills', 'existing-skill', 'SKILL.md');
    await mkdir(dirname(sentinel), { recursive: true });
    await writeFile(sentinel, 'existing user skill');
    const preload = join(f.directory, 'fail-later-copy.cjs');
    await writeFile(preload, `
const fs=require('node:fs/promises'),{syncBuiltinESMExports}=require('node:module'),cp=fs.cp;
fs.cp=async(source,target,...args)=>{
  if(String(target).includes(${JSON.stringify(join('.opencode', 'skills', 'azure-diagram-review'))}))
    throw Object.assign(new Error('Controlled later copy failure'),{code:'EACCES'});
  return cp(source,target,...args);
};
syncBuiltinESMExports();
`);
    const result = spawnSync(process.execPath, ['--require', preload, join(f.root, 'scripts', 'install-client.mjs'),
      '--project', f.project, '--client', 'all'], { cwd: f.project, encoding: 'utf8', timeout: 15_000 });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Controlled later copy failure/);
    for (const client of ['.github', '.opencode']) {
      for (const skill of ['azure-diagram', 'azure-diagram-review']) {
        await assert.rejects(stat(join(f.project, client, 'skills', skill)), { code: 'ENOENT' });
      }
    }
    assert.equal(await readFile(sentinel, 'utf8'), 'existing user skill');
    await assert.rejects(stat(join(f.project, '.cloud-diagram', 'runtime.json')), { code: 'ENOENT' });
    const retried = f.install('all');
    assert.equal(retried.status, 0, retried.stderr);
    assert.equal(await readFile(sentinel, 'utf8'), 'existing user skill');
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('legacy project links never authorize a remote plugin runtime without explicit operator selection', async () => {
  const f = await fixture();
  try {
    const locator = join(f.project, '.cloud-diagram', 'runtime.json');
    await mkdir(dirname(locator));
    await writeFile(locator, json({ root: f.root }));
    const bytes = await readFile(locator);
    const remoteSkill = join(f.directory, 'remote-plugin', 'skills', 'azure-diagram');
    await cp(join(f.root, 'skills', 'azure-diagram'), remoteSkill, { recursive: true });
    const remote = join(remoteSkill, 'scripts', 'cloud-diagram.mjs');
    const result = f.run(remote, ['paths']);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /RUNTIME_NOT_PREPARED/);
    const approved = f.run(remote, ['paths'], f.project, { CLOUD_DIAGRAM_HOME: f.root });
    assert.equal(approved.status, 0, approved.stderr);
    assert.equal(JSON.parse(approved.stdout).root, f.root);
    assert.deepEqual(await readFile(locator), bytes);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('native installs ignore and preserve obsolete project locators in prepared and source-only mode', async () => {
  for (const sourceOnly of [false, true]) {
    const f = await fixture();
    try {
      if (sourceOnly) await rm(join(f.root, 'client-runtime.json'));
      const locator = join(f.project, '.cloud-diagram', 'runtime.json');
      await mkdir(dirname(locator));
      const bytes = Buffer.from('retained stale project data, not an executable locator');
      await writeFile(locator, bytes);
      const result = f.install('opencode');
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(await readFile(locator), bytes);
      assert.ok((await stat(join(f.project, '.opencode', 'skills', 'azure-diagram', 'SKILL.md'))).isFile());
      assert.deepEqual(await readdir(dirname(locator)), ['runtime.json']);
    } finally { await rm(f.directory, { recursive: true, force: true }); }
  }
});

test('the obsolete native marketplace mode fails actionably without changing the consumer', async () => {
  const f = await fixture();
  try {
    const result = f.install('marketplace');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /copilot plugin marketplace add valegrajales\/cloud-diagram/);
    assert.deepEqual(await readdir(f.project), []);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('repository-native fallback copies self-contained skills without a build, runtime or project locator', async () => {
  const f = await fixture();
  try {
    await rm(join(f.root, 'client-runtime.json'));
    const installed = f.install('opencode');
    assert.equal(installed.status, 0, installed.stderr);
    assert.deepEqual(await readdir(f.project), ['.opencode']);
    const reviewer = join(f.project, '.opencode', 'skills', 'azure-diagram-review');
    const status = f.run(join(reviewer, 'scripts', 'cloud-diagram.mjs'), ['status']);
    assert.equal(status.status, 0, status.stderr);
    assert.equal(JSON.parse(status.stdout).ready, false);
    await assert.rejects(stat(join(f.directory, 'profile-local')), { code: 'ENOENT' });
    await assert.rejects(stat(join(f.directory, 'profile-cache')), { code: 'ENOENT' });
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('unsafe installation parents and incomplete runtimes fail explicitly without writes', async () => {
  const f = await fixture();
  try {
    await writeFile(join(f.project, '.github'), 'not a directory');
    const parent = f.install('copilot');
    assert.notEqual(parent.status, 0);
    assert.match(parent.stderr, /INSTALL_PARENT_UNSAFE/);
    assert.deepEqual(await readdir(f.project), ['.github']);
    await writeFile(join(f.root, 'client-runtime.json'), json({ kind: 'cloud-diagram-runtime', ready: false }));
    const runtime = f.run(join(f.root, 'skills', 'azure-diagram', 'scripts', 'cloud-diagram.mjs'), ['paths']);
    assert.notEqual(runtime.status, 0);
    assert.match(runtime.stderr, /RUNTIME_NOT_PREPARED/);
  } finally { await rm(f.directory, { recursive: true, force: true }); }
});

test('preparation rejects a wrong original icon archive before creating a target or invoking npm', async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'cloud-diagram-invalid-archive-')));
  try {
    const packs = JSON.parse(await readFile(join(ROOT, 'catalog', 'packs.json'), 'utf8')) as { archive: string }[];
    for (const pack of packs) await writeFile(join(directory, pack.archive), 'not an official archive');
    const output = join(directory, 'new-runtime');
    const result = spawnSync(process.execPath, [join(ROOT, 'scripts', 'prepare-client.mjs'), '--out', output, '--archives', directory], {
      cwd: directory, encoding: 'utf8'
    });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /ICON_ARCHIVE_MISMATCH/);
    await assert.rejects(stat(output), { code: 'ENOENT' });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('local bundle excludes dependencies/icons and rejects modified bytes before preparation', async () => {
  const directory = await realpath(await mkdtemp(join(tmpdir(), 'cloud-diagram-bundle-')));
  try {
    const archive = join(directory, 'local.zip');
    const built = spawnSync(process.execPath, [join(ROOT, 'scripts', 'package-local.mjs'), '--out', archive], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(built.status, 0, built.stderr);
    const contents = unzipSync(await readFile(archive)), files = Object.keys(contents);
    assert.ok(files.includes('package-lock.json') && files.includes('dist/cli.js'));
    assert.ok(files.includes('.github/plugin/marketplace.json'));
    assert.ok(files.includes('scripts/fetch-assets.mjs'));
    assert.ok(files.includes('skills/azure-diagram/references/source-reconciliation.md'));
    assert.ok(files.every(path => !/(^|\/)(?:node_modules|\.cache|output|azure-diagram-workspace)(?:\/|$)|\.(?:zip|drawio)$/i.test(path)));
    const extracted = join(directory, 'extracted');
    for (const [path, bytes] of Object.entries(contents)) {
      const target = join(extracted, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, bytes);
    }
    const terms = spawnSync(process.execPath, [join(extracted, 'scripts', 'fetch-assets.mjs'), '--help'], {
      cwd: directory, encoding: 'utf8'
    });
    assert.equal(terms.status, 0, terms.stderr);
    const packs = JSON.parse(Buffer.from(contents['catalog/packs.json']).toString('utf8')) as { source: string }[];
    for (const pack of packs) assert.ok(terms.stdout.includes(pack.source));
    await writeFile(join(extracted, 'README.md'), 'tampered transport fixture');
    const output = join(directory, 'never-created');
    const result = spawnSync(process.execPath, [join(extracted, 'scripts', 'prepare-client.mjs'), '--out', output, '--archives', directory], {
      cwd: directory, encoding: 'utf8'
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /BUNDLE_HASH_MISMATCH: README.md/);
    await assert.rejects(stat(output), { code: 'ENOENT' });
  } finally { await rm(directory, { recursive: true, force: true }); }
});
