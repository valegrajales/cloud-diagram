import { cp, lstat, mkdir, open, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { json, runtimeLibc } from './local-package.mjs';

const root = await realpath(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
async function info(path) {
  try { return await lstat(path); }
  catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}
try {
  const { values } = parseArgs({ strict: true, options: { project: { type: 'string' }, client: { type: 'string' } } });
  if (!values.project || !['copilot', 'opencode', 'all', 'marketplace'].includes(values.client)) {
    throw new Error('ARGUMENT_REQUIRED: --project <existing-project> --client copilot|opencode|all|marketplace.');
  }
  const receiptPath = join(root, 'client-runtime.json');
  const receipt = await info(receiptPath) ? JSON.parse(await readFile(receiptPath, 'utf8')) : undefined;
  if (receipt) {
    if (receipt.kind !== 'cloud-diagram-runtime' || !receipt.ready) throw new Error('RUNTIME_NOT_PREPARED: prepare-client.mjs must succeed first.');
    if (receipt.platform !== process.platform || receipt.arch !== process.arch || receipt.libc !== runtimeLibc()) {
      throw new Error('RUNTIME_PLATFORM: prepare the runtime on this operating system, architecture and Linux libc.');
    }
  } else if (values.client === 'marketplace' || !(await info(join(root, 'skills', 'azure-diagram', 'resources', 'runtime-lock.json')))?.isFile()) {
    throw new Error('RUNTIME_NOT_PREPARED: marketplace installs need no project link; native source installs require the complete versioned skills.');
  }
  const project = await realpath(resolve(values.project));
  if (!(await info(project))?.isDirectory()) throw new Error('PROJECT_NOT_DIRECTORY: choose the consumer project, not a file.');
  const clients = values.client === 'all' ? ['copilot', 'opencode'] : values.client === 'marketplace' ? [] : [values.client];
  const targets = clients.flatMap(client => ['azure-diagram', 'azure-diagram-review'].map(name =>
    ({ name, path: join(project, client === 'copilot' ? '.github' : '.opencode', 'skills', name) })));
  const configuration = join(project, '.cloud-diagram'), locator = join(configuration, 'runtime.json');
  for (const directory of [configuration, ...clients.map(client => join(project, client === 'copilot' ? '.github' : '.opencode')),
    ...clients.map(client => join(project, client === 'copilot' ? '.github' : '.opencode', 'skills'))]) {
    const entry = await info(directory);
    if (entry && (!entry.isDirectory() || entry.isSymbolicLink())) throw new Error(`INSTALL_PARENT_UNSAFE: ${directory}`);
  }
  for (const target of targets) if (await info(target.path)) throw new Error(`SKILL_EXISTS: ${target.path}; nothing overwritten. Use a fresh project or review an explicit manual migration.`);
  const existing = await info(locator);
  if (existing) {
    if (existing.isSymbolicLink() || !existing.isFile()) throw new Error(`RUNTIME_LOCATOR_UNSAFE: ${locator}`);
    const current = JSON.parse(await readFile(locator, 'utf8'));
    if (current.root !== root) throw new Error('RUNTIME_EXISTS: project points to another installation; review a migration instead of overwriting it.');
  }
  const created = [];
  try {
    for (const target of targets) {
      await mkdir(dirname(target.path), { recursive: true });
      await mkdir(target.path);
      created.push({ path: target.path, recursive: true });
      for (const name of await readdir(join(root, 'skills', target.name))) {
        await cp(join(root, 'skills', target.name, name), join(target.path, name), { recursive: true, force: false, errorOnExist: true });
      }
      if (receipt) {
        await writeFile(join(target.path, 'scripts', 'runtime.json'), json({ root }), { flag: 'wx' });
      }
    }
    if (receipt) {
      await mkdir(configuration, { recursive: true });
      if (!existing) {
        const file = await open(locator, 'wx');
        created.push({ path: locator, recursive: false });
        try { await file.writeFile(json({ root })); }
        finally { await file.close(); }
      }
    }
  } catch (error) {
    const failures = [];
    for (const entry of created.reverse()) {
      try { await rm(entry.path, { recursive: entry.recursive }); }
      catch (cleanup) { failures.push(`${entry.path}: ${cleanup.message}`); }
    }
    if (failures.length) throw new Error(`${error.message}\nINSTALL_ROLLBACK_FAILED: ${failures.join('; ')}; inspect only these invocation-created paths before retrying.`);
    throw error;
  }
  console.log(json({
    installed: true, client: values.client, project, runtime: receipt ? root : 'consented first-use cache', skills: targets.map(target => target.path),
    note: 'Only this project was changed. Restart the client/new session to discover skills. No global profile, permissions or policies changed. External plugins do not trust project runtime locators; selecting a legacy runtime requires an independently approved CLOUD_DIAGRAM_HOME.'
  }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
