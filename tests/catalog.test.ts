import { test } from 'node:test';
import assert from 'node:assert/strict';
import { link, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertSafeSvg, importIcons, loadIcons, writeIconOutput } from '../src/catalog.js';
import { ROOT, readJson } from '../src/paths.js';
import type { IconLock } from '../src/types.js';

test('active or remote SVGs cannot enter the local rendering pipeline', () => {
  for (const body of ['<script>alert(1)</script>', '<image href="https://invalid.example/icon.svg"/>',
    '<path onclick="alert(1)"/>', '<rect style="fill:url(https://invalid.example/a)"/>']) {
    assert.throws(() => assertSafeSvg(Buffer.from(`<svg viewBox="0 0 48 48">${body}</svg>`), 'test'), /ICON_ACTIVE/);
  }
  assert.doesNotThrow(() => assertSafeSvg(Buffer.from('<svg width="48" height="48"><path d="M0 0"/></svg>'), 'official-fabric-shape'));
});
test('missing official icons fail closed; altered cached artwork is never accepted', async () => {
  const cache = await mkdtemp(join(tmpdir(), 'cloud-diagram-icons-'));
  try {
    await assert.rejects(loadIcons(['azure.app-service'], cache), /ICON_MISSING/);
    await assert.rejects(loadIcons(['unknown.product'], cache), /ICON_UNMAPPED/);
    const lock = await readJson<IconLock>(join(ROOT, 'catalog', 'icons.lock.json'));
    await writeFile(join(cache, `${lock.assets['azure.app-service'].sha256}.svg`), '<svg/>');
    await assert.rejects(loadIcons(['azure.app-service'], cache), /ICON_HASH/);
    const archive = join(cache, 'not-official.zip');
    await writeFile(archive, 'not an official archive');
    await assert.rejects(importIcons('azure', archive, cache), /PACK_HASH/);
  } finally { await rm(cache, { recursive: true, force: true }); }
});

test('icon output replacement does not write through an existing file alias to a shared receipt', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'cloud-diagram-icon-output-'));
  try {
    const shared = join(directory, 'client-runtime.json'), cache = join(directory, 'external icons');
    await mkdir(cache);
    await writeFile(shared, 'original shared runtime receipt');
    const output = join(cache, 'azure.receipt.json');
    await link(shared, output);
    await writeIconOutput(output, 'new icon cache receipt');
    assert.equal(await readFile(shared, 'utf8'), 'original shared runtime receipt');
    assert.equal(await readFile(output, 'utf8'), 'new icon cache receipt');
    await writeIconOutput(output, 'next icon cache receipt');
    assert.equal(await readFile(shared, 'utf8'), 'original shared runtime receipt');
    assert.equal(await readFile(output, 'utf8'), 'next icon cache receipt');
    assert.deepEqual(await readdir(cache), ['azure.receipt.json']);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
