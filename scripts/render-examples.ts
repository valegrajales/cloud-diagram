import { join, resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { ROOT, json } from '../src/paths.js';
import { generate } from '../src/delivery.js';
import { scenarios } from '../examples/scenarios.js';

const root = resolve(process.argv[2] ?? join(ROOT, 'output', `matrix-${Date.now()}`));
await mkdir(root, { recursive: false });
const results: { id: string; accepted: boolean; milliseconds: number; views?: number; error?: string }[] = [];
for (const build of scenarios) {
  const model = build(), start = performance.now();
  try {
    const receipt = await generate(join(ROOT, 'examples', model.id, 'architecture.json'), join(root, model.id), join(ROOT, '.cache', 'icons'));
    results.push({ id: model.id, accepted: true, milliseconds: performance.now() - start, views: receipt.views.length });
    console.log(`PASS ${model.id}: ${receipt.views.length} views`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    results.push({ id: model.id, accepted: false, milliseconds: performance.now() - start, error: message });
    console.error(`FAIL ${model.id}: ${message}`);
  }
}
await writeFile(join(root, 'matrix-results.json'), json({ root, results }));
console.log(`Evidence: ${join(root, 'matrix-results.json')}`);
if (results.some(result => !result.accepted)) process.exitCode = 1;
