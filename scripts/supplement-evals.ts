import { constants } from 'node:fs';
import { copyFile, cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ROOT, json, readJson, sha256 } from '../src/paths.js';

const original = join(ROOT, 'skills', 'azure-diagram-workspace', 'iteration-2');
const workspace = join(ROOT, 'skills', 'azure-diagram-workspace', 'iteration-2-complete');
const supplement = join(ROOT, 'output', 't9-supplement');
const reused = ['eval-4-mainframe', 'eval-11-event-driven-research'];
interface Expectation { text: string; passed: boolean; evidence: string }
interface Score { passed: number; failed: number; total: number; pass_rate: number }
interface EvaluationRun { eval_id: number; configuration: string; result: Score; expectations: Expectation[] }
interface RenderReceipt {
  eval_id: number; eval_name: string; arm: string; status: string; exactSourceCopy?: boolean;
  sourceSha256?: string; directory?: string; views?: number; previousPreviewMatches?: boolean;
  commands?: { command: string; exitCode: number | null; stdout: string; externalNetworkAttempts: string[] }[];
}
const preserved = [
  'skills\\azure-diagram-workspace\\iteration-1',
  'skills\\azure-diagram-workspace\\iteration-2',
  'evals\\results\\iteration-1',
  'evals\\results\\iteration-2',
  'output\\skill-review-iteration-1.html',
  'output\\skill-review-iteration-2.html',
  'scripts\\grade-evals.ts',
  'evals\\evals.json',
  'examples',
  'src',
  'dist',
  'schemas',
  'catalog',
  'assets',
  'skills\\azure-diagram',
  'skills\\azure-diagram-review'
];

