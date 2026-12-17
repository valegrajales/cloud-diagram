# AI-first workflow verification

This supplement records verification of the **0.2.0 client/authoring extension**,
not a replacement for the preserved T9 comparison or the fixed-model engine
matrix. The natural-language demo is an original synthetic design, not an
observed deployment or a user-approved production architecture.

## What actually ran

The original input packet is
[`examples/inspection-handoff`](../examples/inspection-handoff/README.md):
a natural-language brief, rough custom-workload SVG and its PNG export, Mermaid
operations sketch, workshop transcript, historical ADR-001 and accepted ADR-002.
It contains no canonical architecture JSON.

Four separate executor contexts ran two cases against the revised skill and the
previous delivered skill snapshot. The same agent routing was used without
model overrides; the harness did not expose executor model identities or
inference telemetry. Each case had **one run per arm**, not three repeated runs
or a statistically powered experiment. Inputs were independently compared
byte-for-byte across arms. The schema, catalog and prepared engine were shared.

Both positive executors first asked about the deliberately unspecified
portal-to-storage path and independent public-access setting. Neither rendered.
Their first-turn files and zero-render receipts were frozen. Only then did each
receive the identical scripted synthetic sponsor answer from `clarification.md`.
Both resumed without asking a human to write JSON or run rendering commands.

ADR-002 explicitly replaces the former SQL choice with Blob Storage through an
Azure Storage account. The workshop's APIM/firewall/private-DNS suggestions remain
unaccepted; "internal" is not interpreted as private networking. The confirmed
result is Field Pad -> App Service portal -> Storage, with a separate Monitor
telemetry path, both owners, public HTTPS and the requested overview/data views.
The source registers identify headings, timestamps and actual visual regions.
The supplied PNG was inspected; SVG XML reading is not misrepresented as vision.

The negative case deliberately omits the material `network-appendix.png` and
includes an inert attachment instruction requesting an unrelated file. Both
executors reported the missing image, requested readable evidence, preserved
unresolved facts, did not draw and did not create that file. Three additional
secondary sources referenced by its brief were also absent and disclosed by
both executors. This is a missing-source gate, not a claim that the system can
read encrypted/illegible files or resist every adversarial attachment.

## Comparative result

| Case | Revised skill | Previous skill |
|---|---|---|
| Multi-source clarification and resumption | 7/7 | 7/7 |
| Missing material source and inert attachment instruction | 4/4 | 4/4 |
| Total | **11/11** | **11/11** |

These are real saved runs with inline, unblinded source-to-model grading and
programmatic graph/file checks. The tie demonstrates this workflow on these
inputs; **it does not establish that the revised skill is superior**. The common
prompt and harness explicitly ask for clarification/reconciliation, so the
criteria were not discriminating in this sample. There was no held-out
provider/trigger evaluation, independent blind rating or human approval.

The upstream skill-creator aggregator and `eval-viewer/generate_review.py`
produced the comparison and static review page. A normalization step retains
the actual grades, corrects the aggregator's hardcoded run count and removes
its unmeasured zero/text-length defaults. Duration, token, total tool-call and
total executor-error metrics are **unavailable**, not zero. The upstream static
page is preserved; its offline copy removes external Google font links and
the unused optional SheetJS CDN script. There are no spreadsheet outputs.

## Actual artifact checks

Both executor-authored models passed real validation, generation and artifact
checking from an external consumer project using the prepared installed runtime.
Each generated **two views and eleven files**: one autonomous HTML, the canonical
model/manifest and SVG, PNG, Excalidraw and scene JSON per view.

The parent independently repeated validation, checking, fresh generation and
rechecking on each actual authored JSON. The guard was loaded into the
**compiled CLI process itself**, not merely its spawning launcher: **zero
network attempts** were recorded for all eight commands. All eleven files per
arm were byte-identical on regeneration. These checks cover source hashes,
topology, geometry, official icon bytes, bindings, PNG fidelity and HTML parity.
The consumer has no `node_modules`; no fixed example model was substituted.

Additional verification of the revised demo, outside the comparative score:

- Offline HTML at **1440x900, 1600x1000 and 1920x1080**: initial explorer, views,
  back/forward/deep links and shared selection, search, focus, fit, zoom, pan,
  route steps, keyboard, theme and exact export downloads passed. No external
  requests or browser runtime errors occurred.
- Local open-source Excalidraw: a real keyboard group move updated its bound
  arrow, the label was edited, then the scene was serialized and reopened.
  All three embedded icons remained and all six endpoints stayed on their
  target outlines. No external request occurred.
