# Local NuPhy Legacy preview bundle

The preview is local and read-only. It does not enable keymap, RGB, or firmware writes. Serve the configurator on localhost rather than opening the app through `file://`. The two static reference pages also open as files without a server. Packaging and tests do not access a keyboard or deploy anything.

The disconnected home screen is safe to inspect without hardware. Its example keyboard is decorative. Use the guide and local file actions without connecting. To validate the read-only editor without hardware, use the repository tests and the audit’s synthetic Chromium checks, not a physical device. The example and theme changes neither query nor identify a device.

## Explore the offline guide

As of 14F7, type `Fn+` for printed Fn combinations only. Continue in the printed order for suggestions, or enter a complete chord in any order. One trailing separator requires another key. The diagram follows the selected variant when it remains eligible. The [short retest](reports/task-14f7.md) also covers the local discard confirmation and size comparison.

Open **Air75 V1 Guide** from the landing screen or editor. Type a chord (for example, `Fn+2`), search terms in either language, or choose a section. Each result can be selected from the keyboard or by touch. The highlighted physical key IDs and the adjacent text show one alternative, not every alternative at once. Unmatched queries and entries with no keys clear the previous highlights. Reset is a warning in the guide, not a control. Use ×, Escape or a click on the dimmed background to return focus to the opener. If the system list is expanded, dismiss it first. Pressing inside and releasing outside keeps the guide open.

When using the acceptance tests, disable native WebHID before page creation. The connection sequence may be exercised only in a separate context with a confirmed synthetic HID replacement: chooser, both mode reads, ready, then editor. Cancel, disconnect or read failure does not enter the editor. A moving cable illustrates application state only; reduced motion uses static poses.

## Editor walkthrough

The editor is not available in a fresh tab without a successful read of both modes. No demo switch or synthetic device is shipped in the product. For the isolated, no-hardware walkthrough follow START-HERE in the companion 09C audit bundle; a local web server by itself is not that stand. Never connect a physical keyboard to run its checks.

In the editor the Windows/Mac control selects only the draft layout. Pick a key, open its assignment button and search by name or numeric code. For example, choose Mac → End → **New key** → S. **S only** removes every modifier; **⌘ Command** then gives End → Command + S. Combine buttons toggle independently. **Press a key** captures a key or a held chord; Esc cancels (use the list to assign Esc). Choosing a different output or capturing a bare key retains the visible modifiers. To assign a modifier key itself, press and release it. Leaving the assignment, blurring the window or hiding the page cancels capture; input in the guide and test field is not an assignment. Restore returns one layer to its base function. Undo removal reinstates the removed entry until another edit. Confirming Undo all edits restores both modes to the start of the session and discards explicit empty-section intent. Saving the local YAML does not reread or rebase the draft. Export remaps and Export snapshot, under Files, do read the two maps again. Snapshot checking and file comparison are offline.

## Secondary tools (09D)

Choose the language and theme in the shared app header before opening a dialog. File comparison uses real local JSON/YAML inputs; the full selected basenames are displayed as text. A failed check offers a local remedy, not a raw exception. A successful offline check confirms only that the saved file is internally consistent and reconstructs in memory: it cannot establish current keyboard state, mode identity, freshness or device recovery.

To dismiss a dialog use Esc or its close/cancel button. Focus returns to the opener, the corresponding visible menu button or a current page action. The tester is inline: Close tester returns to its opener; Esc collapses Tools. No tool opens a read just by being displayed. Diagnostics require a separate explicit Run action and show only a sanitized report. An ended session cannot start another run from its old dialog; close and reopen after connecting.

## Build from corresponding source

Extract the source archive into an empty directory. It contains the selected project source tree, including tests, data used to generate the layout tables, both READMEs, licensing and the pinned dependency manifest and lockfile. It does not contain `.git`, personal profile/snapshot files, installed dependencies or compiled files. Dependencies are obtained separately from the lockfile.

