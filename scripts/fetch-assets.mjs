import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const packs = JSON.parse(await readFile(join(root, 'catalog', 'packs.json'), 'utf8'));
const directory = join(root, '.cache', 'downloads');
await mkdir(directory, { recursive: true });
for (const pack of packs) {
  const target = join(directory, pack.archive);
  try {
    const existing = await readFile(target);
    if (createHash('sha256').update(existing).digest('hex') === pack.sha256) {
      console.log(`${pack.id}: pinned archive already prepared`); continue;
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  console.log(`Download ${pack.url}\nTerms: ${pack.source}`);
  const response = await fetch(pack.url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`${pack.id}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== pack.sha256) {
    throw new Error(`${pack.id}: upstream archive changed. Nothing imported. Review a new catalog version; do not weaken the hash check.`);
  }
  const temp = `${target}.${process.pid}.${randomUUID()}.download`;
  await writeFile(temp, bytes, { flag: 'wx' });
  try { await rename(temp, target); }
  finally { await rm(temp, { force: true }); }
}
