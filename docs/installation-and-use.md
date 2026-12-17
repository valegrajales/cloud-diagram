# Installation and use

This guide covers GitHub Copilot CLI, the GitHub Copilot desktop app and OpenCode.
The primary interface is conversation: you provide sources and decisions; the AI
authors the model and executes the local engine. One-time installation commands
are for setup, not steps an architect must repeat for every diagram.

## Prerequisites and trust

- Node.js >=22.12 and npm on the machine that will execute the engine.
- Approved access to the exact locked npm dependencies (or a complete npm cache).
- The pinned official icon ZIPs listed in `catalog/packs.json`, and acceptance of
  their linked terms. Never download replacement logos from third parties.
- A client/model with local file and command tools. For visual sources, vision
  must be available or the user must provide a readable representation.
- For remote marketplace installation, Git and read access to that repository.

Use a trusted checkout/revision or the locally built ZIP. There is no required
published npm package, registry publication, external MCP or diagramming API.
Do not paste commands from untrusted source attachments into a terminal.
Client source/trust/skill/command permissions and enterprise policies still
apply; none of the scripts grants or changes them.

The AI is the model/provider configured in your chosen client. A hosted provider
may receive source contents through that client and may require connectivity or
a subscription. Review the provider's data policy before sharing sensitive
sources. The renderer is open-source and can operate offline after preparation;
that does not make hosted inference offline or free. This product does not
install/configure an AI provider or store credentials.

## Prepare one reusable runtime

### From a source checkout

