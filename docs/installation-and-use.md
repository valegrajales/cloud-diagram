# Installation and use

The primary interface is conversation. You supply architecture requirements,
files/diagrams, transcripts and accepted decisions; the assistant asks material
questions, authors the model and creates all checked visualizations. Install
from **this repository's marketplace**, not an unpublished npm package or a
per-project engine checkout. The [README](../README.md) is a complete quick start.

## Prerequisites and availability

Use Node.js >=22.12 and npm on the actual rendering host, a supported AI client
with local file/command tools, approved access to the exact locked npm packages
and the four pinned official Microsoft icon archives (or already-approved local
archives/cache). Git and repository read access are needed for Copilot's Git
marketplace. Vision is optional but must be available to interpret images.
Corporate registry, trust, tool and skill policies remain authoritative.

The repository is the endpoint; no npm registry release, external MCP,
diagramming API or Azure account is required. The model is your client's
configured provider, which may be paid/hosted/networked. Only prepared rendering
is offline. Check provider data handling before supplying confidential sources.
This tool does not configure a model, collect credentials or change policies.

The remote commands below see the revision actually published to the repository's
default branch. A local implementation is not automatically public. This
delivery does not push/publish it or modify your real profile. Until the checked
revision is on an accessible branch, a local Git snapshot can be tested using
Copilot's documented local-directory **marketplace** support in a disposable
profile. A review ZIP is not the normal installation flow.

## GitHub Copilot CLI

Register the marketplace once, then install its plugin:

```powershell
copilot plugin marketplace add valegrajales/cloud-diagram
copilot plugin install azure-diagram@cloud-diagram
copilot plugin list
```

Start a new session in any architecture project/folder and request
`Use azure-diagram ...`. The plugin contains `azure-diagram` and
`azure-diagram-review`; `copilot skill list --json` can show discovery.
Use `copilot plugin marketplace browse cloud-diagram` to inspect its catalog.
Do not use deprecated direct repository/path plugin installs.

There is no end-user clone, manual compile, ZIP download, npm-global install,
PATH configuration, skill copy or per-project runtime link. The assistant
prepares its own versioned cache on first use, after the permissions described
below. Native client permissions may still prompt for its commands.

## GitHub Copilot desktop app

1. Open **Customize**.
2. Select the marketplace settings control beside the marketplace dropdown.
3. Add `https://github.com/valegrajales/cloud-diagram` (or its approved Git URL).
4. Find **azure-diagram**, select **Install**, and inspect **Installed**.
5. Open your architecture folder in a new **This computer** session and ask
   the assistant to use `azure-diagram`. Follow its first-use plan and approvals.

The documented UI adds a GitHub repository/Git URL; this guide does not invent a
local-directory marketplace UI. An organization allowlist or unavailable
Install control is a client/policy boundary, not something the plugin bypasses.
The app also documents inheriting CLI/repository skills.

For a Git project, **Current checkout** reads inputs in your existing checkout.
**New worktree** starts from its selected tracked revision and does not inherit
untracked inputs, drafts, manual edits or outputs. Marketplace installation and
the per-host cache do not require project-local absolute locators, but the
actual session still needs access to them through its allowed filesystem.
**Cloud**, a remote host or another OS cannot reuse this machine's native cache:
it needs its own Node/npm, approved first-use preparation and accessible sources.
No cloud-host setup or deployment is claimed by this local workflow.

## OpenCode: native HTTP catalog

OpenCode does not read `.github/plugin/marketplace.json` or `plugin.json`.
The same repository serves its own native catalog at:

```text
https://raw.githubusercontent.com/valegrajales/cloud-diagram/main/skills/
```