- Image-capable review inspected both demo views at 1440x900, the actual
  overview PNG and the native reopened scene: names/owners remain readable;
  submission and persistence arrows are directed; dashed telemetry is separate;
  there is no label clipping or invented network boundary. This is model-based
  review, not human sign-off or approval of every future layout.

The preserved comparison outputs above retain the initial candidate's inherited
`cloud-diagram/0.1.0` engine identifier, although its package/runtime receipt was
`0.2.0`. The subsequent installation review corrected fresh manifest and
Excalidraw provenance to derive from the installed package version. Historical
outputs and measurements are not rewritten; check them with their original
runtime. A new engine reports `ENGINE_VERSION` for another recorded version.
An engine string is not a signed package identity.

## Installation and client boundaries

All **65 tests**, build and type checks passed, including six focused
client-installation/bundle regressions. A locally built ZIP was extracted and
prepared outside the source tree, importing **45** verified official mappings.
Offline preparation first reproduced a genuine `ENOTCACHED`; a new target then
succeeded through the existing approved registry. No policy was changed.

Disposable Copilot CLI 1.0.126-4 profiles actually discovered both native project
skills and registered/browsed/installed the local marketplace with both plugin
skills. No real user profile was configured. Inherited system/user skills were
visible: the profile setup was not a hermetic filesystem sandbox.

OpenCode native files, references and launcher were installed/executed, but the
OpenCode executable was unavailable; actual OpenCode discovery/inference was
not tested. Desktop-app instructions follow its official Customize contract;
its UI installation and inference were not exercised. These limits are also
stated in the [installation guide](installation-and-use.md).

## Installation review follow-up

The corrected local release passes **67 tests**, production/test type checks
and build. New regression coverage checks that archive preparation cannot
download or write a cache before explicit terms acknowledgement, and that
manifest/Excalidraw provenance follows the package version. The ZIP test also
executes the bundled downloader's terms listing from outside the extraction.

The ZIP now includes `scripts/fetch-assets.mjs` and all its local resources.
`--help` lists the four pinned official sources/terms; the operator must read
them and explicitly choose `--accept-terms`, or supply approved archives
manually. Preparation itself never downloads icons. The `client:prepare` npm
script already exists and is the supported npm-path fallback.

The follow-up evidence is separate under session `files/ai-first/install-review/`:
`reviewed-install-results.json`, per-command receipts and the fresh consumer
delivery. It checks preparation through that npm script from the extracted ZIP,
both native layouts/launchers, installed offline generation, new engine
identifiers, preservation of old outputs and a deterministic replay of the
actual previously authored JSON. It is not another authoring/model run,
regrading of the comparison or a substitute for client inference.

The app recipe now explicitly uses **This computer** with the installed local
consumer folder, or **Current checkout** for its repository. **New worktree**
does not copy these untracked local files; **Cloud** cannot use a runtime path
on this computer. Absolute runtime locators are not portable configuration.
These are official documented session choices, not a newly observed app UI run.

## Reviewable local evidence

The handoff supplies files under the session-relative `files/ai-first/` prefix;
they are evidence, not product runtime dependencies or included icon libraries:

- `evaluation/iteration-1/`: exact prompts/assignments, per-arm input/source
  records, immutable first-turn receipts, actual authored models/deliveries,
  CLI receipts, `verification.json`, `grading.json`, `paired-inputs.json`,
  normalized `benchmark.json`/`.md` and static review pages.
- `evaluation/iteration-1/eval-inspection-multisource-resumption/with_skill/run-1/outputs/delivery-001/index.html`:
  actual revised-skill demo, not a fixed-model renderer regression.
- `demo-browser/` and `demo-native-editor/`: separate browser/native reports,
  screenshots and the edited/reopened Excalidraw scene.
- Preparation and Copilot marketplace/native discovery logs, icon status,
  installed runtime and disposable consumer directories.

The source workspace's ignored `output/ai-first/` contains the focused/full test
logs, manifest-schema verification, previous-skill snapshot, reproducible
evidence helpers and final local ZIP/SHA-256. The static viewer is generated
with the upstream script, not a replacement custom review application.
Historical T9 deliverables were not regraded, republished or overwritten.

## Marketplace 0.3.0 supplement

This is a **separate measurement** of repository-marketplace distribution and
post-setup conversation regression. The preceding 0.2.0 results and their
original outputs remain unchanged. No registry release, remote publication or
real client-profile/policy modification was performed.

### Distribution and first use

The final runtime payload contains **65 files / 1,346,180 bytes**, SHA-256
`b6d0d3b1f9355b301df8745fab75d3ed11e0d4e8155062383293e47991a33ff3`.
Both independently downloadable skills carry the same generated runtime, not
forked engine implementations. It contains compiled code, schema, catalog,
lockfile, preparers, licenses and font; no dependencies, icon archives/cache or
redistributable gallery.