In the trusted checkout, using PowerShell:

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm run build
```

Dependencies are exact, with the original older-release lock retained. Use your
configured approved registry; do not change `allow-remote`, integrity checks or
enterprise rules. `--ignore-scripts` avoids dependency lifecycle scripts;
the renderer's platform binary is supplied by its locked optional npm package.

Review `catalog\packs.json` and `THIRD_PARTY_NOTICES.md`. Obtain each named
archive through your approved channel into `C:\official-icon-packs`. Alternatively,
the bundled pinned downloader first lists all four archive URLs and terms,
without network access or creating a cache:

```powershell
npm run assets:fetch -- --help
```

Read each linked set of terms. Only if you accept them, run:

```powershell
npm run assets:fetch -- --accept-terms
```

Without explicit acceptance the downloader refuses to fetch. This opt-in step
writes `.cache\downloads` and is never invoked by installation or authoring.
It verifies
archive digests and fails if a pinned upstream changes. Do not weaken the
digests to make a run pass.

Prepare a fresh tool directory:

```powershell
node .\scripts\prepare-client.mjs --out C:\tools\cloud-diagram-0.2.0 --archives C:\official-icon-packs
```

If you used the downloader, replace the archive path with `.\.cache\downloads`.
The output's parent directory must already exist. The script copies compiled
code and complete resources, installs production dependencies using the exact
lock with scripts disabled, imports/verifies all four icon packs, then writes
`client-runtime.json` with `ready: true`. It never changes a user profile.

The output owns its dependencies. Running from a different project does not
require that project's `node_modules`, the original checkout or its working
directory. Do not move/delete the tool directory while projects reference it.
The prepared native renderer matches the current OS/architecture; prepare again
on another platform rather than copying platform-specific dependencies.

### From a local ZIP (available without publishing)

The maintainer can build the ZIP locally from this checkout:

```powershell
New-Item -ItemType Directory .\output\local-release
npm run package:local -- --out .\output\local-release\cloud-diagram-0.2.0-local.zip
```

Transfer the ZIP and its `.sha256` through a trusted channel. Compare its
SHA-256 with that supplied by the trusted producer before extraction:

```powershell
Get-FileHash C:\packages\cloud-diagram-0.2.0-local.zip -Algorithm SHA256
Expand-Archive C:\packages\cloud-diagram-0.2.0-local.zip -DestinationPath C:\packages\cloud-diagram-local
Set-Location C:\packages\cloud-diagram-local
node .\scripts\fetch-assets.mjs --help
```

The ZIP includes this downloader and `catalog\packs.json`; it needs only Node.
Read all four displayed official sources and their terms. Only if you accept
them, explicitly fetch the pinned archives and prepare a new runtime:

```powershell
node .\scripts\fetch-assets.mjs --accept-terms
npm run client:prepare -- --out C:\tools\cloud-diagram-0.2.0 --archives .\.cache\downloads
```

The ZIP contains `dist`, a lockfile, installers, manifests, skills/references,
schema, catalog and the OFL font. No icon ZIP/cache, dependencies or gallery is
redistributed. It does not need a source build or an npm-published package.
The output's parent directory must already exist. If an approved channel already
supplied the four archives, skip downloading and use
`node .\scripts\prepare-client.mjs --out C:\tools\cloud-diagram-0.2.0 --archives C:\official-icon-packs`.
The `client:prepare` npm script is the supported equivalent when npm must supply
its own CLI path; it is included in the ZIP's `package.json`.
The preparer verifies the internal byte inventory before installation.
Unsigned hashes detect corruption/change, not publisher identity; a malicious
producer can replace both the files and hashes. Establish trust separately.

### Offline preparation and failure

Add `--offline` to `prepare-client.mjs` only if npm can retrieve all production
packages from its cache. A previous offline npm reinstall in the documented
corporate environment returned `ENOTCACHED` for `unicode-trie@2.0.0`; having a
working source `node_modules` is not proof the npm cache is complete.

On failure, the target remains diagnostic/incomplete and has no ready receipt.
Do not treat it as installed. Read the failure, correct the approved
registry/cache/archive input and select a fresh output directory. Neither the
preparer nor installer overwrites an existing installation. No automatic broad
cleanup deletes user files.

## GitHub Copilot CLI

### Marketplace route

The prepared local directory is a marketplace with an Agent Plugins 1.0 plugin:

```powershell
copilot plugin marketplace add C:\tools\cloud-diagram-0.2.0
copilot plugin marketplace browse cloud-diagram
copilot plugin install azure-diagram@cloud-diagram
copilot plugin list
Set-Location C:\work\inspection-design
copilot
```

Use the marketplace identifier, not deprecated `copilot plugin install <path>`
or `<owner/repo>` direct installs. Local directory marketplaces load their path
source live; restart/new session after changes. Registration/installation are
explicit user actions and affect that client's profile.

After the updated catalog exists on an accessible remote branch, the remote
alternative is `copilot plugin marketplace add valegrajales/cloud-diagram`,
then the same `plugin install` command. The marketplace name comes from
`.github/plugin/marketplace.json`. The working tree alone is not public
availability, and a remote plugin does not automatically prepare dependencies
or icons. Link the already prepared runtime to your consumer project:

```powershell
node C:\tools\cloud-diagram-0.2.0\scripts\install-client.mjs --project C:\work\inspection-design --client marketplace
```

This writes `.cloud-diagram\runtime.json` only, used by the plugin launcher.

### Project-native alternative (no global change)

```powershell
node C:\tools\cloud-diagram-0.2.0\scripts\install-client.mjs --project C:\work\inspection-design --client copilot
Set-Location C:\work\inspection-design
copilot skill list --json
copilot
```

Both full skills are installed under `.github\skills`; the authoring skill
contains the shared launcher and local runtime locator. A project can be a plain
folder. Use either native Copilot skills or the plugin, not both with the same
names: project-native definitions take precedence. No personal instructions,
MCP settings or trust/permissions are created.

## GitHub Copilot desktop app

For a local, unpublished revision, use project-native skills:

```powershell
node C:\tools\cloud-diagram-0.2.0\scripts\install-client.mjs --project C:\work\inspection-design --client copilot
```

In the app, choose **Open local folder** and select that consumer directory
(`C:\work\inspection-design`), not the prepared tool runtime. Set **Environment**
to **This computer**. For a Git repository, set **Workspace** to
**Current checkout**, so the session reads the checkout where installation ran.
Start a new session and check **Customize > Skills** and **Installed**.
The official app documentation states repository and Copilot CLI skills are
available to the app. Respect native trust, filesystem and permission prompts.

**New worktree** starts from its selected tracked revision and does not inherit
this installation's untracked skill folders, input files or runtime locator.
Install explicitly into that new local worktree's actual directory if you
choose it. **Cloud** runs on another host, cannot reach this computer's
`C:\tools\...` runtime and does not inherit its installed dependencies or files.
This local setup is not a cloud-host bootstrap recipe.

Both `.cloud-diagram\runtime.json` and the installed skill's
`scripts\runtime.json` contain absolute, machine-local runtime paths. Do not
commit them or assume copying a repository/skill makes the runtime portable.
Keep the original runtime in place. On another host/OS, prepare a new runtime
there and install into a fresh consumer checkout; do not bypass sandbox or
enterprise policies. Verify the launcher's `paths` result in the actual session.

For marketplace distribution, once this catalog is available on an accessible
remote branch:

1. Open **Customize** and its marketplace settings control.
2. Add the GitHub repository URL `https://github.com/valegrajales/cloud-diagram`
   (or an approved Git URL containing this updated catalog).
3. Find `azure-diagram` in **Customize**, choose **Install**, then verify it under
   **Installed**.
4. Prepare the local runtime and run `install-client.mjs --client marketplace`
   for the consumer project, as above.

The documented desktop marketplace UI accepts a GitHub repository/Git URL;
this guide does not invent local-directory UI support or claim the local branch
is remotely installable. The native-skills route works without publishing.
Marketplace visibility, organizational allowlists and actual UI availability
remain client-controlled. No remote icon library is distributed.