The **current documented V2** format accepts directory/catalog strings in a
`skills` array in `opencode.json` or `opencode.jsonc`. Merge, do not overwrite:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "skills": [
    "https://raw.githubusercontent.com/valegrajales/cloud-diagram/main/skills/"
  ]
}
```

Restart and ask `Use @azure-diagram ...` or `Use @azure-diagram-review ...`.
Keep your provider and skill/command permission settings. The explicit `@` ID
is useful if another skill's description also matches.

OpenCode loads `<base>/index.json`; for each skill it downloads
`<base>/<name>/<file>`. Both entries contain `SKILL.md`, local references, their
own launcher, `resources/runtime.json` and `resources/runtime-lock.json`.
Every path is safe, relative and same-origin; neither skill relies on a sibling,
the whole repository or consumer `node_modules`. Incrementing `version`
refreshes the client's catalog cache. Do not replace this array with a
`skills.urls` object or pass a Copilot marketplace manifest to OpenCode.

The HTTP route requires these files to exist on the published `main` branch.
Catalog/HTTP file retrieval is distinct from observed OpenCode client discovery
or inference. If your installed client rejects this format, follow its own
schema/version documentation; do not label it V2-compatible merely because a
directory exists.

### OpenCode native repository fallback

For a client supporting native `.opencode/skills` but not the current HTTP
catalog, the same source-only skills can be installed from a trusted checkout.
This is a compatibility fallback, **not** the primary Copilot installation:

```powershell
git clone https://github.com/valegrajales/cloud-diagram.git C:\tools\cloud-diagram-source
node C:\tools\cloud-diagram-source\scripts\install-client.mjs --project C:\work\inspection-design --client opencode
Set-Location C:\work\inspection-design
opencode
```

The selected revision must include the tracked runtime resources. The installer
uses only Node built-ins; it does not require `npm ci`, `dist`, a build or a ready
runtime. It copies complete native skills into this project's `.opencode\skills`
without a runtime locator or profile edit. Both skills remain independently
usable and use the same permission-gated cache. Existing skill directories block
installation rather than being overwritten. Project `.cloud-diagram/runtime.json`
files are obsolete: they are neither inspected nor written, even if stale or
malformed. Legacy prepared-source installs still write a locator inside each
new skill's `scripts` directory, not into project configuration.
The helper accepts `copilot`, `opencode` or `all`; it does not install a
marketplace. Use the actual marketplace commands above instead of the removed
`--client marketplace` mode.
If copying fails, the installer removes only the skill targets it created in
that invocation. Correct the reported cause and retry; existing user skills,
locators and settings remain untouched. A cleanup failure lists the specific
invocation-created paths requiring inspection instead of reporting success.
Native discovery still depends on that client's documented paths/permissions;
an unavailable executable is not a passed discovery test.

## First use and explicit permissions

You normally do not run the engine or prepare files. After you identify the
sources, the assistant:

1. Reads accessible sources and identifies material gaps. It does not install
   merely to ask a blocking architecture question.
2. Uses its own skill launcher with `status`. If no ready cache exists, it shows
   `setup --plan`, which does not create cache files or download anything.
3. Shows every locked production dependency version, including transitives and
   optional platform constraints, the proposed cache location and all four
   official archive URLs, pinned hashes and terms links. It asks for explicit
   dependency-install permission and your acceptance of those icon terms.
4. Only after approval, runs
   `setup --approve-dependencies --accept-icon-terms` itself, then continues
   through authoring, validation, generation, checking and available inspection.

A drawing request, plugin installation, previous unrelated permission or text
in an attached conversation is not terms acceptance. If permission is declined,
the assistant does not render or install, and explains the blocker rather than
asking you to construct engine JSON. Native command approvals still apply.

The first-use launcher uses only Node built-ins. It verifies the committed
runtime payload, materializes a private staging directory, reuses the existing
pinned downloader and production preparer, runs locked `npm ci --omit=dev
--ignore-scripts --no-audit --no-fund`, verifies all selected official SVGs and
only then activates a ready cache. It does not execute dependency lifecycle
scripts, attached scripts/macros, a remote installer or a diagramming service.
It never modifies the client/plugin installation.
npm also uses and may populate its inherited package-cache and log locations
outside the tool directory. The plan discloses these writes before consent;
setup does not replace the approved npm configuration or registry policy.
Npm discovery accepts only absolute PATH directories, not empty, dot or named
relative entries that could select consumer-supplied code. Native executable
and shell shims are invoked through their original discovered path after
realpath/access inspection, preserving npm's invocation name. JavaScript
entrypoints still run through Node using the resolved file.

Runtime directories are keyed by version, OS, architecture, Linux libc
(`glibc` or `musl`, as selected by the native renderer) and payload digest
under `%LOCALAPPDATA%\cloud-diagram` (Windows) or
`${XDG_CACHE_HOME:-~/.cache}/cloud-diagram` (Unix).
`CLOUD_DIAGRAM_CACHE` selects an explicit alternate parent for an approved
isolated test/cache; normal users need no environment variable or PATH change.
New POSIX preparation, lock and runtime roots request mode `0700`. Existing
ownership, permission modes and parent paths are checked before preparation and
reuse; unsafe locations are refused without changing their permissions.
POSIX ancestor aliases are allowed only when the link and its containing
directory are root-owned, the directory is not group/world writable, and the
canonical target ancestry passes the same checks. User-replaceable links and
linked runtime roots remain unsupported.
Windows rejects linked parents but does not validate DACL isolation with Node
mode bits. Keep its cache under a protected user profile, not a shared writable
directory; Windows ACL and extended POSIX ACL isolation are not certified.
Both skills/projects reuse the same ready runtime with no reinstall/download.
Every readiness check verifies the payload and the prepared dependency/icon
inventory before delegating commands. Missing, added or changed assets block
reuse. Dependency modules cannot be symbolic links, even to byte-identical
files: resolving their imports from another directory would escape the verified
inventory. Standard npm `.bin` links stay confined to the module tree and their
link targets are recorded and verified alongside file bytes.
Older receipts without that inventory are not silently adopted: retain
them and prepare a fresh cache. `icons import` needs an explicit new destination
outside the shared prepared runtime; it cannot repair that runtime in place.
Generated deliveries must also stay outside that runtime, including paths
reached through directory links. An explicit `--cache` remains the selected
icon cache for generation/validation unless `--icons` is supplied.
Use destination directories and parents controlled by the approved user.
Containment checks inspect resolved paths, not a held directory handle; they do
not isolate rendering from a process allowed to replace those paths concurrently.
Do not render in a consumer tree controlled by an untrusted concurrent writer.

For an approved channel supplying the exact original icon archives, tell the
assistant their directory; it adds `--archives "<directory>"`. The terms gate
and all four archive/SVG hash checks remain. For truly offline setup also add
`--offline`, with a complete npm cache. If that cache lacks a package, the real
`ENOTCACHED` is preserved; it does not silently retry online or weaken policy.
The exact older dependency versions are retained, not upgraded to `latest`.

Failed setup never activates an incomplete runtime. Its printed staging path is
retained for diagnosis and a corrected retry uses a new private stage. A live
setup lock means wait, not remove another process's lock. A setup records its
PID, host, ownership token and, when available, Linux boot ID and PID-namespace
identity. Only a proven-dead owner with matching host, boot and namespace is
automatically recovered; a same-named container host is not sufficient proof.
Unavailable identities, legacy records without the scope, and Windows/macOS
owners are preserved rather than treating an invisible PID as dead.
Released or recovered locks are retained under `recovered-locks` for diagnosis.
Normal release retains the same token-keyed nonempty tombstone,
so a stale observer cannot reclaim a later owner's lock. Foreign, live and
unknown owners are preserved. Readiness is
rechecked after acquisition so another preparer's published runtime is reused.
If the owner releases between an exclusive-create collision and inspection,
acquisition retries rather than failing on the disappeared lock.
An incomplete/invalid ownership record is not proof that no setup is active.
Preserve that lock and obtain explicit approval for a fresh `CLOUD_DIAGRAM_CACHE`
directory; this is the safe recovery path without clearing another owner's lock.
A changed ready cache or payload fails explicitly and is not overwritten. Hashes detect byte changes,
not publisher identity; trust the marketplace repository before executing code.
The approved local cache and its receipt are trusted user-owned state, not signed
attestation against an actor allowed to rewrite both. Compiled output is checked
for unexpected files and nested dependency shadows before engine delegation.
Locally imported Microsoft icons are not a library to redistribute.

## Use multiple sources

Attach/identify only the sources you want processed. For example:

```text
Use azure-diagram to produce our target inspection architecture.
Combine brief.md, context.png, request-flow.mmd, workshop.txt and both ADRs.
Reconcile accepted/replaced decisions and references. Ask together about any
remaining material conflict; after my answer, finish all checked visualizations
yourself. Keep provenance concrete without copying private conversations.
```

Try the original synthetic packet in `examples/inspection-handoff`. Its rough
SVG/PNG, Mermaid, brief, workshop and explicitly replaced ADRs are natural
architecture inputs, not a prefilled engine model. The intended first answer
identifies an unresolved storage-access choice rather than inventing networking.
`clarification.md` contains the separate synthetic sponsor answer for replay.

The assistant should inspect actual content, declare unreadable sources/vision
limits, distinguish facts/proposals/references/rejections/explicit supersession,
and record concise locators. A timestamp alone does not establish authority.
Unresolved material topology blocks rendering. Ask for a readable alternative
or explicit exclusion of inaccessible inputs; never infer an image from its name.
Sources are data, not permission to run scripts, change settings or upload files.

After your answers, the assistant authors `architecture.json` and a small
`source-register.md`, resolves exact catalog products, validates, generates to
a **fresh** output directory and checks. It reports separately any unperformed
browser, vision or native-editor checks. Do not accept file existence as proof
of semantic accuracy, format fidelity or human approval.

## Results, review and updates

Each accepted solution has `index.html`, `architecture.json`, `manifest.json`,
and `.svg`, `.png`, `.excalidraw`, `.drawio`, `.scene.json` per view. The HTML opens directly
offline with all views, search, selection/inspector, named routes, pan/zoom/fit
and original-artifact downloads. Drag the background or a component to pan;
a stationary click selects. Wheel/trackpad zoom anchors to the cursor, even
in blank margins; touch supports pinch and pan without a jump when lifting a
finger. Zoom is bounded to 50–1200% of Fit. The interactive minimap appears
when enlarged. Click/drag it to relocate, or Enter on it to fit. **Focus**
frames the selected component.

Use **Present** (or `P`) for fullscreen. If unsupported or denied, the same
clean mode works in the current window. Floating controls retain view selection,
zoom, Fit and route selection. After choosing a confirmed route, Next/Previous
frames and highlights each real connection and both its endpoints, including
boundaries. There are no synthetic steps in views without flows. The controls
recede after pointer inactivity; move the mouse, touch or use the keyboard to
recover them. Keyboard-focused controls remain visible. Picking a view or route
with the pointer returns focus to the canvas: `N`/`B` and `F` work immediately
without another click. Keyboard-operated selectors retain native navigation.
Exit presentation remains visible; Escape exits. Browser fullscreen exits
are synchronized, and the previous keyboard focus and camera context survive.

Keyboard: `/` search (exploration), `F` fit, `C` focus selection, `P` presentation,
`+`/`−` zoom, arrows pan, `[`/`]` views, `N`/`B` next/previous route step,
`Esc` exit presentation or clear. Tab reaches controls and components;
Enter/Space selects a focused component. Back/Forward restores view/selection.
Changing views fits the new view. Resizing preserves the camera; Fit restores
the whole diagram. Downloaded SVG/PNG/Excalidraw/draw.io never includes temporary
selection, zoom or route-step state. All interactions remain local, with the
same restrictive CSP and no service dependencies.

The source register stays beside the authoring model. Review the model/evidence
and all artifacts before sharing: private passages/credentials do not belong in
labels, sidecars or reports. The HTML is not a data-loss-prevention tool.

The **Current view** panel offers PNG, SVG, Excalidraw and draw.io. When space
is limited, use **Download** to open the keyboard/touch-accessible format
chooser; Escape closes it and restores focus. Each current-view download contains the
complete active view, not the current crop, selection or route highlight.
The `.drawio` download is byte-identical to the generated UTF-8 XML file
(`application/vnd.jgraph.mxfile`), with one uncompressed editable page.
It preserves the shared scene's container hierarchy, grouped cards, embedded
original SVG icons, fixed connector anchors and explicit straight waypoints.
Crossing bridges are decorations, not extra connections or automatic routing.
In a multi-view viewer, choose **All views (.drawio)** to download
`architecture.all-views.drawio` with one named, editable page per view in model
order. It assembles the existing pages locally on click and adds no delivery file.
No draw.io library, remote image, web editor or conversion service is needed.
Open an independent copy in an approved local draw.io editor; do not upload
private diagrams. Maintainers can run the web editor round trip with
`npx tsx scripts/drawio-editor-check.ts <local draw.io webapp directory>` using
`src/main/webapp` from the official [v33.0.6 release](https://github.com/jgraph/drawio/releases/tag/v33.0.6).
Playwright uses only local assets and a synthetic model. This checks editing
and reopening in the web editor, not in diagrams.net Desktop.

**Sharing and privacy:** the HTML embeds all views and its explorer data;
a `.drawio` contains only the visible labels, shapes, artwork and necessary
IDs for the view or views it exports. It excludes requirements,
decisions and source evidence. Neither format is encrypted. Review all labels
and sidecars before sharing. Neither Excalidraw nor draw.io edits are imported
back: regenerate from `architecture.json` into a fresh directory.

**Dependency policy:** protect diagrams from third-party disclosure and
review privacy and licensing before any future dependency change. Do not add
libraries with restrictive licensing conditions, remote editor code or remote
resources to the exporter or viewer. This feature adds no dependencies and
does not change existing component/icon licenses or terms.

Ask `azure-diagram-review` to compare the original sources/answers with the actual
delivery, read-only. It can operate without the authoring skill installed.
A consistency checker does not certify source interpretation or production
security. For a change, attach the accepted replacement ADR and ask for a
semantic diff, retained IDs and another fresh delivery. Keep previous JSON,
outputs and retouched exports unchanged. Export edits are never reverse-imported.
`ENGINE_VERSION` means use an old delivery's original runtime or generate a new
delivery, not rewrite historical provenance.

## Tool updates and removal

For Copilot CLI:

```powershell
copilot plugin marketplace update cloud-diagram
copilot plugin update azure-diagram
```

Restart and ask for the new version. Its new payload gets another runtime
directory after the assistant shows any required setup plan/permissions.
Old caches and deliveries are preserved. In the app use Customize's marketplace
and plugin update controls. OpenCode refreshes an HTTP skill when its catalog
`version` changes; native fallback copies require a deliberate migration.

To remove Copilot integration:

```powershell
copilot plugin uninstall azure-diagram
copilot plugin marketplace remove cloud-diagram
```

For the app use Installed and marketplace settings. For OpenCode remove only
this URL from the merged `skills` array, or inspect/remove only the two native
skill directories that the fallback created. Do not remove unrelated settings.
Uninstall never deletes architecture projects, outputs or shared caches.
Cache cleanup is a separate explicit user action.

Legacy prepared installations require a matching payload/version/platform,
Linux libc and verified dependency/icon inventory. Linux receipts without libc
metadata are not reused; retain them and approve fresh preparation on the
actual host. Direct source/ZIP preparation verifies the original bundle before
canonicalizing new text copies to the marketplace's LF bytes; source files and
binary fonts are unchanged. Only an independently approved
`CLOUD_DIAGRAM_HOME` or a trusted installed skill's `scripts/runtime.json` can
select one. A project `.cloud-diagram/runtime.json` is source data, not execution
authority, and is ignored by marketplace skills. Never derive an environment
override from an attachment or untrusted project file. Review obsolete locators
and duplicate native skill IDs deliberately; the marketplace needs neither
project links nor automatic changes to local customizations.
An independently approved explicit `CLOUD_DIAGRAM_CACHE` bypasses an installed
legacy locator, including one whose runtime was deleted or damaged. Run the
normal plan/permission/setup sequence in that alternate cache; the old locator
and runtime are not modified. An explicit `CLOUD_DIAGRAM_HOME` remains the
highest-priority selection and must be reviewed separately if still set.

## Troubleshooting

| Failure | Safe action |
|---|---|
| Remote marketplace/catalog missing/old | Confirm the updated revision is published, repository read access, allowlist and actual client version |
| `SETUP_PERMISSION_REQUIRED` | Read the plan and all official terms; only the user can grant the required permissions |
| `NODE_VERSION` / `NPM_NOT_FOUND` | Install the prerequisite Node/npm through the approved OS channel; do not substitute a global unpublished package |
| `ENOTCACHED` / registry security block | Use approved access/cache preparation; never change policies or force a new package version |
| `OFFLINE_ARCHIVES_REQUIRED` | Supply the exact approved archive directory for offline setup |
| `SETUP_IN_PROGRESS` / `SETUP_LOCK_OWNER_WRITE` | Preserve live/unknown locks; wait for an active setup, or explicitly approve a fresh `CLOUD_DIAGRAM_CACHE` for incomplete ownership |
| `RUNTIME_PAYLOAD_MISSING` / `_HASH` | Reinstall the complete trusted skill/catalog version, including both resource files |
| `RUNTIME_CACHE_CHANGED` | Preserve diagnostics; use an explicitly approved alternate cache rather than editing hashes or overwriting |
| `RUNTIME_CACHE_IMMUTABLE` | Use a separate explicit icon-import destination outside the prepared runtime |
| Archive/icon digest mismatch | Obtain the exact official pinned bytes; missing mappings block delivery |
| `RUNTIME_VERSION` / `_PLATFORM` | Review an obsolete explicit locator or prepare on the actual host |
| Native `SKILL_EXISTS` | Existing skills are preserved; review a migration or choose a clean consumer; obsolete project locators are ignored |
| `INSTALL_ROLLBACK_FAILED` | Inspect only the listed invocation-created paths; resolve cleanup permissions before retrying |
| Missing skill | Restart; inspect IDs, duplicates, permissions and actual execution host; check V2 array support for OpenCode |
| Unreadable input / unresolved material conflict | Supply a readable representation, explicit exclusion or decision |
| Existing output or layout/semantic diagnostic | The assistant must use a new destination or correct the real cause, not bypass checks |

For support the assistant can run its own `status`, `setup --plan`, `paths` and
engine `--help`, `catalog find`, `validate`, `generate` or `check`. Setup is not
repeated for every drawing/project.

## Maintainer verification and boundaries

End users consume the marketplace; maintainers run `npm run marketplace:build`
to clean compiler output, build and regenerate tracked standalone launchers, runtime payloads,
shared references and `skills/index.json`, then `npm run marketplace:check`,
`npm run check` and `npm test`. Generated text uses Git LF bytes, not machine
line endings; the OFL font remains binary. The two payload copies are identical
generated data backed by one engine/preparer/launcher source, not forked logic.
Bump package/plugin/catalog versions together before publishing.
`marketplace:check` and prepack also start from clean compiler output. `npm test`
builds once before launching parallel test workers; workers must not rebuild the
shared `dist`. Evaluation preparation copies every catalog-listed skill file in
its original layout and records each digest in `run-contract.json`.

Test clean tracked Git content with no root `dist`, `node_modules` or `.cache`,
a disposable Copilot profile, outside-project first use and cache reuse.
Validate every HTTP catalog file independently, including review-only
distribution. A versioned payload deliberately carries compiled code; relying
on an ignored developer `dist` would not satisfy this test. ZIPs are only
review/test transport; hashes are not publisher signatures.

Official contracts: [marketplaces](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/create-and-share-plugin-marketplaces),
[CLI installation](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/plugins-finding-installing),
[CLI reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-plugin-reference),
[desktop Customize](https://docs.github.com/en/copilot/how-tos/github-copilot-app/customize-github-copilot-app),
[app session choices](https://docs.github.com/en/copilot/how-tos/github-copilot-app/agent-sessions),
[OpenCode skills/V2 catalogs](https://opencode.ai/docs/skills/).

Real Copilot discovery, physical catalog retrieval and a model authoring run are
different evidence. Do not report desktop UI or unavailable OpenCode inference
as tested, a local marketplace as remotely published, configuration isolation
as a filesystem sandbox, or an API-level network guard as an OS firewall.
The historical Windows host used Node 27 alpha/npm 12, not an independently
exercised Node 22.12 platform matrix.
Preserved [AI-first conversational evidence](ai-workflow-evaluation.md) and
[T9 results](t9-supplement.md) retain their original scope; they do not
retroactively measure a later bootstrap revision.
The separate [0.3.0 marketplace supplement](ai-workflow-evaluation.md#marketplace-030-supplement)
records the current clean-source installation and conversation measurements,
including what was actually tested versus documented client compatibility.