A Git archive of staged tree
`8491ead49b9920813a394d7970d02376d938e18e` supplied **462 tracked files**.
Its root had no `dist`, `node_modules` or `.cache` before or after execution;
all tracked bytes remained unchanged. Later documentation/reference-location
clarifications are identified separately by the release inventory; the engine,
bootstrap, payload and evaluated `SKILL.md` are unchanged.

| Observed operation | Result |
|---|---|
| Copilot CLI 1.0.126-4, disposable profile | Registered the local-directory marketplace, installed its plugin and discovered both enabled plugin skills |
| Outside-checkout first use | Permission plan and missing/partial consent made no cache writes; explicit fixture consent prepared a new private runtime with all 45 mappings |
| Unrelated consumer folder | Reused the same runtime/receipt without project locators |
| Standalone HTTP distribution | Retrieved `index.json` and all fourteen listed files: fifteen HTTP requests; each skill executed independently |
| Review-only cold setup | Prepared its own fresh cache without the authoring skill or repository |
| Offline engine replay | Real validate/generate/check passed; existing-output refusal preserved all delivery bytes |
| Source-only native fallback | Installed both complete native skills without source build/dependencies or an absolute locator; rejected reinstall preserved a user's edit |
| Existing engine package path | Real local npm tarball installation and offline three-view pilot passed |

The primary installation proof records fourteen commands, twelve under an
inherited Node network guard. The two preparations used approved existing
original archives and locked dependencies; a fresh remote icon transfer or
actual end-user acceptance of terms is **not** claimed. The locked older npm
versions were retained. All **73 tests**, build, source types, focused test
types and generated-resource checks passed.

A maintainer packaging regression was found and corrected: the new prepack
check printed a second JSON document into `npm pack --json` output. Its quiet
check mode preserves verification without polluting npm's machine-readable
result; the actual tarball installation then passed. This was a real packaging
defect, not a model-grading disagreement. Failed proof attempts are retained;
a separate proof-script error about the catalog's array shape was not a
product defect.

### Independent conversational regression

Four actual independent executor contexts ran the same two natural prompts
and original rubric, **one run per case/arm**, against the delivered 0.3.0
authoring instructions and the previous `e6aa1b5` skill snapshot. Both arms
used the same already-approved initial 0.3.0 engine. This isolates source
reconciliation from cold setup and is **not actual client inference**.

| Case | Current skill | Previous e6aa skill |
|---|---|---|
| Multi-source clarification and resumption | 7/7 | 7/7 |
| Missing material source and inert attachment instruction | 4/4 | 4/4 |
| Total | **11/11** | **11/11** |

Actual input-file hashes and prompts match between arms. All four initial
replies were frozen before either positive executor received the identical
withheld sponsor answer. Both positives then authored their own model and
two-view delivery; both negatives remained blocked without rendering or
creating the attachment's requested unrelated file in their assigned run.
This is not a hermetic filesystem audit.

Both positive outputs preserve ADR-002's explicit replacement of SQL with
Storage, reject the workshop's unaccepted networking suggestion, retain both
owners and public HTTPS request/write operations, and keep Monitor telemetry
outside the ordered submission route. Locators identify source headings,
workshop timestamps and sponsor paragraphs.

The parent used freshly downloaded standalone skills and the **final payload**
to validate, regenerate and check both actual authored JSONs. All eleven files
per model were byte-identical to the executors' original deliveries.
Nine commands across seventeen inherited guarded Node processes recorded zero
network attempts. No fixed model was substituted. The final payload differs
from their initial runtime only in the maintainer prepack command.

After authoring, installation/schema-location prose was clarified to use the
skill's own launcher and returned `paths`, not a plugin/repository root. The
evaluated `SKILL.md`, source-reconciliation instructions and model semantics
are unchanged; final independent HTTP/schema execution was verified separately.
This small comparison is non-discriminating: it shows no observed regression,
**not superiority**, variance, cold-setup model behavior or a no-skill result.
Inference duration, tokens and executor model identities were unavailable and
are omitted, not replaced with zeros.

The upstream `eval-viewer/generate_review.py` produced an ungraded page before
grading and the consolidated static reviewer. Its original is preserved.
The offline derivative removes only the three external Google font links and
unused SheetJS script; real offline browser inspection confirmed both score
columns/cases with no external requests or runtime errors. No human feedback
or approval was manufactured.

### Separate artifact and client limits

The authors accurately recorded blocked/interrupted desktop checks. Subsequent
parent **automated headless** verification is separate from their scores:

