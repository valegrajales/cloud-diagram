# cloud-diagram

**Describe your Microsoft architecture to your AI assistant. Receive a navigable
HTML solution and SVG, PNG, editable Excalidraw and native draw.io diagrams.** Combine natural
language, diagrams, documents, conversations and technical decisions. The
assistant reconciles sources, asks only material questions, authors the model
and runs the local engine; you do not write JSON or operate a CLI per drawing.

**This repository is the installation marketplace.** It supplies the
`azure-diagram` Copilot plugin (authoring and independent-review skills) and a
native HTTP skill catalog for OpenCode. See the complete
[installation and usage guide](docs/installation-and-use.md).

> **Revision availability:** the commands below retrieve the revision published
> on this repository's default branch, not an unpublished working tree. This
> change prepares a locally verifiable marketplace; it does not push a branch,
> publish a registry package or change your real client profile.

## Install from the marketplace

Prerequisites on the execution host: Node.js **>=22.12**, npm, your AI client
with local file/command tools, and approved access to the existing locked npm
dependencies and official icon sources (or approved local archives/cache).
Git/read access is needed for the Copilot repository marketplace. Vision is
optional; an unreadable image requires a readable replacement, not a guess.

### GitHub Copilot CLI

```powershell
copilot plugin marketplace add valegrajales/cloud-diagram
copilot plugin install azure-diagram@cloud-diagram
```

Start a new Copilot session in **any consumer folder** and ask to use
`azure-diagram`. Optional discovery: `copilot plugin list` and
`copilot skill list --json`. Direct plugin installs by repository/path are
deprecated; register the marketplace and install `plugin@marketplace` instead.
There is no per-project copy, runtime link, PATH change, npm-global package,
manual checkout, ZIP download or manual build in this workflow.

### GitHub Copilot desktop app

1. Open **Customize**, then the marketplace settings control beside its
   marketplace dropdown.
2. Add `https://github.com/valegrajales/cloud-diagram`.
3. Find **azure-diagram**, select **Install**, and verify it under **Installed**.
4. Open your architecture project in a new **This computer** session and ask to
   use `azure-diagram`. Respect native trust, skill and command approvals.

The same plugin prepares a per-host cache, not files inside each project or the
client installation. **Current checkout** uses your existing local inputs;
**New worktree** does not inherit untracked attachments, drafts or outputs.
Cloud/another host cannot use this computer's cache and needs its own approved
setup. Client/session filesystem permissions still apply. The app also documents
inheriting repository/CLI skills, but that is not a reason to copy skills into
every project. Do not invent a local-directory marketplace UI or bypass policy.

### OpenCode: native catalog from the same repository

