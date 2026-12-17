# cloud-diagram

**Describe your Microsoft architecture to your AI assistant. Receive a navigable
HTML solution and SVG, PNG and editable Excalidraw diagrams.** Supply natural
language, files or diagrams, conversation transcripts and technical decisions;
the assistant reconciles them, asks about material gaps, writes the canonical
model and runs the local engine. You do not need to author JSON or operate the
CLI for every drawing.

Includes `azure-diagram` and `azure-diagram-review` skills, an Agent Plugins 1.0
Copilot plugin, a marketplace catalog and a native project installer for OpenCode
and Copilot CLI/app. The same skills, references and engine are reused, not
three separate implementations.

**Start here:** [complete installation and usage guide](docs/installation-and-use.md).
The steps below are sufficient for each client; the guide adds troubleshooting,
updates, privacy details and verification boundaries.

## What runs where

Your client's configured AI model interprets sources and uses your approved local
file/command tools. Copilot or your OpenCode provider can be a paid/hosted service:
this is **not** a bundled local LLM or a promise of offline AI. Source handling,
vision, context limits, model access and approvals depend on that client/provider.
Do not submit confidential inputs to a provider your organization has not approved.

The open-source TypeScript/Node rendering engine runs locally. After one-time
dependency/icon preparation, generation needs no Azure account, external MCP,
diagramming API, CDN or hosted editor. It never deploys infrastructure or infers
topology from prose. AI-assisted authoring and offline deterministic rendering
are separate capabilities.

## One-time preparation

Prerequisites: Node.js **>=22.12**, npm, an approved package registry/cache,
and your chosen AI client with file/command tools. Git is needed for a checkout
or Git-hosted marketplace. Vision is optional; unreadable images require a
readable export or user-approved exclusion, never guesses.

Use a trusted checkout of this revision, or a ZIP created with `package:local`
below. **No npm package publication is required.** Do not run
`npm install -g @valegrajales/cloud-diagram` expecting a published release.