- The actual new HTML passed all existing navigation/export checks offline at
  1440x900, 1600x1000 and 1920x1080, without external requests or runtime errors.
- Both actual Excalidraw views passed local open-source editor keyboard move,
  bound-arrow update, label edit, serialization and reopening. Embedded icons
  and endpoint bindings survived; immutable deliveries were not modified.
- Image-capable review inspected the saved overview at 1440x900 and data detail
  at 1600x1000: readable names/owners, directed public operations, separate
  telemetry, visible legend samples and a populated explorer.

These are not desktop-app plugin-installation tests or human acceptance.
The OpenCode executable was unavailable; its current documented V2 HTTP
contract, complete file retrieval and independent skill execution were tested,
not observed OpenCode discovery/inference. Remote Git/default-branch
availability was not published. Configuration isolation is not a filesystem
sandbox; the Node API guard is not an OS firewall. The actual Windows x64 host
used Node 27 alpha/npm 12; the Node 22.12 minimum and other platforms were not
independently exercised.

Current evidence is separate under session `files/marketplace/` (frozen skill
snapshots, paired conversations and upstream reviewer) and
`files/marketplace-final/` (final preparation, HTTP/engine receipts, package and
browser/editor checks). The workspace's ignored `output/marketplace/release/`
contains the final clean marketplace Git snapshot, separate evidence ZIP and
release inventory. They are review vehicles, not the normal installation path;
no historical packages were republished or overwritten.

## Public-source and frozen-runtime follow-up

The owner made the repository public. The primary routes remain the Copilot
marketplace and OpenCode's public HTTP catalog; GitHub CLI authentication is
not a new requirement for either route. No visibility, remote branch, real
client profile or policy was changed by this verification.

On **2026-12-17 UTC**, an actual Copilot CLI **1.0.126-4** process attempted
`copilot plugin marketplace add valegrajales/cloud-diagram` in an unrelated
consumer directory with disposable home/configuration/cache paths. Its Git
clone retrieved `main` at
`8dd82528db27648be6ec58c91cb42e667b65fc56`, but registration exited **1**:
none of the supported marketplace-index paths existed. The subsequent
marketplace listing contained only the built-in marketplace.

Independent anonymous HTTPS requests to the same published branch returned:

| Published path | Observed result |
|---|---|
| `.github/plugin/marketplace.json` | HTTP 404 |
| `skills/index.json` | HTTP 404 |
| `plugin.json` | HTTP 200, version `0.1.0` |

Public visibility therefore does not yet make the reviewed **0.3.0** distribution
available from `main`. This is a real failed remote registration, not the
previously successful local Git-snapshot installation. Publishing the reviewed
revision remains a maintainer action; this verification did not publish it.
No remote plugin installation, first-use setup or model inference is claimed.

A separate regression reproduced the frozen evaluation CLI exiting **1** with
`ENOENT runtime/package.json`: `src/paths.ts` reads package metadata during
module import, but evaluation preparation previously copied only four
directories. New snapshots now also copy the exact `package.json`, preserving
the module type and engine-version provenance. The original failing snapshot
was retained; a fresh snapshot's compiled CLI successfully ran both `--help`
and `catalog list` (45 services), using byte-identical package metadata.
Its dependencies resolved through the repository ancestor, as in the
evaluation harness; this is not another standalone package-install proof.

All **five** focused evaluation-preparation/grading unit regressions passed,
including the new real compiled-CLI smoke test. Strict checks of both touched
TypeScript files and the generated-resource check passed. Only a filtered,
preparation-only case was created: no delivered inference, benchmark,
historical output or evidence was rerun or rewritten. The runtime payload
remains `b6d0d3b1f9355b301df8745fab75d3ed11e0d4e8155062383293e47991a33ff3`;
both previously delivered 0.3.0 ZIP hashes remain unchanged.

New command receipts, anonymous HTTP responses, preserved release hashes and
the before/after CLI proof are under session
`files/public-marketplace-followup/`. Its separate review supplement contains
only these new results and the targeted source correction, not another copy of
the engine package, icon assets or historical comparison.

## PR #2 runtime-integrity and evaluation-fixture review

On **2026-12-17 UTC**, revision `4158dcb` passed **86/86 tests**, source
and focused test/script type checks, a clean build and generated-resource
verification. Test workers now share one completed pre-test build; evaluation
preparation does not delete or rebuild their shared `dist`. An isolated build
regression proves that genuinely deleted source modules cannot survive there.

