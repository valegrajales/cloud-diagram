import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { scenarios } from '../examples/scenarios.js';
import { ROOT, json, readJson } from '../src/paths.js';

const source = resolve(process.argv[2] ?? 'output\\matrix-reviewed-1');
const output = resolve(process.argv[3] ?? 'output\\browser-reviewed-1');
await mkdir(output, { recursive: false });
const results: object[] = [];
for (const build of scenarios) {
  const { id } = build(), evidence = join(output, id);
  const child = spawnSync(process.execPath, ['--import', 'tsx', join(ROOT, 'scripts', 'browser-check.ts'), join(source, id), evidence],
    { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  if (child.error) throw child.error;
  const report = await readJson<{ results: object[]; failures: string[] }>(join(evidence, 'browser-results.json'));
  results.push({ id, accepted: child.status === 0, ...report });
  console.log(`${child.status === 0 ? 'PASS' : 'FAIL'} ${id}`);
  if (child.status !== 0) console.error(child.stderr);
}
await writeFile(join(output, 'browser-matrix-results.json'), json({ source, viewports: ['1440x900', '1600x1000', '1920x1080', '390x844'], results }));
if (results.some(result => 'accepted' in result && !result.accepted)) process.exitCode = 1;