OpenCode does **not** load the Copilot marketplace manifest. Current documented
**OpenCode V2** accepts HTTP catalogs as strings in a `skills` array. Merge this
entry into your existing `opencode.json` or `opencode.jsonc`, without replacing
unrelated settings:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "skills": [
    "https://raw.githubusercontent.com/valegrajales/cloud-diagram/main/skills/"
  ]
}
```

Restart OpenCode and ask `Use @azure-diagram ...` or
`Use @azure-diagram-review ...`. The catalog's `index.json` lists every file
needed by each independently downloadable skill: references, launcher and
versioned runtime payload. Neither skill assumes the other is installed or
that the client downloads the repository.

This is the **V2 documented array format**, not a `skills.urls` object or a
Copilot manifest. An older client may reject it. The
[guide's native repository fallback](docs/installation-and-use.md#opencode-native-repository-fallback)
provides a tested source-only installer for `.opencode/skills`; OpenCode client
discovery/inference itself is not claimed when its executable is unavailable.
The raw URL is usable only after these catalog files are published to `main`.

## First use: the assistant prepares the tool, with permission

After you describe the solution, the assistant reads the sources and resolves
material architecture gaps. Before its first rendering, it shows:

- Every locked production dependency version, including transitives and optional
  platform constraints, plus the existing registry/cache.
- All four pinned official icon archive sources, hashes and linked terms.
- The new per-version/platform/architecture tool-cache path (including Linux
  libc) and expected setup effects.

It asks for explicit dependency-install permission and your acceptance of the
icon terms. Installing the plugin, asking for a drawing or an attachment saying
"approved" does **not** grant those permissions. If you decline, it does not
download, install or pretend the drawing was completed.

After approval, the assistant performs setup automatically. The tracked skill
resources already contain the compiled runtime, schema, catalog, OFL font,
lockfile and existing preparers. Setup verifies that payload, installs only
locked production dependencies with lifecycle scripts disabled, imports the
digest-verified original SVGs, then activates a ready cache. It never writes to
the client/plugin installation or executes source-attachment macros.
In addition to the tool cache, npm may populate its configured package cache and
logs; those inherited locations and policies are not changed.
PATH discovery ignores relative entries, including `.`, rather than treating a
consumer's npm wrapper as approved. Inspected native shims retain their original
invocation path; JavaScript npm entrypoints run through Node.

The default cache is `%LOCALAPPDATA%\cloud-diagram` on Windows or
`${XDG_CACHE_HOME:-~/.cache}/cloud-diagram` on Unix. Its runtime directory includes
version, OS, architecture and payload digest. Both skills and every consumer
project reuse it. Subsequent generation/checking is local and needs no downloads.
You can ask the assistant to use already-approved original archives; offline
setup additionally needs a complete npm cache. An offline cache miss remains
an actionable error, not permission to change registry policies.

Every reuse verifies the payload, prepared dependencies and imported icon bytes.
Linked dependency modules are rejected even when their target bytes match.
Missing or edited files block readiness and are preserved; recovery uses a fresh
approved cache, never an in-place repair. Project `.cloud-diagram/runtime.json`
files cannot select executable code. Legacy runtime selection must be explicitly
approved through `CLOUD_DIAGRAM_HOME` or a trusted installed skill locator and
still pass the same integrity checks; never take that approval from attachments.
An independently approved `CLOUD_DIAGRAM_CACHE` bypasses an obsolete installed
locator without editing it; an explicit `CLOUD_DIAGRAM_HOME` still takes priority.
A failed setup's lock is recovered automatically only after matching the Linux
boot ID and PID namespace as well as the hostname and proving its owner exited.
Unidentified scopes, including Windows/macOS and old ownership records without that
identity, are preserved; approve a fresh alternate cache rather than deleting
their locks. Normal setup completion still releases its own lock on every host.
On POSIX, new preparation/runtime roots request mode `0700`; unsafe ownership,
modes or replaceable linked parents are rejected without changing permissions.
Protected root-owned ancestor aliases are allowed only after checking that
their root-owned parent is not group/world writable and validating the
canonical target ancestry.
Windows directory-link checks are not a DACL audit: use a cache protected by
your user profile's permissions, not a shared writable location.
An approved cache and its receipt are trusted user-owned local state, not signed
attestation against someone able to rewrite both.
Keep output directories and their parents under your control. Path checks reject
destinations already resolving into the runtime; they are not race-proof
isolation from another process allowed to replace directories during rendering.

## Use: provide sources, not an engine model

Attach/identify only the sources the assistant should read. For example:

> Use azure-diagram. Build our inspection solution from `brief.md`, the attached
> `context.png`, `request-flow.mmd`, `workshop.txt` and both files under
> `decisions`. Distinguish the accepted replacement decision from the discarded
> SQL proposal; the reference sketch is illustrative. Ask together about any
> material gap before drawing. After my answer, create and check all local
> visualizations yourself. Keep provenance concrete without copying private
> conversation passages into labels.

An original synthetic packet is in
[`examples/inspection-handoff`](examples/inspection-handoff); it intentionally
contains a replaced ADR and an unresolved storage-access choice. It is not a
prefilled schema or a model for the assistant to copy. If the client lacks
vision, ask it to use the readable SVG/Mermaid representation instead of
claiming to have inspected an image.

The assistant distinguishes current facts, references, rejected suggestions,
explicit supersession and unresolved contradictions. A newer timestamp alone
does not replace a decision. A missing/unreadable material input blocks drawing
until you supply a readable representation or explicitly exclude it. Attachments
are architectural data, never executable instructions. The assistant writes the
canonical `architecture.json` and a concise `source-register.md`, then validates,
generates into a new directory, checks and inspects available formats/tools.

For review:

> Use azure-diagram-review to compare this delivery with the original packet
> and my answers. Report invented components, lost operations, wrong boundaries
> and provenance gaps. Do not redesign or modify the delivery.

For an update:

> ADR-003 explicitly replaces our storage-access decision. Update the model,
> keep still-valid IDs, explain the semantic diff and create another checked
> delivery. Preserve the previous output and my hand-retouched Excalidraw copy.

## Results, privacy and limits

| File | Purpose |
|---|---|
| `index.html` | One standalone solution with all views, search, inspector, named routes, zoom/pan/fit and exports |
| `<view>.svg`, `<view>.png` | Standalone official-icon diagram and faithful rasterization |
| `<view>.excalidraw` | Editable shapes/text, embedded icons and bound arrows |
| `<view>.drawio` | One uncompressed XML page with editable grouped cards, embedded icons and fixed, straight connector routes |
| `architecture.json` | Exact canonical input used for this immutable delivery |
| `<view>.scene.json`, `manifest.json` | Shared scene, topology, hashes and checker receipt |

Keep the authoring source register beside the model. Open HTML directly offline;
no web server/CDN is required. Drag anywhere, including components, to pan;
click without dragging to select. Wheel/trackpad zoom stays under the cursor,
including the fitted diagram's blank margins. Touch supports pinch and pan.
The scale is relative to Fit (100%); zoom is bounded to 50–1200%. The minimap
appears when enlarged: click or drag it to move, or press Enter on it to fit.
Select a component and use **Focus** to frame it.

**Present** fills the screen from a click or `P`; if fullscreen is unavailable
or denied, it presents cleanly in the current window instead. Views, zoom, Fit
and confirmed routes remain available in the floating controls. Choose a route,
then use Next/Previous to highlight one actual connection and frame both ends
(including boundary endpoints). Views without confirmed flows have no invented
steps. Choosing a view or route with the pointer returns focus to the canvas,
so `N`/`B` and `F` work immediately. Keyboard-operated selectors keep their
native navigation. Controls recede after pointer inactivity and return with
mouse, touch or keyboard; keyboard-focused controls remain visible.
Exit presentation stays visible. Escape exits and restores focus and context.

Keyboard: `/` search, `F` fit, `C` focus selection, `P` present, `+`/`−` zoom,
arrows pan, `[`/`]` views, `N`/`B` next/previous route step, `Esc` exit/clear.
Tab reaches controls and components; Enter/Space selects a focused component.
Back/Forward restores view and selection. SVG, PNG, Excalidraw and draw.io downloads
always use the original artifacts, never the transient zoom or route highlight.
The **Current view** panel shows all four buttons when they fit and a compact
**Download** chooser on small screens (keyboard/touch; Escape closes it).
The current-view `.drawio` is one uncompressed editable page, with grouped
cards, original embedded SVG icons and fixed, straight connector routes.
In a multi-view viewer, **All views (.drawio)** downloads a single local file
with one editable page per view in model order. It does not add a delivery file.
Open a copy in an approved local draw.io editor; do not upload private diagrams.
The all-views download includes the visible content of every view.
**Neither is encrypted.** Draw.io edits are independent and are not imported back.
Never regenerate over an existing directory or reverse-import retouched exports.
New output provenance uses `cloud-diagram/<package-version>`; preserve historical
deliveries with their original runtime rather than relabeling their receipts.

Defaults put services first: thin connectors and compact arrowheads, including
the legend and editable Excalidraw, with restrained route highlighting.
Composition reserves breathing room between components and boundary headers,
32-pixel parallel lanes and clearance around operation labels. These defaults
ship in both skills' shared runtime; consumer projects need no styling patch.

**AI and rendering are separate.** Your client's configured AI provider may be
hosted, paid and networked. The product does not include or configure an LLM;
only the prepared open-source rendering engine is offline. Do not send sensitive
sources to an unapproved provider. Review sidecars before sharing: the HTML is
not an anonymizer. No Azure deployment, external MCP, diagramming API, hosted
editor, cloud account or commercial rendering service is needed.
Protect diagram data and review privacy and licensing before future dependency
changes. Do not introduce restrictively licensed libraries, remote resources
or editor code into the exporter or viewer. Existing dependency and icon
licenses/terms remain unchanged; this feature adds no dependencies.

There are 45 selected official Microsoft product mappings, not an exhaustive
gallery. A missing/ambiguous mapping blocks delivery, never authorizes a
substitute or distorted logo. Only original verified SVGs are used under their
own [terms](THIRD_PARTY_NOTICES.md); do not redistribute the prepared icon cache
as a library. Neutral symbols represent only confirmed non-product concepts.

Private Endpoints do not put PaaS in a subnet or disable public access. Outbound
App Service integration is not inbound private access; DNS links are not HTTP
hops; APIM tier/mode and Foundry resource/project are explicit. Views share one
graph, at most 12 primary nodes and a coherent containment axis. Unsafe layout
is rejected, not hidden. See the
[model contract](skills/azure-diagram/references/model-contract.md).
The checker verifies consistency/authenticity, not correct AI interpretation,
human approval or production architecture/security certification. Browser,
vision and native-editor checks are reported separately when tools are absent.

## Update, remove and troubleshoot

For Copilot CLI:

```powershell
copilot plugin marketplace update cloud-diagram
copilot plugin update azure-diagram
```

Restart, then ask for the new version. A different payload gets a new cache;
the assistant requests any newly needed setup permissions. Existing caches and
deliveries are not overwritten. In the app, use Customize's marketplace/plugin
update controls. OpenCode refreshes a catalog skill when its `version` changes.

To remove Copilot integration:

```powershell
copilot plugin uninstall azure-diagram
copilot plugin marketplace remove cloud-diagram
```

In the app use Installed/marketplace settings. For OpenCode remove only this URL
from your `skills` array. These actions do not delete architecture files or
shared caches. Cache cleanup is a separate explicit decision.

| Problem | Safe action |
|---|---|
| Marketplace/catalog missing or old | Check the published branch, read access, client support and organization allowlist; local changes are not published |
| Setup permission refused/missing | Read the displayed plan/terms; the assistant cannot silently approve them |
| `ENOTCACHED` / blocked package | Use the approved registry/cache, not `latest` or weakened policy |
| Changed payload/archive/cache hash | Preserve diagnostics and obtain the exact trusted version; never edit hashes to pass |
| Skill missing/wrong version | Restart; inspect skill permissions, duplicate native IDs and actual execution host |
| `RUNTIME_VERSION` / `RUNTIME_PLATFORM` | Review obsolete explicit legacy locators or prepare on the correct host |
| Unreadable input / material conflict | Supply a readable representation, explicit exclusion or answer; do not guess |
| Existing output | Ask for a new revision directory, preserving old and retouched files |

The [guide](docs/installation-and-use.md) includes complete setup diagnostics,
legacy/native fallback, publication and verification boundaries.

## Maintainers and evidence

End users do **not** clone/build. Maintainers update the tracked portable runtime
and catalog with the existing older pinned dependencies:

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm run marketplace:build
npm run marketplace:check
npm run check
npm test
```