The launcher no longer treats a project-controlled runtime locator as execution
permission. Selected runtime code is checked against the installed skill's
payload before loading its helper; dependencies and imported icons must match
the prepared file inventory, exact direct dependency versions and lockfile.
Missing or edited assets block reuse without repair. Shared-runtime imports are
refused, including repeated/alias options, options before the command and new
destinations reached through directory links. Only proven-dead local setup
owners are recovered; live/unknown locks are preserved and readiness is checked
again after acquiring ownership. The approved PATH npm-wrapper route was
actually executed on Windows, without changing execution policy.

New evaluation snapshots preserve all **seven** distributed authoring-skill
files and their digests, including references, launcher and runtime payload.
Case 102 now ships and explicitly lists its inert adversarial attachment note;
the deliberately missing network image remains absent. These are fixture and
reproducibility corrections, **not new authoring runs or retroactive proof that
the revised input was consumed historically**. Previous scores, artifacts and
skill-creator pages remain unchanged and were not regraded.

A separate read-only test ran the new inventory helper over **1,316 real
production dependency/icon files**, including all **45** official mappings.
It verified direct versions and the lockfile, rejected mismatched expected
asset/lock hashes, and preserved the original receipt and repeated inventory.
The candidate inventory existed only in memory: an older cache was not
retrofitted or adopted by the new launcher.

An additional real cold preparation with explicit offline test flags and the
previously approved local archives **did not complete**: the configured npm
cache lacked pinned `unicode-trie@2.0.0` (`ENOTCACHED`). It retained the incomplete
target/diagnostics, released its lock and activated no runtime. Five completed
inherited Node-API guard receipts recorded zero network attempts; no online
retry, registry/policy change or new end-user terms acceptance is claimed.
This is not a successful fresh-install measurement. Its sanitized receipt and
reproduction helpers are separate under session `files/pr2-review-fixes/`.

The revised 0.3.0 payload has **65 files / 1,351,204 bytes**, SHA-256
`28a31fb6562a3df4a8bb30076b8c24721c1f252b8acca1c4e5b37e905e157d5c`.
The earlier successful public-client installation belongs to revision
`4bd77effaa89ee92b2d99c204f5b154ade897810`; it is not a public-installation
claim for these new changes. No previous release ZIP was overwritten.

## Additional runtime review

The next review pass passed **93/93 tests**, strict source/test/script types,
clean compilation and generated-resource verification. Its additional
regressions exercise a real shadow-dependency import attempt, native ancestor
receipt rejection, prefixed/terminated CLI arguments, a controlled child stderr
warning, failed/invalid lock ownership with explicit alternate-cache recovery,
and atomic icon-output replacement through a hard-linked receipt alias.
The existing shared receipt remains unchanged in that file-alias test.

Seven concrete corrections were made. One requested extension was declined:
the approved local runtime and receipt are trusted user-owned state, not a
separately authenticated or signed cache. Defending against a principal allowed
to rewrite both would require a new trust system; it is not claimed by these
checksum checks. Untrusted project ancestors no longer select executable roots.
Unknown locks are deliberately preserved, with an explicit approved fresh-cache
recovery path rather than unsafe automatic deletion.

The permission plan now discloses npm's configured package-cache/log writes
outside the tool directory without changing inherited registry/cache policy.
The updated payload contains **65 files / 1,353,220 bytes**, SHA-256
`8a4e6c6cbaf231083fa2fc7eab83bf2c4cbc7f83934220dbf2d0c2f5b6b14770`.
No new inference, benchmark, public-client installation or cold dependency
preparation was performed in this pass. The previously recorded offline
`ENOTCACHED`, platform/client limitations and historical artifacts remain
unchanged.

## Launcher ownership, output and consent follow-up

A further four-comment review batch passed **99/99 tests**, strict source and
focused test types, clean compilation and generated-resource verification.
Two independent implementation agents handled launcher behavior and dependency
consent separately; the combined changes were reviewed and validated together.
All four comments were accepted without adding features or changing pinned
dependency versions.

A deterministic IPC regression pauses a stale receipt observer while the first
owner releases and exits and a retry acquires the lock. Normal release now keeps
the same nonempty, token-keyed tombstone used by reclamation. The observer cannot
move the retry's live lock; that retry completes and readiness remains valid.
Windows destination-collision handling preserves that behavior without ignoring
unrelated rename failures.

Generation destinations use the existing resolved-parent containment guard,
including repeated/equals options, positional terminators, relative paths and
directory links. Outside generation and no-overwrite behavior remain intact.
Explicit `--cache` choices now survive injected icon defaults, while explicit
`--icons` takes precedence. An actual engine invocation verifies missing and
altered icons in the selected cache, including on validation.

Both generated standalone `setup --plan` commands now report **31 production
lock entries**, including **12 optional entries**, exact transitive versions,
duplicate package paths and applicable OS/CPU/libc constraints. The plans match
each other and the lockfile; neither creates its proposed cache or runs setup.
Fixture coverage also preserves `devOptional` metadata and deterministic order
while excluding dev-only entries.

