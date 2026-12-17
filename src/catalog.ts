import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, join } from 'node:path';
import { unzipSync } from 'fflate';
import { ROOT, readJson, sha256, json } from './paths.js';
import type { Icon, IconLock, Pack, ServiceEntry } from './types.js';

export async function catalog(): Promise<ServiceEntry[]> {
  return readJson<ServiceEntry[]>(join(ROOT, 'catalog', 'services.json'));
}
export async function packs(): Promise<Pack[]> {
  return readJson<Pack[]>(join(ROOT, 'catalog', 'packs.json'));
}
export function resolveService(query: string, entries: ServiceEntry[]): ServiceEntry[] {
  const key = query.trim().toLocaleLowerCase('en');
  return entries.filter(entry => [entry.id, entry.name, ...entry.aliases]
    .some(name => name.toLocaleLowerCase('en') === key));
}
export function assertSafeSvg(bytes: Uint8Array, name: string): void {
  const svg = Buffer.from(bytes).toString('utf8');
  const intrinsic = /\bviewBox\s*=/i.test(svg) ||
    (/\bwidth=["']\d+(?:\.\d+)?(?:px)?["']/i.test(svg) && /\bheight=["']\d+(?:\.\d+)?(?:px)?["']/i.test(svg));
  if (!/<svg[\s>]/i.test(svg) || !intrinsic) {
    throw new Error(`ICON_SVG ${name}: expected an original SVG with intrinsic viewBox or dimensions.`);
  }
  if (/<(?:script|foreignObject|iframe|animate|set|audio|video)\b|\bon\w+\s*=|<!ENTITY/i.test(svg) ||
      /(?:href|src)\s*=\s*["']\s*(?!#|data:image\/)[^"']+/i.test(svg) ||
      /url\(\s*["']?(?!#|data:)[^)]/i.test(svg)) {
    throw new Error(`ICON_ACTIVE ${name}: active or external SVG content is not allowed.`);
  }
}
export function svgAspectRatio(bytes: Uint8Array): number {
  const text = Buffer.from(bytes).toString('utf8');
  const viewBox = text.match(/\bviewBox\s*=\s*["']\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)\s*["']/i);
  const width = viewBox ? Number(viewBox[1]) : Number(text.match(/\bwidth=["']([\d.]+)/i)?.[1]);
  const height = viewBox ? Number(viewBox[2]) : Number(text.match(/\bheight=["']([\d.]+)/i)?.[1]);
  if (!(width > 0) || !(height > 0)) throw new Error('ICON_DIMENSIONS: positive intrinsic dimensions are required.');
  return width / height;
}
export async function writeIconOutput(path: string, bytes: string | Uint8Array): Promise<void> {
  const temp = `${path}.${randomUUID()}.tmp`;
  await writeFile(temp, bytes, { flag: 'wx' });
  try { await rename(temp, path); }
  finally { await rm(temp, { force: true }); }
}
export async function importIcons(packId: string, archive: string, cache: string): Promise<number> {
  const pack = (await packs()).find(item => item.id === packId);
  if (!pack) throw new Error(`PACK_UNKNOWN ${packId}: choose ${(await packs()).map(p => p.id).join(', ')}.`);
  const bytes = await readFile(archive);
  if (sha256(bytes) !== pack.sha256) {
    throw new Error(`PACK_HASH ${archive}: bytes differ from ${pack.version}. Obtain the pinned official archive; review a catalog update instead of accepting changed artwork.`);
  }
  const lock = await readJson<IconLock>(join(ROOT, 'catalog', 'icons.lock.json'));
  const wanted = new Set(Object.values(lock.assets).filter(asset => asset.pack === packId).map(asset => asset.path));
  const files = unzipSync(bytes, { filter: entry => wanted.has(entry.name) });
  const verified: { digest: string; bytes: Buffer }[] = [];
  for (const [id, asset] of Object.entries(lock.assets).filter(([, value]) => value.pack === packId)) {
    const raw = files[asset.path];
    if (!raw || sha256(raw) !== asset.sha256) throw new Error(`ICON_HASH ${id}: archive entry ${asset.path} is missing or altered.`);
    assertSafeSvg(raw, id);
    verified.push({ digest: asset.sha256, bytes: Buffer.from(raw) });
  }
  await mkdir(cache, { recursive: true });
  for (const asset of verified) {
    await writeIconOutput(join(cache, `${asset.digest}.svg`), asset.bytes);
  }
  await writeIconOutput(join(cache, `${pack.id}.receipt.json`), json({
    pack: pack.id, version: pack.version, archiveSha256: pack.sha256,
    source: pack.source, catalogSha256: sha256(await readFile(join(ROOT, 'catalog', 'icons.lock.json'))),
    assets: Object.fromEntries(Object.entries(lock.assets).filter(([, a]) => a.pack === packId))
  }));
  return verified.length;
}
export async function loadIcons(ids: string[], cache: string): Promise<Map<string, Icon>> {
  const lock = await readJson<IconLock>(join(ROOT, 'catalog', 'icons.lock.json'));
  const result = new Map<string, Icon>();
  for (const id of [...new Set(ids)].sort()) {
    const asset = lock.assets[id];
    if (!asset) throw new Error(`ICON_UNMAPPED ${id}: add and verify an exact official catalog mapping before delivery.`);
    let bytes: Buffer;
    try { bytes = await readFile(join(cache, `${asset.sha256}.svg`)); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      throw new Error(`ICON_MISSING ${id}: import official pack "${asset.pack}" with cloud-diagram icons import --pack ${asset.pack} --archive <local.zip> --cache "${cache}".`);
    }
    if (sha256(bytes) !== asset.sha256) throw new Error(`ICON_HASH ${id}: cached ${basename(asset.path)} was altered. Reimport the pinned official archive.`);
    assertSafeSvg(bytes, id);
    result.set(id, { id, bytes, sha256: asset.sha256, aspectRatio: svgAspectRatio(bytes), dataUrl: `data:image/svg+xml;base64,${bytes.toString('base64')}` });
  }
  return result;
}
