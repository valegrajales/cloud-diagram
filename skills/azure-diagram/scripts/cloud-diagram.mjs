#!/usr/bin/env node
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
async function optionalJson(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}
async function locate() {
  if (process.env.CLOUD_DIAGRAM_HOME) return resolve(process.env.CLOUD_DIAGRAM_HOME);
  const installed = await optionalJson(join(here, 'runtime.json'));
  if (installed) {
    if (typeof installed.root !== 'string') throw new Error('RUNTIME_LOCATOR_INVALID: reinstall the project skills.');
    return resolve(here, installed.root);
  }
  for (let directory = process.cwd(); ; directory = dirname(directory)) {
    const config = await optionalJson(join(directory, '.cloud-diagram', 'runtime.json'));
    if (config) {
      if (typeof config.root !== 'string') throw new Error('RUNTIME_LOCATOR_INVALID: inspect .cloud-diagram/runtime.json.');
      return resolve(directory, '.cloud-diagram', config.root);
    }
    if (directory === parse(directory).root) break;
  }
  return resolve(here, '..', '..', '..');
}
try {
  const root = await realpath(await locate());
  const receipt = await optionalJson(join(root, 'client-runtime.json'));
  if (receipt?.kind !== 'cloud-diagram-runtime' || receipt.ready !== true) {
    throw new Error(`RUNTIME_NOT_PREPARED: follow docs/installation-and-use.md; run node "${join(root, 'scripts', 'prepare-client.mjs')}" --out "<new-tool-directory>" --archives "<official-archives>".`);
  }
  if (receipt.platform !== process.platform || receipt.arch !== process.arch) {
    throw new Error('RUNTIME_PLATFORM: prepare the runtime on this operating system and architecture.');
  }
  const cli = join(root, 'dist', 'cli.js'), icons = join(root, '.cache', 'icons');
  await stat(cli);
  const args = process.argv.slice(2), [command] = args;
  if (command === 'paths') {
    process.stdout.write(JSON.stringify({
      root, cli, icons, schema: join(root, 'schemas', 'architecture.schema.json'),
      catalog: join(root, 'catalog', 'services.json'), guide: join(root, 'docs', 'installation-and-use.md'),
      version: receipt.version
    }, null, 2) + '\n');
  } else {
    if (['validate', 'generate'].includes(command) && !args.some(arg => arg === '--icons' || arg.startsWith('--icons='))) {
      args.push('--icons', icons);
    }
    if (command === 'icons' && !args.some(arg => ['--cache', '--icons'].includes(arg) || /^--(?:cache|icons)=/.test(arg))) {
      args.push('--cache', icons);
    }
    const child = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit', windowsHide: true });
    if (child.error) throw child.error;
    if (child.signal) throw new Error(`ENGINE_INTERRUPTED: ${child.signal}`);
    process.exitCode = child.status ?? 1;
  }
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
