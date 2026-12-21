import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalBytes, collectFiles, digest, isDrawing, json } from './local-package.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), check = process.argv.includes('--check');
const metadata = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const packageLock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
const files = await Promise.all((await collectFiles(root, 'cloud-diagram-runtime-bundle')).filter(path => !isDrawing(path)).map(async path => {
  const bytes = canonicalBytes(path, await readFile(join(root, path)));
  return { path, sha256: digest(bytes), content: bytes.toString('base64') };
}));
const runtime = json({ kind: 'cloud-diagram-runtime-payload', version: metadata.version, files });
const lock = json({
  kind: 'cloud-diagram-skill-runtime', version: metadata.version, sha256: digest(runtime),
  dependencies: Object.keys(packageLock.packages).filter(path => path && !packageLock.packages[path].dev).sort().map(path => {
    const { name, version, optional, devOptional, os, cpu, libc } = packageLock.packages[path];
    return { name: name ?? path.split('node_modules/').at(-1), version, path, optional, devOptional, os, cpu, libc };
  }),
  packs: JSON.parse(await readFile(join(root, 'catalog', 'packs.json'), 'utf8'))
});
const launcher = await readFile(join(root, 'scripts', 'skill-runtime.mjs'));
const author = join(root, 'skills', 'azure-diagram'), catalog = { skills: [] };
async function emit(path, bytes) {
  if (check) {
    if (!(await readFile(path)).equals(Buffer.from(bytes))) throw new Error(`MARKETPLACE_STALE: ${relative(root, path)}; run npm run marketplace:build.`);
  } else {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
}
async function paths(directory) {
  const result = [];
  async function visit(path) {
    for (const entry of (await readdir(path, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      if (entry.name === 'evals' || entry.name === 'runtime.json' && path.endsWith(`${sep}scripts`)) continue;
      if (entry.isSymbolicLink()) throw new Error(`MARKETPLACE_SYMLINK: ${join(path, entry.name)}`);
      if (entry.isDirectory()) await visit(join(path, entry.name));
      else if (entry.isFile() && !isDrawing(entry.name)) result.push(relative(directory, join(path, entry.name)).split(sep).join('/'));
    }
  }
  await visit(directory);
  return result.sort();
}
for (const name of ['azure-diagram', 'azure-diagram-review']) {
  const directory = join(root, 'skills', name);
  await emit(join(directory, 'scripts', 'cloud-diagram.mjs'), launcher);
  await emit(join(directory, 'resources', 'runtime.json'), runtime);
  await emit(join(directory, 'resources', 'runtime-lock.json'), lock);
  if (name !== 'azure-diagram') {
    for (const file of ['installation.md', 'model-contract.md', 'source-reconciliation.md']) {
      await emit(join(directory, 'references', file), await readFile(join(author, 'references', file)));
    }
  }
  catalog.skills.push({ name, version: metadata.version, files: await paths(directory) });
}
await emit(join(root, 'skills', 'index.json'), json(catalog));
if (!process.argv.includes('--quiet')) console.log(json({
  checked: check, version: metadata.version, runtimeSha256: digest(runtime), runtimeFiles: files.length,
  runtimeBytes: Buffer.byteLength(runtime), catalogs: catalog.skills.map(({ name, files }) => ({ name, files: files.length }))
}));
