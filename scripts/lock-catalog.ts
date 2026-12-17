import { readFile, writeFile } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { unzipSync } from 'fflate';
import { catalog, packs, assertSafeSvg } from '../src/catalog.js';
import { ROOT, sha256, json } from '../src/paths.js';
import type { IconLock } from '../src/types.js';

const entries = await catalog();
const lock: IconLock = { version: 1, assets: {} };
for (const pack of await packs()) {
  const archive = await readFile(join(ROOT, '.cache', 'downloads', pack.archive));
  if (sha256(archive) !== pack.sha256) throw new Error(`PACK_HASH ${pack.id}`);
  const files = unzipSync(archive);
  for (const service of entries.filter(entry => entry.pack === pack.id)) {
    const matches = Object.keys(files).filter(name => basename(name) === service.file).sort();
    if (!matches.length) throw new Error(`ICON_UNMAPPED ${service.id}: ${service.file}`);
    const digests = new Set(matches.map(name => sha256(files[name])));
    if (digests.size !== 1) throw new Error(`ICON_AMBIGUOUS ${service.id}: choose an exact path, differing artwork shares this filename.`);
    const path = matches[0];
    assertSafeSvg(files[path], service.id);
    lock.assets[service.id] = { pack: pack.id, path, sha256: sha256(files[path]) };
  }
}
await writeFile(join(ROOT, 'catalog', 'icons.lock.json'), json(lock));
console.log(`Pinned ${Object.keys(lock.assets).length} original official assets; no artwork copied into the repository.`);
