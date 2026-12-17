import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const packs = JSON.parse(await readFile(join(root, 'catalog', 'packs.json'), 'utf8'));
const { values } = parseArgs({
  strict: true, options: { 'accept-terms': { type: 'boolean' }, help: { type: 'boolean' } }
});
if (values.help || !values['accept-terms']) {
  const command = `node ${join('scripts', 'fetch-assets.mjs')}`;
  console.log(`Official icon archives are not bundled. Review each source and its terms before opting in.\n\n${
    packs.map(pack => `${pack.id} (${pack.version ?? pack.archive})\nArchive: ${pack.url}\nTerms: ${pack.source}`).join('\n\n')
  }\n\nUsage: ${command} --help\n       ${command} --accept-terms\n\nDownloads go to this tool's .cache/downloads and must match catalog/packs.json.`);
  if (!values.help) {
    console.error('TERMS_ACKNOWLEDGEMENT_REQUIRED: no download requested. Read the linked terms, then rerun with --accept-terms only if you accept them.');
    process.exitCode = 1;
  }
} else {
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
}