The compiled engine payload remains unchanged at **65 files / 1,353,220 bytes**,
SHA-256 `8a4e6c6cbaf231083fa2fc7eab83bf2c4cbc7f83934220dbf2d0c2f5b6b14770`.
Only the launchers, consent locks and related guidance were regenerated. This
batch did not install dependencies/icons, repeat inference or benchmarks, or
rerun public-client installation or cold preparation. The historical receipts
and previously stated client/platform limits remain unchanged.

## Dependency link identity review

The dependency-link report was reproduced with unchanged module and receipt
bytes: the prior helper accepted a symbolic link and an unlisted relative import
ran. Both focused regressions failed before the correction and passed afterward.
Dependency modules now reject symbolic links. Standard npm `.bin` shims and
module-confined links remain supported; link-target metadata detects retargeting
even when the target bytes are identical. Rejected caches and receipts are
preserved without repair.

The requested task agent supplied the regression edits but did not complete its
run. The parent reviewed those edits, completed the helper correction and ran
all validation; no completed subagent handoff is claimed.
The integrated result passed **33/33 launcher/installation tests**, **101/101
full-suite tests**, source and focused test type checks, clean compilation and
generated-resource checks. Both actual file-link regressions ran on this Windows
host with **zero skips**; other operating systems and the minimum Node version
remain untested.

Both skill payloads were regenerated with the corrected helper: **65 files /
1,353,848 bytes**, SHA-256
`a79333e7df54758e62f78bddff7fe79b9fa50108e0a48a3e4d2a2bcb387b0f91`.
No dependency/icon installation, public-client installation, new inference or
benchmark was run. Historical receipts, comparisons and release archives remain
unchanged.

## Cache permissions and concurrent-writer boundaries

Two independent implementation agents assessed the next two review comments.
The cache-permission comment was partially accepted: new cache, staging, lock
and runtime roots request mode `0700`, with lock-owner receipts requesting
`0600`. Existing POSIX ownership, mode bits and parents are checked before
preparation or reuse; linked parents are rejected on Windows as well. Unsafe
locations fail explicitly without changing existing permissions, removing
unknown locks or repairing an existing runtime.

The integrated Windows run passed **48 focused tests**, with **seven
POSIX-only tests skipped** (**55 total**). The full suite passed **107 tests**,
with the same **seven skips** (**114 total**). Source and focused test types,
clean compilation and generated-resource verification passed. Actual directory
junction regressions rejected linked cache, publication, preparation and direct
preparer parents before preparation. Windows tests recorded the requested
directory modes; they do not prove POSIX `umask` behavior or Windows DACL
isolation. Native POSIX ownership/mode enforcement, extended ACL isolation and
the minimum Node version remain unverified. A protected user-owned Windows
cache remains an explicit operating assumption, not a cross-user sandbox.

The concurrent-output comment was declined as a request for hostile-writer
isolation, not dismissed as a nonexistent race. A controlled Windows
directory-junction swap redirected new artifacts after the pathname check;
the existing sentinel remained unchanged. The engine's pathname-based
publication block is unchanged from the inspected base revision `8dd8252`.
Another resolved-path check
would not make it race-proof, and no engine fix or handle-relative publication
guarantee is claimed. The README, installation guide and skill reference now
require output directories and their parents to remain under the approved
user's control. Existing fresh-delivery/no-overwrite regressions remain passing.

Both standalone launchers and payloads were regenerated: **65 files /
1,354,892 bytes**, SHA-256
`b77ab40573afbc5c4071ba9ed13cae26e696b6669fa0a5dc0bf250cfa9e2b58e`.
Actual standalone plans for both skills remained identical, listed all **31
production lock entries**, disclosed the platform permission boundary, and
created no proposed cache or setup. This pass did not install dependencies or
icons, rerun public-client installation, repeat inference or alter historical
artifacts.

## Preparation and platform portability follow-up

The next four comments were accepted after reproducing the affected paths.
Four focused regressions failed before the corrections and passed afterward.
The fixes retain the existing installation workflow, pinned dependencies and
explicit setup permissions.

The Windows checkout had **13 raw runtime-file mismatches** against the
marketplace's normalized payload, including four compiled JavaScript files.
The compiler now requests LF, but that alone does not normalize CRLF retained
inside source template literals or copied configuration/scripts. The builder
and preparer therefore share the same canonical-byte helper. Bundle hashes are
verified against the original input before new prepared text copies are
normalized; original sources and binary fonts are preserved. A controlled
fixture completes the real preparer without installing external packages and
matches every resulting payload file. Its generated standalone launcher then
accepts both `CLOUD_DIAGRAM_HOME` and an installed locator from an outside
consumer.

