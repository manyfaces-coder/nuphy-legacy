# NuPhy Legacy contributor instructions

These instructions apply throughout this repository. Read [the roadmap](docs/ROADMAP.md), [known issues](docs/KNOWN_ISSUES.md) and [hardware policy](docs/HARDWARE_VALIDATION.md) before changing device behavior.

## Product

- Build an unofficial, open-source configurator for legacy NuPhy keyboards. Start with the wired Air75 V1. Evaluate Web, macOS, Windows and Linux separately.
- Aim for an original, accessible keyboard editor with key remapping, supported modifier chords, presets, individual key reset, complete backups, restore, readback verification and model-specific RGB controls.
- Provide English and Russian throughout, instant language changes, offline desktop use and a searchable, model-specific guide available without a keyboard. Publish indexable localized guide pages from the same content.
- Keep configuration local. No telemetry, accounts, remote fonts or required online services. Treat these goals as planned unless supported by the current implementation and evidence.

## Architecture and code

- Keep codecs, validation, descriptors and transport contracts in `packages/core`. Keep browser APIs and permission handling in the web adapter. Route UI operations through the bridge. Keep guide rendering independent of hardware initialization.
- Use strict TypeScript for new core and boundary logic. Follow the existing UI style until a redesign is scoped. Prefer small, testable changes and existing dependencies. Justify new frameworks, services or transports before adding them.
- Keep model definitions data-driven. Edit keymap YAML in `res/` and run `pnpm gen`. Review generated changes and layout alignment. Treat captured lighting templates separately. A shared USB identifier or a passing fixture does not establish support.
- Preserve unknown data. Distinguish local drafts, sparse profile exports and raw keymap snapshots. Never claim success from a resolved send alone.

## Hardware safety

### Task 13 owner decision (2026-12-19)

The owner authorizes development of a **private, local Air75 V1 wired USB beta** with explicit keymap Apply and Restore actions. This narrow exception supersedes the earlier blanket development lock for that build. It does not change any historical test finding or certify a physical recovery path. Keep the default build and public distribution read-only at UI, bridge and transport levels. Record this distinction in the hardware policy and both READMEs when implementing the beta.

- Agents use only isolated fakes and synthetic fixtures. No real device enumeration, permissions, reads, writes or testing by agents. Only the owner can choose to test the reviewed beta manually. No device access at startup, while viewing the guide, or during offline file checks.
- Use a separate private build entry point and reviewed UI → bridge → transport path. Never unlock an ordinary build through a runtime toggle, URL, shortcut, storage, developer console, generic report sender or direct HID workaround. Only allow validated Air75 V1 keymap operations for one selected wired device. Refuse ambiguous selection and stale sessions.
- Require a full verified two-map snapshot, a downloaded backup reselected and checked against the actual baseline, an exact diff and separate, explicit owner confirmation for each Apply or Restore. No implicit writes on connect, edit, import, reload or reconnect. Freeze the reviewed operation and invalidate it on any relevant change. Serialize the transaction and recheck both maps immediately before sending.
- Preserve every untouched raw word, including unnamed slots and protected Fn. Never reconstruct a whole map from sparse YAML. Write only the reviewed mode, validate the complete map readback and compare both full maps afterwards. Report only what was observed. A successful send or matching bytes do not prove freshness, mode identity, persistence or physical recovery.
- Before a send, abort on invalid input, conflict, cancellation, unexpected response or disconnect. After a possible send, any failure or mismatch leaves the outcome uncertain. Stop, preserve the original backup and block further mutations in that workflow. No automatic retry, rollback, resume or stale consent. Normal Restore requires a verified prior change, a matching current state and fresh confirmation. It returns the actual original assignments.
- No RGB writes, firmware operations, factory resets, wireless writes, other devices, public unlocking, commits, pushes or publication in Task 13. The owner has not authorized contacting third parties.

## Workflow and tests

1. Verify the working directory, branch, revision and changes. Preserve user edits and Git history. Treat sibling upstream checkouts as read-only. Do not merge, cherry-pick, commit, push or publish without a request.
2. Use the pinned Node.js and pnpm versions in `.nvmrc` and `package.json`. Install with `pnpm install --frozen-lockfile`. Update the lockfile deliberately when dependencies change.
3. Add regression tests for new behavior. Cover failure paths and keep existing golden fixtures and protocol tests. Use fake transports and synthetic or sanitized data only.
4. Run `pnpm test`, `pnpm lint`, `pnpm build` and `git diff --check`. Lint runs formatting, core compilation and web TypeScript checks. Inspect changed JS separately. Report failures and untested areas.
5. Update affected docs and both READMEs. Separate implementation, experiments, plans and hardware observations. Record model, firmware, OS, app revision, browser or transport, procedure and observed outcome. Mark missing values unknown. Never publish identifiers, typed input or private profiles.

## Localization and attribution

- Use stable language-neutral IDs for keys, presets, effects and guide entries. Keep profile keys and protocol bytes independent of display language. Maintain English and Russian together, including errors, accessible labels and search terms. Switching languages must preserve edits, focus, location and device state.
- Keep guide content available offline with no permission prompt. Use original explanations and artwork, cite sources and track applicability per model, mode and firmware. Keep published language URLs stable.
- Preserve GPL-3.0-or-later, `LICENSE`, copyright and warranty notices. Credit Antoine Pelletier and Nupsi, Mohamed Gaber and Nudelta, and other contributors. Record modification dates and retain third-party notices. Identify NuPhy Legacy as unofficial and unaffiliated with NuPhy Studio. Provide matching source and build instructions with distributed bundles.

## Task 14 · 2026-12-20

The owner authorizes a narrowly scoped addition to the private local wired Air75 V1 build. Allow Static and Reaction lighting only, each after separate on-screen confirmation of effect and color. This supersedes the earlier RGB development ban only for this flow. Use the same device admission and reservation as keymaps, keep keymap restoration available, and stop after any uncertain transfer. Never infer LED state from a successful transport call. A keymap snapshot cannot recover lighting. Keep the ordinary build read-only. No automatic sends, retries, other effects, firmware operations, publication or physical access by agents. Only the owner performs any physical test.
