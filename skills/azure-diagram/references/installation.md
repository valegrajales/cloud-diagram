# One-time preparation

The full English instructions are in `docs/installation-and-use.md` at the
source/prepared runtime root. Installation does not require an npm-published
`cloud-diagram` package.

1. Use a trusted checkout or the locally built ZIP. Review its provenance,
   `THIRD_PARTY_NOTICES.md` and the official icon terms in `catalog/packs.json`.
2. With Node >=22.12 and npm, install/build a checkout using `npm ci --ignore-scripts
   --no-audit --no-fund` and `npm run build`. A local ZIP already contains `dist`.
3. Obtain all pinned official archives through an approved channel. The checkout
   and ZIP both include `node scripts/fetch-assets.mjs --help` to list all four
   archive sources and terms without downloading. Run it with `--accept-terms`
   only after the user has read and accepted those terms; never silently accept
   them as an authoring step. Downloads go to `.cache/downloads`.
   Run
   `node scripts/prepare-client.mjs --out "<new-tool-directory>" --archives
   "<archive-directory>"`. Add `--offline` only when npm's cache is complete.
   The command creates a new runtime with its own locked production dependencies
   and verified local icons. It does not configure any client profile.
4. For project-native Copilot CLI/app skills use
   `node "<tool-directory>/scripts/install-client.mjs" --project "<project>"
   --client copilot`. Use `--client opencode` for native OpenCode skills or
   `--client all` for both. Existing skill directories are not overwritten.
5. For the Copilot CLI marketplace route, register the prepared local directory
   with `copilot plugin marketplace add "<tool-directory>"`, then install
   `azure-diagram@cloud-diagram`. Do this yourself with the user's authorization;
   never silently alter their profile. OpenCode does not load Copilot plugins.

The desktop app documents marketplace addition by GitHub repository/Git URL,
not arbitrary local-directory UI support. Use the project-native skills route
locally now, and the documented Customize marketplace route after the updated
catalog is available on an accessible public/approved branch. A remote
marketplace install alone does not install Node dependencies or icon archives.
For local app sessions select **This computer** and the installed consumer
folder, or **Current checkout** for its Git repository. **New worktree** does
not inherit untracked local skills/inputs; **Cloud** cannot reach an absolute
runtime path on this computer. Install into the actual local worktree or prepare
again on another host, and keep machine-specific runtime locators out of Git.
Link a prepared runtime to the project using `--client marketplace`; this
writes only the runtime locator, not duplicate native Copilot skills.
