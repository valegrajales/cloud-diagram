import { zipSync } from 'fflate';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { collectFiles, digest, isDrawing, json } from './local-package.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
try {
  const { values } = parseArgs({ options: { out: { type: 'string' } }, strict: true });
  if (!values.out) throw new Error('ARGUMENT_REQUIRED: --out <new-local-bundle.zip>; build first with npm run build.');
  const output = resolve(values.out), files = (await collectFiles(root)).filter(path => !isDrawing(path)), contents = {}, manifest = [];
  for (const path of files) {
    const bytes = await readFile(resolve(root, path));
    contents[path] = bytes;
    manifest.push({ path, sha256: digest(bytes) });
  }
  const metadata = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
  contents['local-bundle.json'] = Buffer.from(json({ kind: 'cloud-diagram-local-bundle', version: metadata.version, files: manifest }));
  const bytes = zipSync(contents, { level: 6 });
  await writeFile(output, bytes, { flag: 'wx' });
  await writeFile(`${output}.sha256`, `${digest(bytes)}  ${output.split(/[\\/]/).at(-1)}\n`, { flag: 'wx' });
  console.log(json({ bundle: output, sha256: digest(bytes), files: files.length, iconsIncluded: false, dependenciesIncluded: false }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
