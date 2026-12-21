import { constants } from 'node:fs';
import { copyFile, cp, mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { ROOT } from '../src/paths.js';

const destination = resolve(process.argv[2] ?? join(ROOT, 'evals', 'results'));
await mkdir(destination, { recursive: false });
for (const iteration of ['iteration-1', 'iteration-2']) {
  const source = join(ROOT, 'skills', 'azure-diagram-workspace', iteration);
  const target = join(destination, iteration);
  await mkdir(target);
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.json')) {
      await copyFile(join(source, entry.name), join(target, entry.name), constants.COPYFILE_EXCL);
    } else if (entry.isDirectory() && (/^eval-\d+-/.test(entry.name) || entry.name === 'skill-snapshot')) {
      await cp(join(source, entry.name), join(target, entry.name), {
        recursive: true, errorOnExist: true, force: false,
        filter: path => !/\.(?:png|svg|excalidraw|drawio)$/i.test(path)
      });
    }
  }
}
await copyFile(join(ROOT, 'output', 'independent-authoring-review.json'),
  join(destination, 'independent-authoring-review.json'), constants.COPYFILE_EXCL);
console.log(`Portable authoring evidence archived at ${destination}; runtime copies and diagram images are excluded.`);
