import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const DEFAULT_ICONS = join(process.cwd(), '.cache', 'icons');
export const sha256 = (value: string | Uint8Array): string =>
  createHash('sha256').update(value).digest('hex');
export const readJson = async <T>(path: string): Promise<T> =>
  JSON.parse(await readFile(path, 'utf8')) as T;
export const ENGINE_ID = `cloud-diagram/${(await readJson<{ version: string }>(join(ROOT, 'package.json'))).version}`;
export const json = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';
export const escapeXml = (value: string): string => value.replace(/[<>&"']/g,
  char => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]!);
export const embeddedJson = (value: unknown): string =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
