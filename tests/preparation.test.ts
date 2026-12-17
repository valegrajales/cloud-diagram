import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
