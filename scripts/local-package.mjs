import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, readlink, realpath, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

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
  if (kind === 'cloud-diagram-prepared-assets') return ['node_modules', '.cache/icons'];
  if (kind === 'cloud-diagram-executable-files') return ['dist', 'scripts'];
  throw new Error('BUNDLE_MANIFEST_INVALID: use an intact trusted bundle.');
}
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const isDrawing = path => /\.drawio$/i.test(path);
export const json = value => JSON.stringify(value, null, 2) + '\n';
export const canonicalBytes = (path, bytes) =>
  path.endsWith('.ttf') ? bytes : Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'));
export function runtimeLibc() {
  return process.platform === 'linux' ? (process.report.getReport().header.glibcVersionRuntime ? 'glibc' : 'musl') : undefined;
}
export async function collectFiles(root, kind = 'cloud-diagram-local-bundle') {
  const files = [];
  async function visit(path) {
    const info = await lstat(path);
    if (info.isSymbolicLink()) {
      // npm bin links may target only files in the inventoried module tree.
      if (kind !== 'cloud-diagram-prepared-assets' || basename(dirname(path)) !== '.bin' ||
          basename(dirname(dirname(path))) !== 'node_modules') {
        throw new Error(`PACKAGE_SYMLINK: refusing ${path}`);
      }
      const target = await realpath(path), outside = relative(await realpath(join(root, 'node_modules')), target);
      if (outside.startsWith(`..${sep}`) ||
          isAbsolute(outside) || !(await stat(target)).isFile()) {
        throw new Error(`PACKAGE_SYMLINK: refusing ${path}`);
      }
      files.push(relative(root, path).split(sep).join('/'));
    } else if (info.isDirectory()) {
      for (const name of (await readdir(path)).sort()) await visit(join(path, name));
    } else if (info.isFile()) files.push(relative(root, path).split(sep).join('/'));
    else throw new Error(`PACKAGE_FILE_TYPE: ${path}`);
  }
  for (const entry of entries(kind)) await visit(resolve(root, entry));
  return files.sort();
}
export async function preparedAssets(root) {
  const files = await collectFiles(root, 'cloud-diagram-prepared-assets');
  const result = [];
  for (let offset = 0; offset < files.length; offset += 32) {
    result.push(...await Promise.all(files.slice(offset, offset + 32).map(async path => {
      const file = join(root, path), info = await lstat(file);
      return {
        path, sha256: digest(await readFile(file)),
        ...(info.isSymbolicLink() ? { linkTarget: await readlink(file) } : {})
      };
    })));
  }
  return result;
}
export async function verifyExecutableFiles(root, files) {
  const actual = await collectFiles(root, 'cloud-diagram-executable-files');
  const dist = paths => paths.filter(path => path.startsWith('dist/')).sort();
  if (actual.some(path => path.split('/').slice(1, -1).includes('node_modules')) ||
      JSON.stringify(dist(actual)) !== JSON.stringify(dist(files.map(file => file.path)))) {
    throw new Error('RUNTIME_CODE_CHANGED: unexpected compiler output or a nested dependency shadow; preserve this installation.');
  }
}
export async function verifyPreparedAssets(root, receipt) {
  if (!Array.isArray(receipt.assets) || !receipt.assets.length) {
    throw new Error('RUNTIME_ASSETS_UNVERIFIED: prepare a fresh cache; do not retrofit a receipt onto an older installation.');
  }
  const actual = await preparedAssets(root);
  if (JSON.stringify(actual) !== JSON.stringify(receipt.assets)) {
    throw new Error('RUNTIME_ASSETS_CHANGED: dependencies or icon assets differ from their approved preparation.');
  }
  const metadata = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  for (const [name, version] of Object.entries(metadata.dependencies ?? {})) {
    const installed = JSON.parse(await readFile(join(root, 'node_modules', name, 'package.json'), 'utf8'));
    if (installed.version !== version) throw new Error(`RUNTIME_DEPENDENCY_CHANGED: ${name}; expected ${version}.`);
  }
  if (receipt.lockSha256 !== digest(await readFile(join(root, 'package-lock.json')))) {
    throw new Error('RUNTIME_LOCK_CHANGED: preserve this installation and prepare a fresh cache.');
  }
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
