import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertSafeSvg, importIcons, loadIcons } from '../src/catalog.js';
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