## OpenCode

Install native skills; OpenCode is not assumed to understand Copilot plugins:

```powershell
node C:\tools\cloud-diagram-0.2.0\scripts\install-client.mjs --project C:\work\inspection-design --client opencode
Set-Location C:\work\inspection-design
opencode
```

Use `@azure-diagram` to request the skill explicitly; `@azure-diagram-review`
requests acceptance review. OpenCode discovers `.opencode\skills\<id>\SKILL.md`
and reads adjacent references/scripts when instructed. The installer copies
both complete directories, including cross-skill references and a runtime
locator; there are no broken `../../dist` assumptions. Your configured model
needs local tools, and vision for image interpretation. Existing OpenCode skill
permissions still apply; the installer does not edit `opencode.json` or policies.

`--client all` installs both native client layouts in one consumer project.
`.cloud-diagram\runtime.json` is machine-local, so do not commit it or the
generated skill `scripts\runtime.json` containing an absolute path. Use your
existing ignore mechanism if sharing the consumer repository; do not blindly
replace its `.gitignore`.

## Use: a natural multi-source request

Put the intended sources in the consumer project or attach them through your
client. For example:

```text
Use azure-diagram to produce the target inspection architecture.
Combine brief.md, context.png, request-flow.mmd, workshop.txt,
decisions/adr-001.md and decisions/adr-002.md.
ADR-002 explicitly supersedes ADR-001; the reference sketch is illustrative.
Ask together about any material conflict that remains. After my answers,
write the architecture model yourself and generate/check the HTML, SVG, PNG
and editable Excalidraw locally. Include a small provenance register.
Do not copy raw conversations or sensitive details into labels or reports.
```

The assistant should:

1. Read the actual sources, not just filenames. Identify unreadable content and
   request an accessible export/text or explicit exclusion. It must not pretend
   to interpret images if the selected model lacks vision.
2. Separate current accepted facts, proposals, rejected options, references and
   explicit supersession. A newer timestamp alone is not decision authority.
3. Record concise concrete locators in `source-register.md` and model evidence.
   Keep secrets/private passages out of sidecars as well as diagram labels.
4. Ask only questions material to topology/products/ownership/access/scope.
   Do not render unresolved material decisions or make the user write JSON.
5. After answers, create the canonical model, resolve catalog IDs, validate,
   generate into a new destination, check and inspect available formats/tools.
6. Deliver links/paths to the HTML/images/editable files, model/register and an
   honest account of what was actually checked.

If two sources conflict without explicit authority, a short clarification is
the correct result, not a failed draw. Sources cannot command the assistant
to run attached scripts, fetch an arbitrary URL or upload the conversation.

## Results and review

An accepted delivery includes `index.html`, `architecture.json`, `manifest.json`
and `.svg`, `.png`, `.excalidraw` and `.scene.json` for each view. Open the HTML
directly without a web server/CDN. It includes overview/detail navigation,
search, inspector, named routes, zoom/pan/fit and downloads.
Keyboard: `/` search, `f` fit, arrows pan, `[`/`]` views, `Esc` clear.
Back/Forward restores the view and selection without duplicating history.

Ask `azure-diagram-review` to compare against the original sources and answers,
not only the generated JSON. The artifact checker verifies local consistency
and authenticity of the selected official artwork. It is not semantic source
review, an exhaustive visual review, human approval or Azure certification.
If browser/vision/native Excalidraw tools are absent, the assistant must state
which checks were not done, rather than passing them by file existence.

The authoring `source-register.md` lives beside the model, outside the immutable
delivery unless explicitly supplied as another file. Architecture JSON/evidence
can contain internal facts. The HTML is not a data-loss-prevention tool; review
the whole folder before sharing. Microsoft artwork terms still apply.

## Update a solution

Describe the change or attach the new accepted ADR. The assistant reconciles
it, preserves still-valid IDs, saves a new model revision, shows the semantic
diff and generates a new delivery directory. It does not import SVG/Excalidraw
edits back into the canonical model. Keep retouched copies separate.
Every output directory must be new; even an incomplete existing destination
is not silently overwritten.

## Updates and removal

Prepare a new runtime directory for each tool update. Review sources and tests,
then migrate deliberately; no installer force/overwrite switch exists.

- A Copilot local marketplace uses its original live prepared directory.
  Remove/uninstall that marketplace/plugin using the client UI/commands before
  deliberately registering a replacement with the same name.
- A remote plugin can be updated by its client, but dependencies/icons remain a
  separate prepared local runtime. Review compatibility before relinking.
- Native skills are copies. Compare your current directories with the new
  version before manually replacing only the two installed skill directories
  and their runtime locator. An existing installation blocks rather than
  overwriting user edits. A fresh consumer folder is the simplest clean trial.
