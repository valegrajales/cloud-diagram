import { access, lstat, mkdir, readFile, realpath, stat, unlink, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { canonicalBytes, collectFiles, digest, json, preparedAssets, runtimeLibc, verifyBundle } from './local-package.mjs';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '..');
async function exists(path) {
  try { await stat(path); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
async function preparationParent(path) {
  for (;;) {
    const entry = await lstat(path);
    // POSIX mode/owner checks are not a Windows ACL isolation guarantee.
    const uid = process.platform === 'win32' ? undefined : process.geteuid();
    const parent = dirname(path);
    if (uid !== undefined && entry.isSymbolicLink() && entry.uid === 0 && parent !== path) {
      const container = await stat(parent);
      if (container.uid === 0 && (container.mode & 0o022) === 0) {
        await preparationParent(await realpath(path));
        path = parent;
        continue;
      }
    }
    if (!entry.isDirectory() || entry.isSymbolicLink() ||
        uid !== undefined && (entry.uid !== uid && entry.uid !== 0 ||
          (entry.mode & 0o022) !== 0 && (entry.mode & 0o1000) === 0)) {
      throw new Error(`PREPARATION_PARENT_UNSAFE: ${path}; choose an approved user-owned output with protected parents. Existing permissions and contents were not changed.`);
    }
    if (parent === path) return;
    path = parent;
  }
}
export async function npmCommand(args, { env = process.env, node = process.execPath, platform = process.platform } = {}) {
  const isNpm = path => /^(?:npm|npm-cli)(?:\.(?:[cm]?js|exe|com|cmd|bat|ps1))?$/i.test(basename(path));
  const candidates = [
    env.npm_execpath && isNpm(env.npm_execpath) ? env.npm_execpath : undefined,
    join(dirname(node), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    resolve(dirname(node), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')
  ];
  for (const entry of (env.PATH ?? '').split(delimiter)) {
    const directory = entry.replace(/^"(.*)"$/, '$1');
    if (!isAbsolute(directory)) continue;
    for (const name of platform === 'win32' ? ['npm.exe', 'npm.com', 'npm.cmd', 'npm.bat', 'npm.ps1', 'npm'] : ['npm']) {
      candidates.push(join(directory, name));
    }
  }
  for (const candidate of candidates) {
    if (!candidate) continue;
    let path;
    try {
      if (!(await stat(candidate)).isFile()) continue;
      path = await realpath(candidate);
      if (candidate === env.npm_execpath && !isNpm(path)) continue;
      if (platform !== 'win32' && !/\.[cm]?js$/i.test(path)) await access(path, constants.X_OK);
    } catch (error) {
      if (['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) continue;
      throw error;
    }
    if (/\.[cm]?js$/i.test(path)) return { file: node, args: [path, ...args] };
    if (platform === 'win32') {
      if (/\.(cmd|bat)$/i.test(path)) {
        if ([candidate, path].some(value => /["%\r\n]/.test(value)) || args.some(arg => !/^[a-zA-Z0-9._=-]+$/.test(arg))) {
          throw new Error('NPM_SHIM_ARGUMENT: use an approved npm shim path without quotes, percent signs or newlines.');
        }
        return {
          file: env.ComSpec || env.COMSPEC || 'cmd.exe',
          args: ['/d', '/s', '/c', `""${candidate}" ${args.join(' ')}"`],
          windowsVerbatimArguments: true
        };
      }
      if (/\.ps1$/i.test(path)) return {
        file: join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
        args: ['-NoProfile', '-NonInteractive', '-File', candidate, ...args]
      };
      if (/\.(exe|com)$/i.test(path)) return { file: candidate, args };
    } else return { file: candidate, args };
  }
  throw new Error('NPM_NOT_FOUND: install Node and npm through the approved OS channel, or run npm run client:prepare -- <arguments>.');
}
export function run(file, args, cwd, options = {}) {
  const child = spawnSync(file, args, { cwd, encoding: 'utf8', windowsHide: true, ...options });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(`PREPARATION_COMMAND_FAILED (${child.status}): ${file}\n${child.stdout}\n${child.stderr}`);
  if (child.stderr) process.stderr.write(child.stderr);
  return { stdout: child.stdout, stderr: child.stderr };
}
async function main() {
  const { values } = parseArgs({
    strict: true, options: { out: { type: 'string' }, archives: { type: 'string' }, offline: { type: 'boolean' } }
  });
  if (!values.out || !values.archives) {
    throw new Error('ARGUMENT_REQUIRED: --out <new-tool-directory> --archives <official-zip-directory> [--offline]. See docs/installation-and-use.md.');
  }
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || major === 22 && minor < 12) throw new Error('NODE_VERSION: Node >=22.12 is required.');
  const output = resolve(values.out), archives = resolve(values.archives);
  if (await exists(output)) throw new Error('OUTPUT_EXISTS: choose a new tool directory; existing installations are never overwritten.');
  await preparationParent(dirname(output));
  const manifestPath = join(source, 'local-bundle.json');
  const bundle = await exists(manifestPath) ? JSON.parse(await readFile(manifestPath, 'utf8')) : undefined;
  const files = await collectFiles(source, bundle?.kind);
  if (bundle) await verifyBundle(source, bundle);
  const metadata = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'));
  const packs = JSON.parse(await readFile(join(source, 'catalog', 'packs.json'), 'utf8'));
  for (const pack of packs) {
    const archive = join(archives, pack.archive);
    if (digest(await readFile(archive)) !== pack.sha256) throw new Error(`ICON_ARCHIVE_MISMATCH: ${pack.id}; review catalog/packs.json and use the exact approved archive.`);
  }
  const npm = await npmCommand(['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', ...(values.offline ? ['--offline'] : [])]);
  await mkdir(output, { mode: 0o700 });
  await writeFile(join(output, 'PREPARATION-INCOMPLETE.txt'), 'Preparation has not completed. This directory is not an accepted runtime.\n', { flag: 'wx' });
  for (const path of files) {
    const target = join(output, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, canonicalBytes(path, await readFile(join(source, path))), { flag: 'wx' });
  }
  const log = run(npm.file, npm.args, output, { windowsVerbatimArguments: npm.windowsVerbatimArguments });
  await writeFile(join(output, 'preparation-npm.log'), `${log.stdout}${log.stderr}`, { flag: 'wx' });
  const cli = join(output, 'dist', 'cli.js'), icons = join(output, '.cache', 'icons');
  for (const pack of packs) {
    run(process.execPath, [cli, 'icons', 'import', '--pack', pack.id, '--archive', join(archives, pack.archive), '--cache', icons], output);
  }
  const status = JSON.parse(run(process.execPath, [cli, 'icons', 'status', '--cache', icons], output).stdout);
  await writeFile(join(output, 'client-runtime.json'), json({
    kind: 'cloud-diagram-runtime', ready: true, version: metadata.version,
    platform: process.platform, arch: process.arch, libc: runtimeLibc(), node: process.version,
    lockSha256: digest(await readFile(join(output, 'package-lock.json'))),
    assets: await preparedAssets(output),
    importedServices: status.services.length, packs: packs.map(({ id, sha256 }) => ({ id, sha256 })),
    note: 'Local installation only; do not redistribute the imported icon cache as an icon library.'
  }), { flag: 'wx' });
  await unlink(join(output, 'PREPARATION-INCOMPLETE.txt'));
  console.log(json({ ready: true, root: output, services: status.services.length, version: metadata.version }));
}
if (process.argv[1] && await realpath(process.argv[1]) === await realpath(fileURLToPath(import.meta.url))) {
  try { await main(); }
  catch (error) {
    console.error(`${error.message}\nNo client profile was changed. A partial target, if created, is not ready; retain its diagnostics and use a new destination after correcting the cause.`);
    process.exitCode = 1;
  }
}
