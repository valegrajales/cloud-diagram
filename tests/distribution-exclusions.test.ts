import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { unzipSync } from 'fflate';
import { ROOT } from '../src/paths.js';

test('real npm, ZIP, runtime and skill inventories exclude drawings while installation checks still detect foreign files', async t => {
  const npm = process.env.npm_execpath;
  if (!npm) { t.skip('Run through npm test to verify the real npm pack inventory.'); return; }
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-drawing-exclusions-'));
  const root = join(directory, 'source'), unpacked = join(directory, 'unpacked');
  const { packageEntries, verifyBundle, verifyExecutableFiles } = await import(pathToFileURL(join(ROOT, 'scripts', 'local-package.mjs')).href);
  const run = (script: string, args: string[] = []) => {
    const result = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8', windowsHide: true });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout;
  };
  try {
    for (const entry of [...packageEntries, 'scripts/build-marketplace.mjs', 'scripts/skill-runtime.mjs']) {
      const target = join(root, entry);
      await mkdir(dirname(target), { recursive: true });
      await cp(join(ROOT, entry), target, { recursive: true });
    }
    // Reuse already installed tooling in this isolated copy; no installation or real profile changes.
    await symlink(join(ROOT, 'node_modules'), join(root, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
    const markers = ['examples/accidental.drawio', 'assets/nested/accidental.DrawIo',
      'skills/azure-diagram/resources/accidental.drawio', 'skills/azure-diagram-review/references/accidental.DRAWIO',
      'dist/accidental.drawio'];
    for (const marker of markers) {
      await mkdir(dirname(join(root, marker)), { recursive: true });
      await writeFile(join(root, marker), '<mxfile>ACCIDENTAL-DRAWIO-MARKER</mxfile>');
    }
    run(join(root, 'scripts', 'build-marketplace.mjs'));
    run(join(root, 'scripts', 'build-marketplace.mjs'), ['--check']);
    for (const skill of ['azure-diagram', 'azure-diagram-review']) {
      const payload = JSON.parse(await readFile(join(root, 'skills', skill, 'resources', 'runtime.json'), 'utf8')) as {
        files: { path: string; content: string }[];
      };
      assert.ok(payload.files.some(file => file.path === 'dist/render/drawio.js'));
      assert.ok(payload.files.every(file => !/\.drawio$/i.test(file.path)));
      assert.ok(payload.files.every(file => !Buffer.from(file.content, 'base64').includes(Buffer.from('ACCIDENTAL-DRAWIO-MARKER'))));
    }
    const catalog = JSON.parse(await readFile(join(root, 'skills', 'index.json'), 'utf8')) as { skills: { files: string[] }[] };
    assert.ok(catalog.skills.every(skill => skill.files.every(path => !/\.drawio$/i.test(path))));
    type Inventory = { files: { path: string }[] };
    const packed = JSON.parse(run(npm, ['pack', '--json', '--ignore-scripts', '--pack-destination', directory])) as
      Inventory[] | Record<string, Inventory>;
    const inventory = Array.isArray(packed) ? packed[0] : Object.values(packed)[0];
    assert.ok(inventory.files.some(file => file.path === 'dist/render/drawio.js'));
    assert.deepEqual(inventory.files.filter(file => /\.drawio$/i.test(file.path)), []);
    const archive = join(directory, 'local.zip');
    run(join(root, 'scripts', 'package-local.mjs'), ['--out', archive]);
    const contents = unzipSync(await readFile(archive));
    assert.ok(contents['dist/render/drawio.js']);
    assert.deepEqual(Object.keys(contents).filter(path => /\.drawio$/i.test(path)), []);
    for (const [path, bytes] of Object.entries(contents)) {
      await mkdir(dirname(join(unpacked, path)), { recursive: true });
      await writeFile(join(unpacked, path), bytes);
    }
    const manifest = JSON.parse(Buffer.from(contents['local-bundle.json']).toString('utf8'));
    await verifyBundle(unpacked, manifest);
    await writeFile(join(unpacked, 'assets', 'foreign.drawio'), '<mxfile/>');
    await assert.rejects(verifyBundle(unpacked, manifest), /BUNDLE_CONTENTS_CHANGED/);
    await writeFile(join(unpacked, 'dist', 'foreign.drawio'), '<mxfile/>');
    await assert.rejects(verifyExecutableFiles(unpacked, manifest.files), /RUNTIME_CODE_CHANGED/);
    t.diagnostic(`Verified ${markers.length} marker locations against npm (${inventory.files.length} files), ZIP (${Object.keys(contents).length} files), both runtimes and skill catalogs.`);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