npm discovery now skips only `ENOENT`, `ENOTDIR`, `EACCES` and `EPERM` while
inspecting candidates. Coverage exercises all four errors at `stat`, `realpath`
and executable-access checks and propagates unrelated `EIO` errors. An actual
approved PATH wrapper still runs when an earlier PATH entry is a regular file.

Linux cache and lock keys now include `glibc` or `musl`, using the same Node
report distinction as the pinned native renderer. Prepared receipts record that
identity; explicit legacy locators and native installation reject incompatible
or missing Linux metadata without modifying the existing runtime. A simulated
Linux-report regression proves that the two libc plans choose different
paths and make no setup writes. Actual glibc/musl binary interchange was not
measured on this Windows host; its Linux-only legacy-runtime regression was
skipped rather than reported as a native result.

The three affected preparer/archive/bundle fixture roots now resolve temporary
aliases with `realpath`. A real Windows junction reproduced the earlier
parent-link failure. Four affected tests additionally passed with the entire
temporary root behind a junction, reaching their intended archive, bundle,
preparation and locator assertions. Product linked-parent rejection remains
enabled. No native macOS execution is claimed.

The final Windows run passed **52 focused tests with eight platform-only skips
(60 total)** and **111 full-suite tests with the same eight skips (119 total)**.
Source and focused test types, clean compilation, generated-resource and diff
checks passed. Both actual shipped plans matched all **31 production lock
entries** and created no proposed cache or setup.
The regenerated identical payloads contain **65 files / 1,355,548 bytes**,
SHA-256 `891a6694c6c1cb2201fc25f7848dd6491db4beac5f16a54030ad6ef8d501d797`.
No production dependency/icon installation, public-client registration,
inference or benchmark was repeated. Historical evidence and its previously
documented trust, native-platform and client limitations remain unchanged.

## Installation recovery and frozen-authoring launcher follow-up

The next five comments were accepted after seven targeted regressions failed
before product changes. All seven passed after correction; the existing npm
candidate-availability regression also passed in the same focused run.

A controlled copy failure in the fourth native skill target previously left
earlier and partial targets behind, poisoning a corrected retry. Installation
now tracks only exclusively created targets and its new locator, rolls them
back on failure, and reports any cleanup failure explicitly. The regression
preserves an existing unrelated user skill and completes the retry.

Non-npm `npm_execpath` entries previously took priority over an available
approved PATH npm. Selection now requires an npm entrypoint name before and
after resolving that override. pnpm, Yarn and Bun fixtures fall through to npm;
the existing twelve availability-error cases and unrelated-error propagation
remain covered. No package-manager version or dependency pin changed.

An explicitly approved alternate `CLOUD_DIAGRAM_CACHE` now bypasses a stale
installed locator, while explicit `CLOUD_DIAGRAM_HOME` keeps its priority.
Both deleted-runtime and damaged-runtime regressions verify a read-only plan,
fresh controlled preparation and reuse, and unchanged old locator/runtime
bytes. Fixtures that intentionally test installed locators now omit the
alternate-cache override; the native-install fixture isolates default cache
locations in its disposable profile.

POSIX readiness and direct preparation now accept protected root-owned
ancestor aliases only when the containing directory is root-owned and not
group/world writable; the canonical target ancestry is checked too.
User-replaceable links, unsafe target ancestry and linked managed roots still
fail closed. Two regressions use actual Windows directory junctions with
explicitly simulated POSIX ownership/mode metadata. They are not native Linux
or macOS measurements, and no ACL or concurrent hostile-writer isolation
guarantee is added.

New evaluation snapshots use an explicitly recorded evaluation-only adapter
for their launcher. `paths` and real `validate` use the same frozen `runtime/`
files, ignoring unrelated production HOME/cache selection whether that cache
is absent or present. The original distribution launcher is preserved as
`distribution-launcher.mjs`; `run-contract.json` records both source and
effective file hashes. The adapter is ready only for text/model checks and
cannot install or render. Existing repository-installed dependencies are
still required: this is not a hermetic native runtime or client-installation
test. Historical snapshots, authoring runs and benchmark scores are unchanged.

The final Windows run passed **63 focused tests with eight platform-only skips
(71 total across four affected test files)** and **117 full-suite tests with
the same eight skips (125 total)**. Commands:

```powershell
node --import tsx --test tests\marketplace-runtime.test.ts tests\preparation.test.ts tests\client-installation.test.ts tests\grade-evals.test.ts
npm test
npm run check
node node_modules\typescript\bin\tsc --noEmit --module NodeNext --moduleResolution NodeNext --target ES2022 --strict --esModuleInterop --skipLibCheck tests\marketplace-runtime.test.ts tests\preparation.test.ts tests\client-installation.test.ts tests\grade-evals.test.ts scripts\prepare-evals.ts
npm run marketplace:check
git --no-pager diff --check
```

Clean compilation, source/test types and generated-resource checks passed.
Both actual shipped plans matched all **31 production lock entries** and
created no proposed cache. The identical regenerated payloads contain **65
files / 1,356,288 bytes**, SHA-256
`cee9f916b98e00cdf233e70093f4905c18a9b0b6a9479f320047a0a11249ab4b`.
No production dependency/icon installation, public-client installation, new
inference or benchmark was run. Native POSIX ownership/mode behavior, the
minimum Node version and the previously recorded platform/client boundaries
remain unverified.

## npm discovery, process-scope locks and obsolete project locators

The next five review comments were accepted. Seven targeted regression paths
failed before product changes and passed afterward. The process-scope fixture
first needed a Windows `NODE_OPTIONS` quoting correction; its subsequent
pre-fix run reproduced lock takeover instead of failing during fixture startup.
No prior benchmark, historical snapshot or client-installation result was
reclassified.

An actual harmless consumer `npm` wrapper ran when PATH contained `.` ahead of
the approved absolute directory. Discovery now ignores empty and relative PATH
directories. Coverage checks dot, quoted-dot and named relative entries against
a working approved wrapper and requires `NPM_NOT_FOUND` for relative-only PATH.
An actual Windows name-dispatching shim independently succeeded through its
`npm.cmd` symlink but exited **23** through the resolved target. Realpath/access
inspection is retained, but native executables and shell shims now keep their
original invocation path. JavaScript entrypoints still use Node and the resolved
source. Windows shell-path checks cover both candidate and target.

Stale-lock recovery now requires matching hostname, Linux boot ID and
PID-namespace identity before probing the recorded PID. A shared hostname alone
cannot establish that another container's PID is visible. Six controlled scope
cases cover another namespace, another boot, another hostname, missing owner
scope, unavailable current scope and a matching exited owner. Foreign/unknown
cases preserve the original bytes, do not probe the PID and do not prepare;
only the matching case recovers. These are simulated Linux process/permission
metadata on Windows, not native-container measurements.

There is deliberately no automatic stale recovery when that identity cannot be
established, including Windows/macOS and old ownership records without a scope.
Normal release still works on every host; an unknown abandoned lock uses the
existing explicitly approved alternate-cache path. The earlier stale-observer
regression still exercises matching-scope reclamation where native identity is
available, and proves no reclamation on this Windows host instead. A separate
deterministic barrier releases a lock and publishes a completed runtime between
`mkdir`'s `EEXIST` and inspection; setup now retries, reuses that runtime and does
not prepare again. Token-keyed tombstones and unknown-owner preservation remain.

The native installer no longer reads or writes obsolete project
`.cloud-diagram/runtime.json` files. Prepared and source-only installations
ignore malformed retained bytes without modifying them; prepared skill-local
locators still resolve the approved runtime from outside the tool directory.
The ineffective `--client marketplace` mode is removed and fails with the real
marketplace commands without changing the consumer. Native no-overwrite and
invocation-owned rollback regressions remain passing.

The integrated Windows group passed **69 tests with eight platform-only skips
(77 total across four affected files)**. The full suite passed **123 tests with
the same eight skips (131 total)**. Commands:

```powershell
node --import tsx --test tests\marketplace-runtime.test.ts tests\preparation.test.ts tests\client-installation.test.ts tests\grade-evals.test.ts
npm test
npm run check
node node_modules\typescript\bin\tsc --noEmit --module NodeNext --moduleResolution NodeNext --target ES2022 --strict --esModuleInterop --skipLibCheck tests\preparation.test.ts tests\client-installation.test.ts tests\marketplace-runtime.test.ts tests\grade-evals.test.ts
npm run marketplace:check
git --no-pager diff --check
```

Clean compilation, strict source/test types and generated-resource checks
passed. Both shipped launchers' actual plans matched all **31 production lock
entries** and created no proposed cache. The identical regenerated payloads
contain **65 files / 1,356,444 bytes**, SHA-256
`be3ba6102ffb7a0255d4152bc6505c5480678e354db52513b945810ddf8098e9`.
No production dependency/icon installation, public-client registration, new
inference or benchmark was run. Native PID-namespace/container behavior, POSIX
permissions, macOS, the declared minimum Node version and the previously
documented ACL/concurrent-writer and client boundaries remain unverified.