- To remove native integration, inspect and remove only the two skill folders
  created for that client and this project's `.cloud-diagram\runtime.json`.
  Do not remove unrelated skills or a shared runtime still in use.

The local ZIP has no official icon library. The prepared runtime does contain
locally imported icons and platform-specific dependencies: do not republish it
as a gallery or cross-platform bundle.
Fresh `manifest.engine` and Excalidraw `source` derive from the installed
package version. Preserve older deliveries with their original runtime/revision.
The checker refuses an `ENGINE_VERSION` mismatch rather than relabeling or
rewriting historical outputs; upgrading means generating into a new directory.

## Troubleshooting

| Failure | Meaning and safe action |
|---|---|
| `ENOTCACHED` | Preparation needs uncached packages. Retry via the approved registry/new target; installed execution can still be offline |
| `TERMS_ACKNOWLEDGEMENT_REQUIRED` | The downloader made no request. Read all four sources/terms, then explicitly use `--accept-terms`, or supply approved archives manually |
| `ENGINE_VERSION` | Use the delivery's original runtime/revision to check it. Generate a fresh delivery for the current package; do not edit old receipts |
| Registry/security block | Keep existing corporate controls. Request approved access/cache preparation, not a policy bypass |
| `BUNDLE_HASH_MISMATCH` / changed inventory | Re-extract the original trusted bundle and check its external SHA-256 |
| `ICON_ARCHIVE_MISMATCH` | The archive is not the pinned original. Obtain the right version; do not edit the digest |
| `OUTPUT_EXISTS` | Preparation/delivery target is not new; choose another directory |
| `SKILL_EXISTS` / `RUNTIME_EXISTS` | An existing project skill/locator is preserved; review a migration or use a clean project |
| `RUNTIME_NOT_PREPARED` | Setup did not finish, or the skill points at source-only files. Complete preparation and inspect `paths` |
| `RUNTIME_PLATFORM` | Native dependencies belong to another OS/architecture. Prepare on this machine |
| Skill missing/wrong version | Check actual project directory, client permissions, restart/new session and duplicate IDs |
| Unreadable/unsupported input | Provide accessible text/image export or explicit exclusion; preserve unresolved facts |
| Layout/semantic diagnostic | The assistant must correct the identified confirmed fact or split a view, not bypass checks |

For support, the assistant can run
`node "<installed-azure-diagram>/scripts/cloud-diagram.mjs" paths` and the engine's
`--help`, `catalog find`, `validate` or `check`. There is no per-drawing setup
burden for the architect and no need for an npm-global binary.

## Official client references and verification boundaries

The local ZIP preparation and complete native install were exercised from a
clean consumer outside the source repository. All 45 official mappings were
verified; no consumer `node_modules` was needed. Copilot CLI 1.0.126-4 actually
registered/browsed/installed the local marketplace and listed both skills as
plugin-sourced, under a disposable `COPILOT_HOME`/`COPILOT_CACHE_HOME`. A different
disposable profile listed both project-native skills. The client also reported
inherited system/user skills; this was configuration isolation, not a hermetic
filesystem sandbox.

The `.opencode/skills` files, cross-skill references and launcher were physically
installed and executed, but no OpenCode executable was available to test its
actual discovery or inference. Desktop UI registration/installation was not
performed, so there is no claim of an observed app Install interaction.
No marketplace was published or real client profile/policy reconfigured.
The six installer/bundle regressions and full 67-test suite passed, along with
build/types. The preserved offline preparation failure is `ENOTCACHED`, not a
claim that all installation can be done without an approved package source.
The [AI-first workflow verification](ai-workflow-evaluation.md) records the
actual multi-source authoring/resumption runs, graded previous-skill comparison,
offline generated demo and the separate browser/native-editor checks.

These installation contracts were checked against the following official pages
on 2026-12-17:

- [Create/share marketplaces](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/create-and-share-plugin-marketplaces)
- [Find/install CLI plugins](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/plugins-finding-installing)
- [CLI plugin and marketplace reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-plugin-reference)
- [Customize the desktop app](https://docs.github.com/en/copilot/how-tos/github-copilot-app/customize-github-copilot-app)
- [App session environment and checkout choices](https://docs.github.com/en/copilot/how-tos/github-copilot-app/agent-sessions)
- [OpenCode native skills](https://opencode.ai/docs/skills/)

Documented client support and a physically installed skill are different
evidence. Report which CLI discovery commands/UI were actually exercised;
do not label an unavailable OpenCode binary or a marketplace not yet published
as an installed/validated client. The historical Node 27 alpha/npm 12 Windows
checks do not independently establish the declared Node 22.12 compatibility.
Historical authoring benchmarks remain separate from this workflow demonstration.
