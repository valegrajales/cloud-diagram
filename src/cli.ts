#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { resolve, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { catalog, packs, importIcons, loadIcons, resolveService } from './catalog.js';
import { DEFAULT_ICONS, json, readJson } from './paths.js';
import { assertArchitecture, ValidationError, validate } from './validate.js';
import { generate, check } from './delivery.js';
import type { Architecture } from './types.js';

const help = `cloud-diagram (local; no inference, cloud or network calls)

  validate architecture.json [--icons <cache>] [--json]
  generate architecture.json --out <new-directory> [--icons <cache>] [--json]
  check <delivery-directory> [--json]
  icons import --pack <id> --archive <local.zip> [--cache <cache>]
  icons status [--cache <cache>]
  catalog find <exact-product-or-alias>
  catalog list
  diff <before.json> <after.json>

Default icon cache: .cache/icons in the working directory.
Use canonical catalog IDs in architecture.json. Missing facts or icons block delivery.
Every generate destination must be new; never overwrite a retouched copy.
`;
async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true, strict: true,
    options: {
      out: { type: 'string' }, icons: { type: 'string' }, cache: { type: 'string' },
      pack: { type: 'string' }, archive: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean' }
    }
  });
  const [command, arg, ...rest] = positionals;
  const output = (value: unknown): void => { process.stdout.write(json(value)); };
  const requireArg = (value: string | undefined, name: string): string => {
    if (!value) throw new Error(`ARGUMENT_REQUIRED ${name}\n${help}`);
    return value;
  };
  const cache = resolve(values.icons ?? values.cache ?? DEFAULT_ICONS);
  if (!command || values.help || command === 'help') { console.log(help); return; }
  if (command === 'validate') {
    const file = requireArg(arg, 'architecture.json'), model = await readJson<unknown>(file);
    const diagnostics = await validate(model);
    if (diagnostics.length) throw new ValidationError(diagnostics);
    if (values.icons) await loadIcons((model as Architecture).components.flatMap(n => n.service ? [n.service] : []), cache);
    output({ valid: true, iconCheck: !!values.icons, source: file }); return;
  }
  if (command === 'generate') {
    const manifest = await generate(requireArg(arg, 'architecture.json'), requireArg(values.out, '--out <new-directory>'), cache);
    output({ accepted: true, directory: resolve(values.out!), modelSha256: manifest.modelSha256, views: manifest.views.length }); return;
  }
  if (command === 'check') { output({ accepted: true, ...await check(requireArg(arg, 'delivery-directory')) }); return; }
  if (command === 'icons' && arg === 'import') {
    const count = await importIcons(requireArg(values.pack, '--pack'), requireArg(values.archive, '--archive'), cache);
    output({ imported: count, cache }); return;
  }
  if (command === 'icons' && arg === 'status') {
    const entries = await catalog(), status: { id: string; ready: boolean; message?: string }[] = [];
    for (const entry of entries) {
      try { await loadIcons([entry.id], cache); status.push({ id: entry.id, ready: true }); }
      catch (error) { status.push({ id: entry.id, ready: false, message: error instanceof Error ? error.message : String(error) }); }
    }
    output({ cache, packs: await packs(), services: status });
    if (status.some(item => !item.ready)) process.exitCode = 1;
    return;
  }
  if (command === 'catalog' && (arg === 'list' || arg === 'find')) {
    const entries = await catalog();
    const matches = arg === 'list' ? entries : resolveService(requireArg(rest.join(' '), 'exact-product'), entries);
    output(matches);
    if (!matches.length) throw new Error('SERVICE_UNKNOWN: no exact official mapping. Confirm the product; a generic database or Foundry name may be ambiguous.');
    if (arg === 'find' && matches.length > 1) throw new Error(`SERVICE_AMBIGUOUS: choose ${matches.map(item => item.id).join(', ')}.`);
    return;
  }
  if (command === 'diff') {
    const before = await assertArchitecture(await readJson(requireArg(arg, 'before.json')));
    const after = await assertArchitecture(await readJson(requireArg(rest[0], 'after.json')));
    const changes: Record<string, unknown> = {};
    for (const field of ['owners', 'components', 'boundaries', 'relationships', 'flows', 'views', 'decisions', 'evidence'] as const) {
      const a = new Map(before[field].map(item => [item.id, item])), b = new Map(after[field].map(item => [item.id, item]));
      changes[field] = {
        added: [...b.keys()].filter(id => !a.has(id)), removed: [...a.keys()].filter(id => !b.has(id)),
        changed: [...b.keys()].filter(id => a.has(id) && JSON.stringify(a.get(id)) !== JSON.stringify(b.get(id)))
      };
    }
    changes.metadata = Object.fromEntries((['id', 'title', 'purpose', 'revision', 'date', 'status', 'scope'] as const)
      .filter(field => JSON.stringify(before[field]) !== JSON.stringify(after[field]))
      .map(field => [field, { before: before[field], after: after[field] }]));
    output(changes); return;
  }
  throw new Error(`COMMAND_UNKNOWN ${positionals.join(' ')}\n${help}`);
}
main().catch(error => {
  const jsonMode = process.argv.includes('--json');
  if (error instanceof ValidationError && jsonMode) process.stderr.write(json({ accepted: false, diagnostics: error.diagnostics }));
  else process.stderr.write(jsonMode ? json({ accepted: false, error: error instanceof Error ? error.message : String(error) }) :
    `${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