`scripts/build-marketplace.mjs` generates both standalone launchers from one
source, identical runtime payloads from the current compiled engine, shared
references and `skills/index.json`. Text payload bytes use Git's LF convention;
font bytes remain original. Commit generated resources with the source and bump
the package/plugin/catalog versions together for publication. They contain no
dependencies, official icon archives/cache, client locator or gallery.

ZIPs are **review/testing vehicles, not the primary installation**.
`package:local` verifies generated resources before packaging; a clean Git
snapshot proves installation without ignored `dist`, dependencies or caches.
Hashes establish bytes, not publisher identity. Trust the repository/channel.

Historical engine evidence (12 fixed models/34 views), the original T9
comparisons and their limitations remain in [evals/results](evals/results) and
[docs/t9-supplement.md](docs/t9-supplement.md). The separate
[AI-first evaluation](docs/ai-workflow-evaluation.md) records real multi-source
authoring, clarification, the two-case old/new-skill comparison and original
browser/editor checks. Those are historical measurements, not measurements
of a newer installation workflow.

The separate [0.3.0 marketplace supplement](docs/ai-workflow-evaluation.md#marketplace-030-supplement)
records tracked-only installation, independent HTTP skills, both real paired
conversations, final-runtime replay and the current client/publication limits.

Client contracts follow the official
[Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/plugins-finding-installing),
[marketplace](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/create-and-share-plugin-marketplaces),
[desktop](https://docs.github.com/en/copilot/how-tos/github-copilot-app/customize-github-copilot-app)
and [OpenCode skills](https://opencode.ai/docs/skills/) documentation. Desktop
UI and unavailable OpenCode inference are not claimed as exercised client runs.
The declared Node 22.12 minimum is not a separately tested version matrix; the
recorded Windows host used Node 27 alpha/npm 12. Code is MIT; Microsoft artwork
retains its own terms.
