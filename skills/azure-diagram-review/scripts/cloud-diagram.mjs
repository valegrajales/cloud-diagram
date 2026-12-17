#!/usr/bin/env node
// Canonical launcher. build-marketplace.mjs generates identical standalone skill copies.
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, hostname } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url)), skill = resolve(here, '..');
const resources = join(skill, 'resources');
const libc = process.platform === 'linux' ? (process.report.getReport().header.glibcVersionRuntime ? 'glibc' : 'musl') : undefined;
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
async function cacheDirectory(path, { create = false, privateRoot = false, owned = true } = {}) {
  const parent = dirname(path);
  if (parent !== path) await cacheDirectory(parent, { create, owned: false });
  let entry;
  try { entry = await lstat(path); }
  catch (error) {
    if (error.code !== 'ENOENT' || !create) throw error;
    try { await mkdir(path, { mode: 0o700 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    entry = await lstat(path);
  }
  // Windows mode bits do not describe DACLs; only directory/link checks apply there.
  const uid = process.platform === 'win32' ? undefined : process.geteuid();
  if (!owned && uid !== undefined && entry.isSymbolicLink() && entry.uid === 0) {
    const container = await stat(parent);
    if (container.uid === 0 && (container.mode & 0o022) === 0) {
      await cacheDirectory(await realpath(path), { owned: false });
      return;
    }
  }
  const unsafeOwner = uid !== undefined && entry.uid !== uid && (owned || entry.uid !== 0);
  const unsafeMode = uid !== undefined && (entry.mode & (privateRoot ? 0o077 : 0o022)) !== 0 &&
    (owned || (entry.mode & 0o1000) === 0);
  if (!entry.isDirectory() || entry.isSymbolicLink() || unsafeOwner || unsafeMode) {
    throw new Error(`RUNTIME_CACHE_UNSAFE: ${path}; use a new approved private CLOUD_DIAGRAM_CACHE with protected parents, or review the explicit CLOUD_DIAGRAM_HOME selection. Existing permissions were not changed and existing files were not overwritten.`);
  }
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
  const key = `${lock.version}-${process.platform}-${process.arch}${libc ? `-${libc}` : ''}-${lock.sha256.slice(0, 16)}`;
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
  if (process.env.CLOUD_DIAGRAM_CACHE) return undefined;
  const installed = await optionalJson(join(here, 'runtime.json'));
  if (installed) {
    if (typeof installed.root !== 'string') throw new Error('RUNTIME_LOCATOR_INVALID: inspect the legacy skill locator.');
    return resolve(here, installed.root);
  }
  return undefined;
}
async function ready(root, lock) {
  await cacheDirectory(root, { privateRoot: true });
  const receipt = await optionalJson(join(root, 'client-runtime.json'));
  if (receipt?.kind !== 'cloud-diagram-runtime' || receipt.ready !== true) {
    throw new Error(`RUNTIME_NOT_PREPARED: ${root}; request first-use setup, not manual JSON authoring.`);
  }
  if (receipt.version !== lock.version) throw new Error('RUNTIME_VERSION: an explicit legacy locator points to another version. Review its migration or use its original skill.');
  if (receipt.platform !== process.platform || receipt.arch !== process.arch || receipt.libc !== libc) {
    throw new Error('RUNTIME_PLATFORM: prepare on this operating system, architecture and Linux libc; preserve the incompatible runtime.');
  }
  const files = (await payload(lock)).files;
  for (const file of files) {
    let bytes;
    try { bytes = await readFile(join(root, file.path)); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      throw new Error(`RUNTIME_CACHE_CHANGED: ${file.path} is missing; preserve this cache and prepare in a new CLOUD_DIAGRAM_CACHE directory.`);
    }
    if (hash(bytes) !== file.sha256) {
      throw new Error(`RUNTIME_CACHE_CHANGED: ${file.path}; preserve the cache for diagnosis and prepare in a new CLOUD_DIAGRAM_CACHE directory.`);
    }
  }
  // This payload-verified helper imports Node built-ins only.
  const { verifyExecutableFiles, verifyPreparedAssets } = await import(pathToFileURL(join(root, 'scripts', 'local-package.mjs')).href);
  try {
    await verifyExecutableFiles(root, files);
    await verifyPreparedAssets(root, receipt);
  }
  catch (error) {
    throw new Error(`RUNTIME_CACHE_CHANGED: ${error.message}; preserve this cache and prepare in a new CLOUD_DIAGRAM_CACHE directory.`);
  }
  return receipt;
}
async function locate(lock) {
  const old = await legacy();
  if (old) { await ready(old, lock); return await realpath(old); }
  const { base, root } = locations(lock);
  if (!(await exists(root))) return undefined;
  await cacheDirectory(base);
  await ready(root, lock);
  const stamp = await optionalJson(join(root, 'bootstrap.json'));
  if (stamp?.payloadSha256 !== lock.sha256) throw new Error('RUNTIME_CACHE_CHANGED: cache provenance differs; inspect it rather than overwriting it.');
  return await realpath(root);
}
async function lockScope() {
  if (process.platform !== 'linux') return undefined;
  try {
    const bootId = (await readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();
    const namespace = await stat('/proc/self/ns/pid', { bigint: true });
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(bootId)) return undefined;
    return { bootId, pidNamespace: `${namespace.dev}:${namespace.ino}` };
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) return undefined;
    throw error;
  }
}
async function acquire(paths) {
  await cacheDirectory(dirname(paths.lock), { create: true });
  const owner = { pid: process.pid, host: hostname(), scope: await lockScope(), token: randomUUID() };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await mkdir(paths.lock, { mode: 0o700 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      try { await cacheDirectory(paths.lock, { privateRoot: true }); }
      catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      const message = `SETUP_IN_PROGRESS: ${paths.lock}. The owner is live or cannot be proven stale; do not remove its lock. For unknown host/process scope or incomplete ownership, obtain approval for a new CLOUD_DIAGRAM_CACHE directory instead.`;
      let previous;
      try { previous = await optionalJson(join(paths.lock, 'owner.json')); }
      catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        throw new Error(message);
      }
      let stale = false;
      if (previous?.host === owner.host && owner.scope &&
          previous.scope?.bootId === owner.scope.bootId && previous.scope?.pidNamespace === owner.scope.pidNamespace &&
          Number.isSafeInteger(previous.pid) && previous.pid > 0 &&
          /^[a-f0-9-]{36}$/.test(previous.token)) {
        try { process.kill(previous.pid, 0); }
        catch (error) { if (error.code === 'ESRCH') stale = true; else if (error.code !== 'EPERM') throw error; }
      }
      if (!stale) throw new Error(message);
      // Normal release retains the same nonempty tombstone so stale observers cannot move a new owner's lock.
      const recovered = join(paths.base, 'recovered-locks', `${paths.key}-${previous.token}`);
      await cacheDirectory(dirname(recovered), { create: true });
      try { await rename(paths.lock, recovered); }
      catch (error) {
        if (!['ENOENT', 'EEXIST', 'ENOTEMPTY'].includes(error.code) &&
            !(error.code === 'EPERM' && await exists(recovered))) throw error;
      }
      continue;
    }
    try { await writeFile(join(paths.lock, 'owner.json'), json(owner), { flag: 'wx', mode: 0o600 }); }
    catch (error) {
      throw new Error(`SETUP_LOCK_OWNER_WRITE: ${error.message}. Preserve ${paths.lock}; obtain approval for a new CLOUD_DIAGRAM_CACHE directory instead of removing an unidentified lock.`);
    }
    return owner;
  }
  throw new Error('SETUP_IN_PROGRESS: another preparer acquired the lock; retry after it completes.');
}
async function release(paths, owner) {
  await cacheDirectory(paths.lock, { privateRoot: true });
  const current = await optionalJson(join(paths.lock, 'owner.json'));
  if (current?.token !== owner.token) throw new Error('SETUP_LOCK_CHANGED: another owner holds the lock; it was preserved.');
  const recovered = join(paths.base, 'recovered-locks', `${paths.key}-${owner.token}`);
  await cacheDirectory(dirname(recovered), { create: true });
  await rename(paths.lock, recovered);
}
function plan(lock) {
  return {
    version: lock.version, runtime: locations(lock).root,
    dependencyPermission: 'Install the exact locked production dependencies with npm ci --omit=dev --ignore-scripts --no-audit --no-fund, using the existing approved registry/cache.',
    dependencies: lock.dependencies,
    iconPermission: 'Read the following official terms and obtain explicit acceptance before downloading/importing these pinned packs.',
    packs: lock.packs,
    effects: 'A new versioned tool cache is written with owner-only POSIX root permissions; unsafe existing parents are refused without permission changes. Windows ACL protection remains host-managed. npm also uses and may populate its configured package cache and logs outside that directory. No project link, PATH, client profile, client install, policy or user attachment is modified/executed.',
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
  await cacheDirectory(paths.base, { create: true });
  await cacheDirectory(dirname(paths.root), { create: true });
  await cacheDirectory(join(paths.base, 'preparation'), { create: true });
  const owner = await acquire(paths);
  const stage = join(paths.base, 'preparation', `${paths.key}-${randomUUID()}`);
  const source = join(stage, 'source'), output = join(stage, 'runtime');
  let published = false;
  try {
    const current = await locate(lock);
    if (current) return { ready: true, reused: true, root: current, version: lock.version };
    await mkdir(stage, { mode: 0o700 });
    await mkdir(source, { mode: 0o700 });
    for (const file of data.files) {
      await mkdir(dirname(join(source, file.path)), { recursive: true, mode: 0o700 });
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
    await cacheDirectory(dirname(paths.root));
    if (await exists(paths.root)) throw new Error('RUNTIME_CACHE_EXISTS: existing cache preserved; inspect it before retrying.');
    await rename(output, paths.root);
    published = true;
  } catch (error) {
    throw new Error(`${error.message}\nPreparation evidence retained at ${stage}. No incomplete runtime was activated.`);
  } finally {
    await release(paths, owner);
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
        // Match the engine's argument grammar, including repeated flags and --icons precedence.
        const { positionals, values } = parseArgs({ args, allowPositionals: true, strict: false, options: {
          out: { type: 'string' }, icons: { type: 'string' }, cache: { type: 'string' },
          pack: { type: 'string' }, archive: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean' }
        } });
        const importing = positionals[0] === 'icons' && positionals[1] === 'import';
        if (!values.help && (importing || (positionals[0] === 'generate' && values.out))) {
          const target = importing ? values.icons ?? values.cache : values.out;
          const message = importing ?
            'RUNTIME_CACHE_IMMUTABLE: import icons into an explicit --cache or --icons directory outside the shared prepared runtime.' :
            'RUNTIME_CACHE_IMMUTABLE: generate into an explicit --out directory outside the shared prepared runtime.';
          if (typeof target !== 'string' || !target) throw new Error(message);
          let parent = resolve(target);
          const missing = [];
          while (!(await exists(parent))) {
            const next = dirname(parent);
            if (next === parent) throw new Error(`RUNTIME_DESTINATION_PARENT: no existing parent for ${target}. Choose a writable local destination.`);
            missing.unshift(basename(parent));
            parent = next;
          }
          const inside = relative(root, join(await realpath(parent), ...missing));
          if (inside === '' || (!isAbsolute(inside) && !inside.startsWith(`..${sep}`) && inside !== '..')) throw new Error(message);
        }
        if (values.icons === '' || values.cache === '') throw new Error('ICON_CACHE_ARGUMENT: provide a nonempty directory or omit the option to use the prepared cache.');
        const defaults = [];
        if (['validate', 'generate'].includes(positionals[0]) && values.icons === undefined) defaults.push('--icons', values.cache ?? icons);
        if (positionals[0] === 'icons' && values.cache === undefined && values.icons === undefined) defaults.push('--cache', icons);
        const terminator = args.indexOf('--');
        args.splice(terminator < 0 ? args.length : terminator, 0, ...defaults);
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