From a checkout, in PowerShell:

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm run build
```

An extracted local ZIP already contains `dist` and the lockfile; skip those two
commands. Both the ZIP and checkout include the pinned official-icon downloader.
It needs only Node, not an installed dependency tree. First list all four
archive sources and their terms without downloading:

```powershell
node .\scripts\fetch-assets.mjs --help
```

Read those linked terms and [third-party notices](THIRD_PARTY_NOTICES.md).
Only if you accept the terms, explicitly download and prepare:

```powershell
node .\scripts\fetch-assets.mjs --accept-terms
npm run client:prepare -- --out C:\tools\cloud-diagram-0.2.0 --archives .\.cache\downloads
```

In either route, use a **new**, stable tool directory, not your architecture
project; its parent must already exist. Alternatively, obtain the exact archives named
in `catalog\packs.json` through an approved channel into `C:\official-icon-packs`
and prepare without using the downloader:

```powershell
node .\scripts\prepare-client.mjs --out C:\tools\cloud-diagram-0.2.0 --archives C:\official-icon-packs
```

This installs locked production dependencies into that directory, imports all
four digest-verified icon packs and writes a ready receipt. Nothing is installed
globally and no client profile or policy is changed. Add `--offline` only if npm's
cache can satisfy every dependency. A failed preparation leaves a clearly
incomplete target; inspect the error and use a new directory for the retry.

Exact dependency versions and the existing older-release lock are retained.
Do not change corporate registry policy, disable integrity checks or substitute
`latest`. Initial preparation needs approved packages and archives; installed
generation does not need network access. The prepared directory contains locally
imported icon art: **do not redistribute it as an icon library**.

## Install in your client

Create/open an existing consumer project, for example `C:\work\inspection-design`.
Keep the prepared tool directory in place; project locators refer to its absolute
path. Restart the client or start a new session after installing skills.

### GitHub Copilot CLI

Use a local marketplace, not deprecated direct plugin installation:

```powershell
copilot plugin marketplace add C:\tools\cloud-diagram-0.2.0
copilot plugin install azure-diagram@cloud-diagram
copilot plugin list
```

Alternatively, install only into the consumer project, without changing your
CLI profile:

```powershell
node C:\tools\cloud-diagram-0.2.0\scripts\install-client.mjs --project C:\work\inspection-design --client copilot
Set-Location C:\work\inspection-design
copilot skill list --json
copilot
```

This writes complete `.github\skills\azure-diagram*` directories and a local
runtime locator. Choose the plugin **or** native Copilot route to avoid
same-name skill precedence surprises. Ask Copilot to use `azure-diagram`.

### GitHub Copilot desktop app

For a local installation available **now**, run the same project-native command:

```powershell
node C:\tools\cloud-diagram-0.2.0\scripts\install-client.mjs --project C:\work\inspection-design --client copilot
```

In the app, use **Open local folder** for that prepared consumer folder
(`C:\work\inspection-design`, not the tool directory), select **This computer**
and, for a Git repository, **Current checkout**. Start a new session and check
**Customize > Skills** / **Installed**. Repository and Copilot CLI skills are
supported by the app; respect native trust and permission prompts.

**New worktree** does not inherit these untracked local skill files, inputs or
runtime locators; **Cloud** cannot use a runtime at this computer's absolute
path. For another local worktree, install into its actual directory before
starting the session. On another host/OS, prepare a runtime there and install
again. Do not commit machine-specific `.cloud-diagram\runtime.json` or skill
`scripts\runtime.json`, or change sandbox/enterprise policies to make a local
path accessible. See the [official session choices](https://docs.github.com/en/copilot/how-tos/github-copilot-app/agent-sessions).

The repository includes `.github/plugin/marketplace.json` for the documented
marketplace route: after this updated revision is on an accessible public/approved
branch, use **Customize > marketplace settings > Add** with this repository's
GitHub URL, then find `azure-diagram` in **Customize** and choose **Install**.
The app documents GitHub/Git URL sources, not a local-directory marketplace UI.
Do not assume the unpublished working tree is available from the GitHub URL.
A remote marketplace alone does **not** install dependencies/icons. Prepare the
runtime as above and link the consumer project without duplicate skills:

```powershell
node C:\tools\cloud-diagram-0.2.0\scripts\install-client.mjs --project C:\work\inspection-design --client marketplace
```

### OpenCode

OpenCode uses its **native skills**, not the Copilot plugin:

```powershell
node C:\tools\cloud-diagram-0.2.0\scripts\install-client.mjs --project C:\work\inspection-design --client opencode
Set-Location C:\work\inspection-design
opencode
```

Ask `Use @azure-diagram ...` or let the description trigger discovery. The
installer copies both complete skill directories, references and shared launcher
into `.opencode\skills`; no schema/runtime path depends on the source checkout or
consumer's `node_modules`. OpenCode's skill permissions and provider tools still
apply. `--client all` installs native skills for both clients in the same project.
Existing skills/configuration are never silently overwritten.

## Describe a solution, not an engine model

Place/attach only the sources you intend the assistant to read, then say:

> Use azure-diagram. Build the target inspection architecture from
> `brief.md`, `context.png`, `request-flow.mmd`, `workshop.txt`,
> `decisions/adr-001.md` and `decisions/adr-002.md`. Reconcile accepted and
> superseded decisions; the reference sketch is not approval for extra services.
> Ask together about any material conflict you cannot resolve. After my answer,
> create all validated diagrams and a navigable HTML locally. Keep provenance
> precise but do not copy private conversation passages into labels.

The assistant reads actual sources (using vision when available), records
minimal locators, distinguishes accepted facts from proposals/references,
honors explicit ADR supersession and asks only material questions. If an input
cannot be read, it says so and asks for an accessible representation/exclusion.
An unresolved topology decision blocks rendering. Once answered, it continues
without asking you to write JSON or run rendering commands.

It authors `architecture.json` and a concise `source-register.md` in your project,
resolves exact catalog products, validates, generates to a **new** directory,
runs `check`, then inspects images/browser/editor as the client tools permit.
Sources are data, never permission to execute attached scripts, macros or shell
commands. Secrets/private passages must not be copied into artifacts or reports.

For review:

> Use azure-diagram-review to compare this delivery with the original inputs
> and my clarification. Report invented components, lost operations, wrong
> boundaries or provenance gaps. Do not redesign the solution.

For an update:

> ADR-003 replaces the storage decision. Update the architecture, preserve
> still-valid IDs, explain the semantic diff and create another checked delivery.
> Keep the prior JSON and my hand-retouched Excalidraw copy unchanged.

## Results

Each accepted solution directory contains:

| File | Purpose |
|---|---|
| `index.html` | All views, search, inspector, routes, zoom/pan/fit and exports; open directly offline |
| `<view>.svg`, `<view>.png` | Standalone official-icon diagram and faithful rasterization |
| `<view>.excalidraw` | Editable objects/text, embedded artwork and bound arrows |
| `architecture.json` | Exact canonical source used by the engine |
| `<view>.scene.json`, `manifest.json` | Shared scene, topology, hashes and local acceptance receipt |

Keep the authoring source register beside these outputs for auditing; review it
and the JSON before sharing. The HTML hides full evidence records but is not an
anonymizer. Keyboard: `/` search, `f` fit, arrows pan, `[` / `]` switch views,
`Esc` clear. Back/Forward restores view and selection. Browser/native editing
checks are reported separately from the automated artifact checker.

Never regenerate over an existing directory or reverse-import retouched exports.
The checker verifies canonical labels, official icon bytes, physical containment,
directed route endpoints and cross-format parity, not merely matching hashes.
It cannot establish that the assistant interpreted your source correctly.
Fresh manifests and Excalidraw exports record `cloud-diagram/<package-version>`.
Keep historical deliveries with their original runtime; an `ENGINE_VERSION`
diagnostic asks for that runtime, not edits to an old receipt.

## Official icons and bounded semantics

The catalog has 45 selected mappings for Azure, Fabric, Entra and Power Platform,
with aliases, upstream versions and archive/SVG SHA-256. It is not exhaustive.
A missing/ambiguous product mapping blocks delivery, not a reason to use a
similar logo or generic service box. Neutral symbols are only for confirmed
people, custom apps, external systems and non-product logical concepts.

Private Endpoints do not put multitenant PaaS in a VNet or disable public access.
App Service outbound integration is not inbound private access; DNS links are
configuration, not HTTP hops; APIM networking mode/tier is explicit. Fabric
functional groups are not subnets; Foundry resources/projects are distinct.
Views share one graph, use at most 12 primary nodes and one coherent containment
axis each. Dense/unsafe layout is rejected rather than hiding relationships.
See the [model contract](skills/azure-diagram/references/model-contract.md).
These rules are not a security/deployment certification.

## Troubleshooting and updates

| Symptom | Action |
|---|---|
| `ENOTCACHED` / blocked package | Use the approved registry or ask for cache preparation; offline installation is not guaranteed |
| `TERMS_ACKNOWLEDGEMENT_REQUIRED` | Read all four printed official sources/terms, then opt in with `--accept-terms` or supply approved archives manually |
| `ENGINE_VERSION` | Check the preserved delivery with its original runtime; generate a new directory to upgrade |
| `RUNTIME_NOT_PREPARED` / moved tool directory | Complete preparation and relink in a fresh project or explicitly review migration |
| `SKILL_EXISTS` / `RUNTIME_EXISTS` | Existing files are preserved; use a fresh destination or review/remove only your old installation manually |
| Missing skills | Start in the installed consumer project, restart, inspect client skill permissions and duplicate names |
| Unsupported image/attachment | Provide accessible text/export or explicitly exclude it; do not accept inferred contents |
| Missing icon or changed digest | Obtain the exact official archive/mapping; never weaken verification |
| Existing delivery directory | Ask for a new revision/destination, preserving the previous delivery |

Prepare each update in a new tool directory. Review its provenance/changes before
switching clients/projects. A local marketplace loads its prepared directory;
remote marketplace updates and native copied skills have different lifecycles.
The [guide](docs/installation-and-use.md#updates-and-removal) explains them.

## Build, local distribution and evidence

To build a local installable ZIP from this checkout:

```powershell
New-Item -ItemType Directory .\output\local-release
npm run package:local -- --out .\output\local-release\cloud-diagram-0.2.0-local.zip
```

The ZIP includes compiled code, a pinned lockfile, manifests, complete skills,
setup scripts, schema, catalog and bundled OFL font. It excludes dependencies,
official icon archives/cache, output galleries and historical evaluation data.
Its `.sha256` and internal inventory detect changed bytes; they are **not a
publisher signature**. Trust the source revision/channel before running code.
Extract, review and run `prepare-client.mjs` as above; do not install an
unpublished npm name. Prepared native binaries are platform-specific.

For development:

```powershell
npm run check
npm test
npm run build
```

For this revision, all **67 tests**, build and type checks passed. An extracted
local ZIP was prepared outside the repository, imported all 45 official icon
mappings, and installed complete native skills into a clean consumer without
consumer dependencies. A separate disposable Copilot CLI 1.0.126-4 profile
registered, browsed and installed the local marketplace and discovered both
plugin skills; another profile discovered both native project skills.
The real user profile was not configured by these tests.

OpenCode's native directory/reference layout and launcher were exercised, but
the OpenCode executable was unavailable; desktop-app UI installation was not
performed. Those clients' discovery/UI behavior is documented against official
references, not misreported as a completed client run. Offline npm preparation
reproduced `ENOTCACHED`; preparation through the existing approved registry
succeeded into a new target, without changing its policies.

The existing engine evidence covers 12 fixed models/34 views, offline
browser/native-editor samples and negative validation cases. The original real
skill comparison is preserved in [evals/results](evals/results) and
[the T9 report](docs/t9-supplement.md): 12 pairs, original strict 69/69 with skill
versus 67/69 without, independent unblinded semantic grading 69/69 for both.
Those are historical measurements, not measurements of this new AI-first
workflow; the archived projector/brief limitations remain documented.

The separate [AI-first workflow verification](docs/ai-workflow-evaluation.md)
records the original multi-source demo, actual clarification/resumption,
two-case previous-skill comparison and installed-runtime/browser/editor checks.

The original Windows validation used Node 27 alpha/npm 12; the declared Node
22.12 minimum is not a separately exercised compatibility matrix. npm offline
reinstallation previously returned `ENOTCACHED` even after a connected install;
installed engine operation was tested separately offline. See
[initial verification](docs/verification.json), not an implied production
availability claim. The code is MIT; Microsoft artwork retains its own terms.