async function hashes(path: string): Promise<Record<string, string>> {
  if ((await stat(path)).isFile()) return { [relative(ROOT, path)]: sha256(await readFile(path)) };
  const result: Record<string, string> = {};
  for (const entry of (await readdir(path, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isSymbolicLink()) throw new Error(`Unexpected symbolic link in preserved evidence: ${join(path, entry.name)}`);
    Object.assign(result, await hashes(join(path, entry.name)));
  }
  return result;
}

if (process.argv[2] === 'prepare') {
  await mkdir(supplement);
  const before: Record<string, string> = Object.assign({}, ...await Promise.all(preserved.map(path => hashes(join(ROOT, path)))));
  await writeFile(join(supplement, 'preservation-before.json'), json(before), { flag: 'wx' });
  const contract = await readJson<{ skill_sha256: string; model_contract_sha256: string }>(join(original, 'run-contract.json'));
  if (sha256(await readFile(join(ROOT, 'skills', 'azure-diagram', 'SKILL.md'))) !== contract.skill_sha256 ||
      sha256(await readFile(join(ROOT, 'skills', 'azure-diagram', 'references', 'model-contract.md'))) !== contract.model_contract_sha256) {
    throw new Error('The delivered skill no longer matches the original revised iteration. Do not mix versions.');
  }
  await mkdir(workspace);
  for (const directory of ['runtime', 'skill-snapshot']) {
    await cp(join(original, directory), join(workspace, directory), { recursive: true, errorOnExist: true, force: false });
  }
  await copyFile(join(original, 'run-contract.json'), join(workspace, 'run-contract.json'), constants.COPYFILE_EXCL);
  const cases = (await readdir(join(ROOT, 'skills', 'azure-diagram-workspace', 'iteration-1')))
    .filter(name => /^eval-\d+-/.test(name)).sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));
  if (cases.length !== 12 || reused.some(name => !cases.includes(name))) throw new Error('The original twelve-case evaluation is incomplete.');
  for (const name of cases) {
    const source = reused.includes(name) ? original : join(ROOT, 'skills', 'azure-diagram-workspace', 'iteration-1');
    const from = join(source, name), to = join(workspace, name);
    await mkdir(to);
    await cp(join(from, 'inputs'), join(to, 'inputs'), { recursive: true, errorOnExist: true, force: false });
    await copyFile(join(from, 'eval_metadata.json'), join(to, 'eval_metadata.json'), constants.COPYFILE_EXCL);
    const metadata = await readJson<{ input_sha256: string }>(join(to, 'eval_metadata.json'));
    if (sha256(await readFile(join(to, 'inputs', 'requirements.md'))) !== metadata.input_sha256) {
      throw new Error(`Original input digest does not match ${name}`);
    }
    for (const arm of ['with_skill', 'without_skill']) {
      if (reused.includes(name)) {
        await cp(join(from, arm), join(to, arm), { recursive: true, errorOnExist: true, force: false });
      } else {
        await mkdir(join(to, arm, 'outputs'), { recursive: true });
      }
    }
  }
  await copyFile(join(ROOT, 'evals', 'evals.json'), join(workspace, 'evals.json'), constants.COPYFILE_EXCL);
  await writeFile(join(supplement, 'supplement-contract.json'), json({
    sourceRevision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(),
    preparedAt: new Date().toISOString(),
    workspace: relative(ROOT, workspace),
    unchangedRunContract: relative(ROOT, join(original, 'run-contract.json')),
    ...contract,
    reusedCases: reused,
    newCases: cases.filter(name => !reused.includes(name)),
    newAuthoringRunsRequested: 20,
    reusedAuthoringRuns: 4,
    inputSource: 'Original iteration-1 inputs and metadata, except the two retained iteration-2 pairs.',
    runtimeSource: 'Byte-for-byte copy of the original iteration-2 frozen runtime, not a new build.',
    grading: 'Existing scripts/grade-evals.ts, unchanged; conservative original factual projection retained.',
    executionLimits: 'No workflow, concurrency, credit, model or reasoning overrides.',
    renderVerification: 'Actual delivered-engine CLI generate and check on authored positive JSON only; separate from authoring grades and fixed-model regressions.'
  }), { flag: 'wx' });
  console.log(`Prepared ${cases.length} cases: four retained runs and twenty empty slots, with the original runtime and rubric.`);
} else if (process.argv[2] === 'render') {
  const selected = process.argv[3]?.split(',').map(Number);
  const deliveries = join(supplement, 'authored-deliveries');
  const receipts = join(supplement, 'render-receipts');
  await mkdir(deliveries, { recursive: true });
  await mkdir(receipts, { recursive: true });
  const cases = (await readdir(workspace)).filter(name => /^eval-\d+-/.test(name))
    .sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));
  for (const name of cases) {
    const metadata = await readJson<{ eval_id: number; eval_name: string }>(join(workspace, name, 'eval_metadata.json'));
    if (selected && !selected.includes(metadata.eval_id)) continue;
    for (const arm of ['with_skill', 'without_skill']) {
      const id = `${metadata.eval_id}-${metadata.eval_name}-${arm}`;
      const output = join(workspace, name, arm, 'outputs');
      const receiptFile = join(receipts, `${id}.json`);
      const directory = join(deliveries, id);
      if (metadata.eval_name === 'ambiguous-private-api') {
        const files = await readdir(output);
        if (!files.includes('clarifications.json') || files.includes('architecture.json') ||
            files.some(file => /\.(?:svg|png|html|excalidraw|drawio)$/i.test(file))) {
          throw new Error(`Clarification-only control violated: ${id}`);
        }
        await writeFile(receiptFile, json({
          eval_id: metadata.eval_id, eval_name: metadata.eval_name, arm, status: 'clarification-not-rendered',
          generateAttempted: false, checkAttempted: false,
          clarificationSha256: sha256(await readFile(join(output, 'clarifications.json')))
        }), { flag: 'wx' });
        console.log(`${id}: clarification only, not rendered.`);
        continue;
      }
      const source = join(output, 'architecture.json'), sourceBytes = await readFile(source);
      const commands = [];
      let accepted = true;
      for (const command of ['generate', 'check']) {
        if (!accepted) break;
        const networkLog = join(receipts, `${id}-${command}-network.json`);
        const args = ['--require', join(ROOT, 'scripts', 'offline-guard.cjs'), join(ROOT, 'dist', 'cli.js'), command,
          ...(command === 'generate' ? [source, '--out', directory, '--icons', join(ROOT, '.cache', 'icons')] : [directory]), '--json'];
        const startedAt = new Date().toISOString();
        const child = spawnSync(process.execPath, args, {
          cwd: ROOT, encoding: 'utf8', windowsHide: true,
          env: { ...process.env, CLOUD_DIAGRAM_NETWORK_LOG: networkLog }
        });
        const network = await readJson<{ attempts: string[] }>(networkLog);
        accepted = !child.error && child.status === 0 && network.attempts.length === 0;
        commands.push({
          command, args, startedAt, finishedAt: new Date().toISOString(),
          exitCode: child.status, signal: child.signal, error: child.error?.message,
          stdout: child.stdout, stderr: child.stderr, externalNetworkAttempts: network.attempts
        });
        if (!accepted) console.error(`${id}/${command} FAILED: ${child.error?.message ?? child.stderr}`);
      }
      let exactSourceCopy = false, views: number | undefined, previousPreviewMatches: boolean | undefined;
      if (accepted) {
        const manifest = await readJson<{ modelSha256: string; views: { id: string }[] }>(join(directory, 'manifest.json'));
        exactSourceCopy = (await readFile(join(directory, 'architecture.json'))).equals(sourceBytes) &&
          manifest.modelSha256 === sha256(sourceBytes) && (await readFile(source)).equals(sourceBytes);
        views = manifest.views.length;
        accepted = exactSourceCopy;
        if (reused.includes(name)) {
          previousPreviewMatches = (await readFile(join(output, 'overview.png'))).equals(await readFile(join(directory, 'overview.png')));
        } else {
          await copyFile(join(directory, 'overview.png'), join(output, 'overview.png'), constants.COPYFILE_EXCL);
        }
        if (!accepted) console.error(`${id}: authored source differs from the checked delivery.`);
      }
      await writeFile(receiptFile, json({
        eval_id: metadata.eval_id, eval_name: metadata.eval_name, arm,
        authoringRun: reused.includes(name) ? 'retained-original-iteration-2' : 'new-supplement-run',
        status: accepted ? 'accepted' : 'failed', source: relative(ROOT, source), sourceSha256: sha256(sourceBytes),
        directory: relative(ROOT, directory), exactSourceCopy, views, previousPreviewMatches, commands,
        evaluationBoundary: 'Actual author-authored JSON; no fixed-model scenario or repaired source was substituted.'
      }), { flag: 'wx' });
      if (!accepted) process.exitCode = 1;
      console.log(`${id}: ${accepted ? `generate + check passed (${views} views)` : 'FAILED; see receipt'}`);
    }
  }
} else if (process.argv[2] === 'consolidate') {
  const benchmark = await readJson<{ runs: EvaluationRun[]; run_summary: unknown }>(join(workspace, 'benchmark.json'));
  const cases = (await readdir(workspace)).filter(name => /^eval-\d+-/.test(name))
    .sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));
  if (cases.length !== 12 || benchmark.runs.length !== 24) throw new Error('The consolidated comparison must contain exactly twelve pairs.');
  const expectedEvals = await readJson<{ evals: { id: number; prompt: string; expectations: string[] }[] }>(join(ROOT, 'evals', 'evals.json'));
  const receipts: RenderReceipt[] = [];
  const independent: EvaluationRun[] = [];
  const copiedOriginalFiles: Record<string, string> = {};
  for (const directory of ['runtime', 'skill-snapshot']) {
    const from = join(original, directory), to = join(workspace, directory);
    const sourceHashes = await hashes(from), copiedHashes = await hashes(to);
    if (Object.keys(sourceHashes).length !== Object.keys(copiedHashes).length) throw new Error(`Frozen ${directory} file set changed.`);
    for (const [file, digest] of Object.entries(sourceHashes)) {
      if (copiedHashes[relative(ROOT, join(to, relative(from, join(ROOT, file))))] !== digest) {
        throw new Error(`Frozen ${directory} no longer matches the original revised iteration: ${file}`);
      }
    }
  }
  for (const name of cases) {
    const metadata = await readJson<{ eval_id: number; eval_name: string; prompt: string; assertions: string[]; input_sha256: string }>(
      join(workspace, name, 'eval_metadata.json'));
    const declared = expectedEvals.evals.find(item => item.id === metadata.eval_id);
    if (!declared || declared.prompt !== metadata.prompt || JSON.stringify(declared.expectations) !== JSON.stringify(metadata.assertions) ||
        sha256(await readFile(join(workspace, name, 'inputs', 'requirements.md'))) !== metadata.input_sha256) {
      throw new Error(`The original input, prompt or rubric changed: ${name}`);
    }
    for (const arm of ['with_skill', 'without_skill']) {
      if (benchmark.runs.filter(run => run.eval_id === metadata.eval_id && run.configuration === arm).length !== 1) {
        throw new Error(`Missing or duplicated measured arm: ${name}/${arm}`);
      }
      const grading = await readJson<{ expectations: Expectation[]; summary: Score; independent: boolean; blinded: boolean }>(
        join(workspace, name, arm, 'independent-grading.json'));
      if (!grading.independent || grading.blinded || JSON.stringify(grading.expectations.map(item => item.text)) !== JSON.stringify(metadata.assertions) ||
          grading.expectations.some(item => typeof item.passed !== 'boolean' || !item.evidence)) {
        throw new Error(`Independent semantic review is incomplete or changes the rubric: ${name}/${arm}`);
      }
      const independentPassed = grading.expectations.filter(item => item.passed).length;
      if (grading.summary.passed !== independentPassed || grading.summary.total !== metadata.assertions.length ||
          grading.summary.failed !== metadata.assertions.length - independentPassed) {
        throw new Error(`Independent assertion totals disagree with the actual verdicts: ${name}/${arm}`);
      }
      independent.push({ eval_id: metadata.eval_id, configuration: arm, result: grading.summary, expectations: grading.expectations });
      const receipt = await readJson<RenderReceipt>(join(supplement, 'render-receipts', `${metadata.eval_id}-${metadata.eval_name}-${arm}.json`));
      if (metadata.eval_id === 12) {
        if (receipt.status !== 'clarification-not-rendered' || receipt.commands) throw new Error('A clarification case was rendered.');
      } else {
        const source = await readFile(join(workspace, name, arm, 'outputs', 'architecture.json'));
        if (receipt.status !== 'accepted' || !receipt.exactSourceCopy || sha256(source) !== receipt.sourceSha256 ||
            receipt.commands?.length !== 2 || receipt.commands.some(command => command.exitCode !== 0 ||
              command.externalNetworkAttempts.length !== 0 || JSON.parse(command.stdout).accepted !== true)) {
          throw new Error(`Actual authored JSON did not pass generate and check: ${name}/${arm}`);
        }
      }
      receipts.push(receipt);
    }
    if (reused.includes(name)) {
      const from = join(original, name);
      for (const [file, digest] of Object.entries(await hashes(from))) {
        const copied = join(workspace, name, relative(from, join(ROOT, file)));
        if (sha256(await readFile(copied)) !== digest) throw new Error(`Retained original run was rewritten: ${file}`);
        copiedOriginalFiles[file] = digest;
      }
    }
  }
  const score = (runs: EvaluationRun[], configuration: string) => {
    const arm = runs.filter(run => run.configuration === configuration);
    return {
      measuredRuns: arm.length, completeCases: arm.filter(run => run.result.failed === 0).length,
      passedAssertions: arm.reduce((total, run) => total + run.result.passed, 0),
      totalAssertions: arm.reduce((total, run) => total + run.result.total, 0)
    };
  };
  await writeFile(join(supplement, 'retained-run-copy-check.json'), json({
    accepted: true, runsReexecuted: 0, files: Object.keys(copiedOriginalFiles).length, copiedOriginalFiles
  }), { flag: 'wx' });
  const contract = await readJson<Record<string, unknown>>(join(supplement, 'supplement-contract.json'));
  const accepted = receipts.filter(item => item.status === 'accepted');
  await writeFile(join(supplement, 'report.json'), json({
    date: new Date().toISOString(), sourceRevision: contract.sourceRevision,
    skillSha256: contract.skill_sha256, modelContractSha256: contract.model_contract_sha256,
    unchangedMechanicalGraderSha256: sha256(await readFile(join(ROOT, 'scripts', 'grade-evals.ts'))),
    completedPairs: 12, newAuthoringRuns: 20, retainedAuthoringRuns: 4, consolidatedAuthoringRuns: 24,
    originalIteration1AuthoringRuns: 24, uniqueAuthoringRunsAcrossBothIterations: 48,
    originalResultsPreserved: 'preservation-results.json and retained-run-copy-check.json',
    mechanicalAuthoring: {
      withSkill: score(benchmark.runs, 'with_skill'), withoutSkill: score(benchmark.runs, 'without_skill'),
      perRun: benchmark.runs, caseRateStatistics: benchmark.run_summary,
      note: 'Unchanged original grader and conservative projection. Authoring scores are not inferred from render acceptance.'
    },
    independentSemanticReview: {
      reviewedRuns: independent.length, blinded: false,
      withSkill: score(independent, 'with_skill'), withoutSkill: score(independent, 'without_skill'),
      report: 'independent-semantic-review.json',
      note: 'Additional independent evidence; never substituted for the unchanged mechanical scores.'
    },
    actualAuthoredModelRendering: {
      attemptedPositiveModels: accepted.length, acceptedPositiveModels: accepted.length,
      generatedViews: accepted.reduce((total, item) => total + (item.views ?? 0), 0),
      cliGenerateCommands: accepted.length, cliCheckCommands: accepted.length,
      externalNetworkAttempts: 0, exactAuthoredSourceBytesPreserved: true,
      clarificationOutputsDeliberatelyNotRendered: receipts.filter(item => item.status === 'clarification-not-rendered').length,
      observedProductGenerationOrCheckFailures: [],
      receipts: 'render-receipts',
      note: 'These models were actually authored in the paired comparison. No fixed scenario, repaired model or engine-regression result was substituted.'
    },
    executionLimits: 'No workflow, concurrency, credit, model or reasoning override; no package installation or re-publication.',
    unmeasured: ['actual authoring execution duration', 'tokens', 'exact executor model ID', 'authoring tool-call counts'],
    limitations: [
      'One authoring run per case/arm, with four retained earlier executions, not a simultaneous repeated-sampling experiment.',
      'Detailed common briefs, schema/catalog and shared validation reduce discrimination; input isolation is prompt-enforced, not a filesystem sandbox.',
      'The additional semantic reviewer is independent but not blinded. There is no human sign-off or general efficacy claim.',
      'read_agent elapsed observations are retained but are not used as executor duration or performance comparisons.',
      'The new authored diagrams passed generate/check; the previous fixed-model browser/native matrix is not relabeled as testing these new outputs.',
      'Grading disagreements and unsupported authoring choices are distinct from product-generation/check failures.'
    ]
  }), { flag: 'wx' });
  console.log(`Consolidated ${benchmark.runs.length} authored runs and ${accepted.length} actual generated deliveries.`);
} else if (process.argv[2] === 'offline-review') {
  const source = join(supplement, 'review-upstream.html');
  const originalHtml = await readFile(source);
  const html = originalHtml.toString('utf8');
  const remoteImport = /^[ \t]*<(?:link|script)\b[^\r\n]*https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.sheetjs\.com)[^\r\n]*\r?\n/gm;
  const removedImports = [...html.matchAll(remoteImport)].map(match => match[0]);
  if (removedImports.length !== 4 || !html.includes('<head>')) {
    throw new Error('Unexpected upstream review template. Inspect its imports before making an offline adaptation.');
  }
  for (const root of [workspace, join(ROOT, 'skills', 'azure-diagram-workspace', 'iteration-1')]) {
    for (const name of (await readdir(root)).filter(name => /^eval-\d+-/.test(name))) {
      for (const arm of ['with_skill', 'without_skill']) {
        const files = await readdir(join(root, name, arm, 'outputs'));
        if (files.some(file => /\.(?:xlsx?|csv|tsv)$/i.test(file))) {
          throw new Error(`SheetJS cannot be removed from a review containing spreadsheets: ${join(root, name, arm)}`);
        }
      }
    }
  }
  const notice = '<!-- T9 offline adaptation: remote Google Fonts and unused SheetJS imports removed; review controls and benchmark data unchanged. -->';
  const offline = html.replace(remoteImport, '').replace('<head>', `<head>\n  ${notice}`);
  const target = join(supplement, 'review.html');
  await writeFile(target, offline, { flag: 'wx' });
  await writeFile(join(supplement, 'offline-adaptation.json'), json({
    source: relative(ROOT, source), upstreamSha256: sha256(originalHtml),
    target: relative(ROOT, target), offlineSha256: sha256(Buffer.from(offline)),
    removedImports: removedImports.map(tag => tag.trim()), addedNotice: notice,
    preserved: 'All other HTML bytes, including inline styles, review logic, outputs, previous outputs and benchmark data.',
    scope: 'This JSON/PNG-only supplement; original skill-creator installation and historical reviewers are unchanged.',
    verification: 'Original request attempts and a fresh offline browser check are retained separately in viewer evidence.'
  }), { flag: 'wx' });
  console.log(`Created an offline review from the real upstream viewer: ${target}`);
} else if (process.argv[2] === 'archive') {
  const target = join(ROOT, 'evals', 'results', 'iteration-2-complete');
  await mkdir(target);
  for (const entry of await readdir(workspace, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.json')) {
      await copyFile(join(workspace, entry.name), join(target, entry.name), constants.COPYFILE_EXCL);
    } else if (entry.isDirectory() && (/^eval-\d+-/.test(entry.name) || entry.name === 'skill-snapshot')) {
      await cp(join(workspace, entry.name), join(target, entry.name), {
        recursive: true, errorOnExist: true, force: false,
        filter: path => !/\.(?:png|svg|excalidraw|drawio)$/i.test(path)
      });
    }
  }
  await mkdir(join(target, 'provenance'));
  for (const file of ['authoring-runs.json', 'supplement-contract.json', 'preservation-before.json',
    'preservation-results.json', 'retained-run-copy-check.json', 'report.json', 'independent-semantic-review.json']) {
    await copyFile(join(supplement, file), join(target, 'provenance', file), constants.COPYFILE_EXCL);
  }
  await cp(join(supplement, 'render-receipts'), join(target, 'render-receipts'), { recursive: true, errorOnExist: true, force: false });
  console.log(`Archived complete raw comparison without runtime copies or diagram images: ${target}`);
} else if (process.argv[2] === 'verify-preserved') {
  const before = await readJson<Record<string, string>>(join(supplement, 'preservation-before.json'));
  const after: Record<string, string> = Object.assign({}, ...await Promise.all(preserved.map(path => hashes(join(ROOT, path)))));
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(path => before[path] !== after[path]);
  await writeFile(join(supplement, 'preservation-results.json'), json({
    checkedAt: new Date().toISOString(), accepted: changed.length === 0, files: Object.keys(before).length, changed
  }));
  if (changed.length) throw new Error(`Previous evidence or product changed: ${changed.join(', ')}`);
  console.log(`Preserved ${Object.keys(before).length} original evidence and product files byte-for-byte.`);
} else {
  throw new Error('Use prepare, render [comma-separated eval IDs], consolidate, offline-review, archive, or verify-preserved.');
}