Use Node.js **22.14.0** (see `.nvmrc`) and pnpm **12.29.0** (see `package.json`):

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm lint
pnpm build
python3 -m http.server 4173 --bind 127.0.0.1 --directory packages/web/dist
```

Open <http://127.0.0.1:4173/>. With an already populated pnpm store, you can replace the first line with `pnpm install --offline --frozen-lockfile --store-dir /path/to/store`.

## Package a selected source tree for local handoff

Materialize exactly the approved source tree in an otherwise empty temporary directory. Do not pass a working checkout, and do not add private inputs, ignored files, or experimental changes. For a release based exactly on a committed tree, `git archive COMMIT | tar -xf - -C SELECTED_SOURCE` is one way to materialize it. If approved edits are included, select and check those files first. The supplied base commit is a reference, not an assertion that a synthetic tree matches a Git revision.

From an environment with the pinned tools and a populated pnpm store:

```sh
node "$SELECTED_SOURCE/scripts/package-preview.mjs" \
  "$SELECTED_SOURCE" "$NEW_OUTPUT_DIR" "$BASE_COMMIT" "$PNPM_STORE_DIR"
python3 -m http.server 4173 --bind 127.0.0.1 --directory "$NEW_OUTPUT_DIR"
```

`NEW_OUTPUT_DIR` must not exist, and its parent must exist, outside the selected source tree. The script builds from the exact archive it ships, runs tests, lint and build with the offline, frozen dependency lockfile, and refuses a tree containing Git data, dependency folders, public or private build folders, environment files or symlinks. It creates the site, full source archive, checksum, build information and license texts. From the output directory, verify with `shasum -a 256 -c source-sha256.txt` on macOS or `sha256sum -c source-sha256.txt` on Linux. The source archive's SHA-256 is the identity of the exact source distributed with that bundle; it is not a Git commit SHA.

Follow **Source and notices / Исходники и лицензии** in the site footer. A packaged preview links to the exact source archive. For direct development builds, the source is the tree you built. The sidecar notices cover the GPL project and the actual browser build's YAML parser, Nunito font files and Vite's module-preload helper. They are generated from the selected project's license and the installed, pinned dependency notices. The preview does not silently contact a public site for them.

## Read or print a static guide

In an unpacked bundle, open `en/air75-v1/index.html` or `ru/air75-v1/index.html`. In an ordinary build those paths are relative to `packages/web/dist/`. Under HTTP, the directory URLs work with a plain static server that serves `index.html`; no SPA rewrites are required. Card IDs are the same in both languages: append `#sleep-off` for the sleep shortcut. Use the language link **inside the card** to keep that fragment even with JavaScript off. The page language comes from the URL, not the configurator's saved language. Use your browser's find or print command. The manufacturer PDF is an optional external link; it is not bundled.

## Optional public metadata (local preparation only)

With no public base URL the build is portable: it can be mounted at a root or subdirectory or moved to another computer. There is no invented canonical origin or sitemap. If the owner later selects a public address, set **NUPHY_PUBLIC_BASE_URL** to the absolute site directory, including the subpath, for the build **or** for the packaging command above. HTTP and HTTPS are accepted; prefer HTTPS for a public site. Include a hostname and omit credentials, query, fragment, whitespace and backslashes. A trailing slash is normalized. This setting describes a future location; the build does not contact it.

```sh
# TEST_BASE is a complete address supplied for this run, not a deployment command.
NUPHY_PUBLIC_BASE_URL="$TEST_BASE" pnpm build
```

With a valid public base, verify the absolute self-canonical and bilingual alternate links in the generated page source and inspect `sitemap.xml` at the output root. Rebuild **with the variable unset** before a portable handoff; do not ship a test origin. Do not add scheme/host assumptions to links used for offline reading.

If there is a future publication, only the owner of the **origin root** should add a `Sitemap:` line with the actual absolute sitemap URL to `/robots.txt`. A file such as `/nuphy-legacy/robots.txt` does not govern the origin. On a shared domain with no root access, coordinate with its administrator rather than overwriting a shared policy. No robots policy, submission to search engines, public listing or indexing is performed or guaranteed by this project.

## Separate offline rehearsal · 14F8

With project dependencies installed, run `pnpm --filter @nuphy-legacy/core build` then `node scripts/build-rehearsal.mjs ../NuPhy-14F8-Rehearsal.html` using a fresh output name. Open that HTML directly. It has no launcher dependency and neither edition serves it. The build checks the Static projection and emits no device reports. The journal is memory-only. Export is optional. See [evidence](reports/task-14f8.md) and the [evaluation decision](reports/task-14f8-decision.md).
