# Local NuPhy Legacy preview bundle

The preview is local and read-only. It does not enable keymap, RGB, or firmware writes. Serve the packaged site on localhost rather than opening its HTML through `file://`. Packaging and tests do not access a keyboard or deploy anything.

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

`NEW_OUTPUT_DIR` must not exist, and its parent must exist, outside the selected source tree. The script builds from the exact archive it ships, runs tests, lint and build with the offline, frozen dependency lockfile, and refuses a tree containing Git data, dependency folders, build folders, environment files or symlinks. It creates the site, full source archive, checksum, build information and license texts. From the output directory, verify with `shasum -a 256 -c source-sha256.txt` on macOS or `sha256sum -c source-sha256.txt` on Linux. The source archive's SHA-256 is the identity of the exact source distributed with that bundle; it is not a Git commit SHA.

Follow **Source and notices / Исходники и лицензии** in the site footer. A packaged preview links to the exact source archive. For direct development builds, the source is the tree you built. The sidecar notices cover the GPL project and the actual browser build's YAML parser, Nunito font files and Vite's module-preload helper. They are generated from the selected project's license and the installed, pinned dependency notices. The preview does not silently contact a public site for them.
