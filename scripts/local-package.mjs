import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';

export const packageEntries = [
  'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'package.json', 'package-lock.json', '.npmrc', 'plugin.json',
  '.github/plugin/marketplace.json', 'dist', 'schemas', 'catalog', 'assets',
  'skills/azure-diagram', 'skills/azure-diagram-review', 'skills/index.json', 'examples',
  'docs/installation-and-use.md', 'docs/ai-workflow-evaluation.md',
  'scripts/local-package.mjs', 'scripts/package-local.mjs', 'scripts/fetch-assets.mjs',
  'scripts/prepare-client.mjs', 'scripts/install-client.mjs'
];
export const runtimeEntries = [
  'LICENSE', 'THIRD_PARTY_NOTICES.md', 'package.json', 'package-lock.json', '.npmrc',
  'dist', 'schemas', 'catalog', 'assets',
  'scripts/local-package.mjs', 'scripts/prepare-client.mjs', 'scripts/fetch-assets.mjs'
];
function entries(kind) {
  if (kind === 'cloud-diagram-local-bundle') return packageEntries;
  if (kind === 'cloud-diagram-runtime-bundle') return runtimeEntries;
  throw new Error('BUNDLE_MANIFEST_INVALID: use an intact trusted bundle.');
}
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const json = value => JSON.stringify(value, null, 2) + '\n';
export async function collectFiles(root, kind = 'cloud-diagram-local-bundle') {
  const files = [];
  async function visit(path) {
    const info = await lstat(path);
    if (info.isSymbolicLink()) throw new Error(`PACKAGE_SYMLINK: refusing ${path}`);
    if (info.isDirectory()) {
      for (const name of (await readdir(path)).sort()) await visit(join(path, name));
    } else if (info.isFile()) files.push(relative(root, path).split(sep).join('/'));
    else throw new Error(`PACKAGE_FILE_TYPE: ${path}`);
  }
  for (const entry of entries(kind)) await visit(resolve(root, entry));
  return files.sort();
}
export async function verifyBundle(root, bundle) {
  if (!Array.isArray(bundle.files)) {
    throw new Error('BUNDLE_MANIFEST_INVALID: use an intact locally built bundle.');
  }
  const actual = await collectFiles(root, bundle.kind);
  if (JSON.stringify(actual) !== JSON.stringify(bundle.files.map(file => file.path))) {
    throw new Error('BUNDLE_CONTENTS_CHANGED: extract a fresh trusted bundle.');
  }
  for (const file of bundle.files) {
    if (digest(await readFile(join(root, file.path))) !== file.sha256) {
      throw new Error(`BUNDLE_HASH_MISMATCH: ${file.path}`);
    }
  }
}
