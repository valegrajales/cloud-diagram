import { spawnSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { ROOT, json, readJson, sha256 } from '../src/paths.js';
import { packs } from '../src/catalog.js';

const output = resolve(process.argv[2] ?? 'output\\package-reviewed-1');
const registryInstall = process.argv.includes('--registry-install');
await mkdir(output, { recursive: false });
const installation = join(output, 'installation'), icons = join(output, 'icons');
await mkdir(installation);
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this verification with npm run test:package.');
const runNpm = (args: string[], cwd: string): string => {
  const result = spawnSync(process.execPath, [npm, ...args], { cwd, encoding: 'utf8', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`npm ${args.join(' ')} failed:\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
};
const commands: object[] = [];
try {
  const packed = JSON.parse(runNpm(['pack', '--json', '--pack-destination', output], ROOT));
  const pack = Array.isArray(packed) ? packed[0] : Object.values(packed)[0];
  assert.ok(pack && typeof pack === 'object' && 'filename' in pack && 'files' in pack);
  const inventory = pack as { filename: string; files: { path: string }[] };
  assert.ok(inventory.files.every(file =>
    !/(^|\/)(?:node_modules|\.cache|output|azure-diagram-workspace)(?:\/|$)|\.(?:zip|drawio)$/i.test(file.path) &&
    (!file.path.endsWith('.svg') || file.path === 'examples/inspection-handoff/context.svg')));
  assert.ok(['dist/cli.js', 'plugin.json', 'schemas/architecture.schema.json', 'assets/OFL.txt', 'skills/azure-diagram/SKILL.md',
    'skills/azure-diagram-review/SKILL.md'].every(path => inventory.files.some(file => file.path === path)));
  await writeFile(join(output, 'package-contents.json'), json(pack));
  const archive = join(output, inventory.filename);
  await writeFile(join(installation, 'package.json'), json({ name: 'cloud-diagram-installation-check', version: '1.0.0', private: true }));
  const lockLog = runNpm(['install', archive, '--package-lock-only', '--omit-lockfile-registry-resolved', ...(!registryInstall ? ['--offline'] : []), '--omit=dev',
    '--ignore-scripts', '--no-audit', '--no-fund', '--before=2026-11-30'], installation);
  const installLog = lockLog + runNpm(['ci', ...(!registryInstall ? ['--offline'] : []), '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], installation);
  await writeFile(join(output, 'installation.log'), installLog);
  const cli = join(installation, 'node_modules', '@valegrajales', 'cloud-diagram', 'dist', 'cli.js');
  const guard = join(ROOT, 'scripts', 'offline-guard.cjs');
  const negativeLog = join(output, 'negative-network-control.json');
  const negative = spawnSync(process.execPath, ['--require', guard, '-e', "require('node:https').get('https://example.invalid')"],
    { encoding: 'utf8', windowsHide: true, env: { ...process.env, CLOUD_DIAGRAM_NETWORK_LOG: negativeLog } });
  assert.notEqual(negative.status, 0);
  assert.equal((await readJson<{ attempts: string[] }>(negativeLog)).attempts.length, 1);
  async function offline(args: string[]) {
    const log = join(output, `network-${commands.length + 1}.json`);
    const child = spawnSync(process.execPath, ['--require', guard, cli, ...args], { cwd: installation, encoding: 'utf8', windowsHide: true,
      env: { ...process.env, CLOUD_DIAGRAM_NETWORK_LOG: log } });
    if (child.error) throw child.error;
    if (child.status !== 0) throw new Error(`Installed offline CLI failed: ${args.join(' ')}\n${child.stderr}`);
    assert.deepEqual((await readJson<{ attempts: string[] }>(log)).attempts, []);
    const result = JSON.parse(child.stdout); commands.push({ args, result, externalNetworkAttempts: 0 }); return result;
  }
  for (const pack of await packs()) await offline(['icons', 'import', '--pack', pack.id, '--archive', join(ROOT, '.cache', 'downloads', pack.archive), '--cache', icons]);
  const status = await offline(['icons', 'status', '--cache', icons]);
  assert.equal(status.services.filter((entry: { ready: boolean }) => entry.ready).length, 45);
  const source = join(ROOT, 'examples', 'private-web-pilot', 'architecture.json'), delivery = join(output, 'delivery');
  await offline(['validate', source, '--icons', icons, '--json']);
  await offline(['generate', source, '--out', delivery, '--icons', icons, '--json']);
  await offline(['check', delivery, '--json']);
  await writeFile(join(output, 'package-results.json'), json({
    accepted: true, node: process.version, archive: inventory.filename, archiveSha256: sha256(await readFile(archive)),
    installation: registryInstall
      ? 'Fresh local tarball installation through the configured registry, scripts disabled, older release cutoff. Only installed product execution is tested offline.'
      : 'Fresh local tarball installation with cached npm dependencies, offline, scripts disabled, older release cutoff.',
    networkControl: 'https.get deliberately failed before network access; all installed product commands ran under the same TCP/HTTP/DNS/fetch guard.',
    commands, limitation: 'The Node API guard is an enforced test control, not an operating-system firewall or a security certification.'
  }));
  console.log(`Package installation and offline commands passed: ${join(output, 'package-results.json')}`);
} finally {
  await rm(installation, { recursive: true, force: true });
  await rm(icons, { recursive: true, force: true });
}
