import { copyFile, mkdir, readFile, realpath, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { collectFiles, digest, json, verifyBundle } from './local-package.mjs';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '..');
async function exists(path) {
  try { await stat(path); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
async function npmCli() {
  const candidates = [
    process.env.npm_execpath,
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    resolve(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')
  ];
  for (const directory of (process.env.PATH ?? '').split(delimiter)) {
    const command = join(directory, 'npm');
    if (await exists(command)) candidates.push(await realpath(command));
  }
  for (const path of candidates) if (path && path.endsWith('.js') && await exists(path)) return path;
  throw new Error('NPM_NOT_FOUND: run via npm run client:prepare -- <arguments>, with Node and npm installed.');
}
function run(args, cwd) {
  const child = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', windowsHide: true });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(`PREPARATION_COMMAND_FAILED (${child.status}): ${args[0]}\n${child.stdout}\n${child.stderr}`);
  return `${child.stdout}${child.stderr}`;
}
try {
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
  const npm = await npmCli();
  await mkdir(output);
  await writeFile(join(output, 'PREPARATION-INCOMPLETE.txt'), 'Preparation has not completed. This directory is not an accepted runtime.\n', { flag: 'wx' });
  for (const path of files) {
    const target = join(output, path);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(source, path), target);
  }
  const log = run([npm, 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', ...(values.offline ? ['--offline'] : [])], output);
  await writeFile(join(output, 'preparation-npm.log'), log, { flag: 'wx' });
  const cli = join(output, 'dist', 'cli.js'), icons = join(output, '.cache', 'icons');
  for (const pack of packs) {
    run([cli, 'icons', 'import', '--pack', pack.id, '--archive', join(archives, pack.archive), '--cache', icons], output);
  }
  const status = JSON.parse(run([cli, 'icons', 'status', '--cache', icons], output));
  await writeFile(join(output, 'client-runtime.json'), json({
    kind: 'cloud-diagram-runtime', ready: true, version: metadata.version,
    platform: process.platform, arch: process.arch, node: process.version,
    lockSha256: digest(await readFile(join(output, 'package-lock.json'))),
    importedServices: status.services.length, packs: packs.map(({ id, sha256 }) => ({ id, sha256 })),
    note: 'Local installation only; do not redistribute the imported icon cache as an icon library.'
  }), { flag: 'wx' });
  await unlink(join(output, 'PREPARATION-INCOMPLETE.txt'));
  console.log(json({ ready: true, root: output, services: status.services.length, version: metadata.version }));
} catch (error) {
  console.error(`${error.message}\nNo client profile was changed. A partial target, if created, is not ready; retain its diagnostics and use a new destination after correcting the cause.`);
  process.exitCode = 1;
}
