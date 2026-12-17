#!/usr/bin/env node
// Canonical launcher. build-marketplace.mjs generates identical standalone skill copies.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, realpath, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url)), skill = resolve(here, '..');
const resources = join(skill, 'resources');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
async function optionalJson(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}
async function exists(path) {
  try { await stat(path); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
function safePath(path) {
  if (typeof path !== 'string' || !path || isAbsolute(path) || path.includes('\\') ||
      path.split('/').some(part => !part || part === '.' || part === '..' || part.includes(':'))) {
    throw new Error(`RUNTIME_PAYLOAD_PATH: unsafe relative file ${path}. Reinstall the trusted skill.`);
  }
  return path;
}
async function metadata() {
  const lock = await optionalJson(join(resources, 'runtime-lock.json'));
  if (lock?.kind !== 'cloud-diagram-skill-runtime' || !/^[a-f0-9]{64}$/.test(lock.sha256) ||
      !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(lock.version)) {
    throw new Error('RUNTIME_PAYLOAD_MISSING: reinstall the complete skill, including resources/runtime-lock.json and runtime.json.');
  }
  return lock;
}
function locations(lock) {
  const base = process.env.CLOUD_DIAGRAM_CACHE ? resolve(process.env.CLOUD_DIAGRAM_CACHE) :
    process.platform === 'win32' ?
      join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'cloud-diagram') :
      join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'cloud-diagram');
  const key = `${lock.version}-${process.platform}-${process.arch}-${lock.sha256.slice(0, 16)}`;
  return { base, key, root: join(base, 'runtimes', key), lock: join(base, 'locks', key) };
}
async function payload(lock) {
  const bytes = await readFile(join(resources, 'runtime.json'));
  if (hash(bytes) !== lock.sha256) throw new Error('RUNTIME_PAYLOAD_HASH: reinstall the complete trusted skill; no code was prepared.');
  const data = JSON.parse(bytes);
  if (data.kind !== 'cloud-diagram-runtime-payload' || data.version !== lock.version || !Array.isArray(data.files)) {
    throw new Error('RUNTIME_PAYLOAD_INVALID: reinstall the trusted skill.');
  }
  const seen = new Set();
  for (const file of data.files) {
    safePath(file.path);
    if (seen.has(file.path) || hash(Buffer.from(file.content, 'base64')) !== file.sha256) {
      throw new Error(`RUNTIME_PAYLOAD_FILE: ${file.path}; reinstall the trusted skill.`);
    }
    seen.add(file.path);
  }
  return data;
}
async function legacy() {
  if (process.env.CLOUD_DIAGRAM_HOME) return resolve(process.env.CLOUD_DIAGRAM_HOME);
  const installed = await optionalJson(join(here, 'runtime.json'));
  if (installed) {
    if (typeof installed.root !== 'string') throw new Error('RUNTIME_LOCATOR_INVALID: inspect the legacy skill locator.');
    return resolve(here, installed.root);
  }
  for (let directory = process.cwd(); ; directory = dirname(directory)) {
    const config = await optionalJson(join(directory, '.cloud-diagram', 'runtime.json'));
    if (config) {
      if (typeof config.root !== 'string') throw new Error('RUNTIME_LOCATOR_INVALID: inspect the legacy project locator.');
      return resolve(directory, '.cloud-diagram', config.root);
    }
    if (directory === parse(directory).root) break;
  }
  const root = resolve(here, '..', '..', '..');
  return await exists(join(root, 'client-runtime.json')) ? root : undefined;
}
async function ready(root, lock) {
  const receipt = await optionalJson(join(root, 'client-runtime.json'));
  if (receipt?.kind !== 'cloud-diagram-runtime' || receipt.ready !== true) {
    throw new Error(`RUNTIME_NOT_PREPARED: ${root}; request first-use setup, not manual JSON authoring.`);
  }
  if (receipt.version !== lock.version) throw new Error('RUNTIME_VERSION: an explicit legacy locator points to another version. Review its migration or use its original skill.');
  if (receipt.platform !== process.platform || receipt.arch !== process.arch) {
    throw new Error('RUNTIME_PLATFORM: prepare on this operating system and architecture.');
  }
  await stat(join(root, 'dist', 'cli.js'));
  return receipt;
}
async function locate(lock) {
  const old = await legacy();
  if (old) { await ready(old, lock); return await realpath(old); }
  const { root } = locations(lock);
  if (!(await exists(root))) return undefined;
  await ready(root, lock);
  const stamp = await optionalJson(join(root, 'bootstrap.json'));
  if (stamp?.payloadSha256 !== lock.sha256) throw new Error('RUNTIME_CACHE_CHANGED: cache provenance differs; inspect it rather than overwriting it.');
  for (const file of (await payload(lock)).files) {
    if (hash(await readFile(join(root, file.path))) !== file.sha256) {
      throw new Error(`RUNTIME_CACHE_CHANGED: ${file.path}; preserve the cache for diagnosis and prepare in a new CLOUD_DIAGRAM_CACHE directory.`);
    }
  }
  return await realpath(root);
}
function plan(lock) {
  return {
    version: lock.version, runtime: locations(lock).root,
    dependencyPermission: 'Install the exact locked production dependencies with npm ci --omit=dev --ignore-scripts --no-audit --no-fund, using the existing approved registry/cache.',
    dependencies: lock.dependencies,
    iconPermission: 'Read the following official terms and obtain explicit acceptance before downloading/importing these pinned packs.',
    packs: lock.packs,
    effects: 'Only a new versioned tool cache is written. No project link, PATH, client profile, client install, policy or user attachment is modified/executed.',
    next: 'After explicit dependency permission and icon terms acceptance: setup --approve-dependencies --accept-icon-terms. Optional: --archives <approved-existing-directory>, --offline.'
  };
}
function run(file, args) {
  const child = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  if (child.stdout) process.stderr.write(child.stdout);
  if (child.stderr) process.stderr.write(child.stderr);
  if (child.error) throw child.error;
  if (child.status !== 0 || child.signal) throw new Error(`RUNTIME_SETUP_FAILED: ${file}; status ${child.status}, signal ${child.signal ?? 'none'}. Review the retained preparation log.`);
}
async function setup(lock, args) {
  const { values } = parseArgs({ args, strict: true, options: {
    plan: { type: 'boolean' }, 'approve-dependencies': { type: 'boolean' },
    'accept-icon-terms': { type: 'boolean' }, archives: { type: 'string' }, offline: { type: 'boolean' }
  } });
  if (values.plan) return { ready: Boolean(await locate(lock)), plan: plan(lock) };
  const current = await locate(lock);
  if (current) return { ready: true, reused: true, root: current, version: lock.version };
  if (!values['approve-dependencies'] || !values['accept-icon-terms']) {
    throw new Error('SETUP_PERMISSION_REQUIRED: first show setup --plan, obtain explicit dependency permission and acceptance of all four icon terms. No cache or downloads were created.');
  }
  const data = await payload(lock), paths = locations(lock);
  await mkdir(dirname(paths.lock), { recursive: true });
  try { await mkdir(paths.lock); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error(`SETUP_IN_PROGRESS: ${paths.lock}. Wait for that setup; do not remove another process's lock.`);
    throw error;
  }
  const stage = join(paths.base, 'preparation', `${paths.key}-${randomUUID()}`);
  const source = join(stage, 'source'), output = join(stage, 'runtime');
  let published = false;
  try {
    await mkdir(source, { recursive: true });
    for (const file of data.files) {
      await mkdir(dirname(join(source, file.path)), { recursive: true });
      await writeFile(join(source, file.path), Buffer.from(file.content, 'base64'), { flag: 'wx' });
    }
    await writeFile(join(source, 'local-bundle.json'), json({
      kind: 'cloud-diagram-runtime-bundle', version: lock.version,
      files: data.files.map(({ path, sha256 }) => ({ path, sha256 }))
    }), { flag: 'wx' });
    const archives = values.archives ? resolve(values.archives) : join(source, '.cache', 'downloads');
    if (!values.archives) {
      if (values.offline) throw new Error('OFFLINE_ARCHIVES_REQUIRED: supply --archives with the four approved local packs for offline setup.');
      run(join(source, 'scripts', 'fetch-assets.mjs'), ['--accept-terms']);
    }
    run(join(source, 'scripts', 'prepare-client.mjs'), [
      '--out', output, '--archives', archives, ...(values.offline ? ['--offline'] : [])
    ]);
    await ready(output, lock);
    await writeFile(join(output, 'bootstrap.json'), json({
      kind: 'cloud-diagram-marketplace-runtime', version: lock.version, payloadSha256: lock.sha256
    }), { flag: 'wx' });
    await mkdir(dirname(paths.root), { recursive: true });
    if (await exists(paths.root)) throw new Error('RUNTIME_CACHE_EXISTS: existing cache preserved; inspect it before retrying.');
    await rename(output, paths.root);
    published = true;
  } catch (error) {
    throw new Error(`${error.message}\nPreparation evidence retained at ${stage}. No incomplete runtime was activated.`);
  } finally {
    await rmdir(paths.lock);
    if (published) await rm(stage, { recursive: true, force: true });
  }
  return { ready: true, reused: false, root: await locate(lock), version: lock.version };
}
try {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12)) throw new Error('NODE_VERSION: Node.js >=22.12 and npm are required on this host.');
  const args = process.argv.slice(2), [command] = args;
  const lock = await metadata();
  if (command === 'setup') {
    process.stdout.write(json(await setup(lock, args.slice(1))));
  } else {
    const root = await locate(lock);
    if (command === 'status') {
      process.stdout.write(json({ ready: Boolean(root), version: lock.version, root: root ?? locations(lock).root, ...(!root ? { plan: plan(lock) } : {}) }));
    } else {
      if (!root) throw new Error('RUNTIME_NOT_PREPARED: run this skill launcher with setup --plan, obtain explicit permissions, then let the assistant perform setup.');
      const cli = join(root, 'dist', 'cli.js'), icons = join(root, '.cache', 'icons');
      if (command === 'paths') {
        process.stdout.write(json({
          root, cli, icons, schema: join(root, 'schemas', 'architecture.schema.json'),
          catalog: join(root, 'catalog', 'services.json'), guide: join(skill, 'references', 'installation.md'),
          version: lock.version
        }));
      } else {
        if (['validate', 'generate'].includes(command) && !args.some(arg => arg === '--icons' || arg.startsWith('--icons='))) args.push('--icons', icons);
        if (command === 'icons' && !args.some(arg => ['--cache', '--icons'].includes(arg) || /^--(?:cache|icons)=/.test(arg))) args.push('--cache', icons);
        const child = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit', windowsHide: true });
        if (child.error) throw child.error;
        if (child.signal) throw new Error(`ENGINE_INTERRUPTED: ${child.signal}`);
        process.exitCode = child.status ?? 1;
      }
    }
  }
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
