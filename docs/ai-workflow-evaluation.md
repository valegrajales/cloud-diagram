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
