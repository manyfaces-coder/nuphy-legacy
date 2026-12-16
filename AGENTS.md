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

- Default to hardware-free work. Never enumerate, open, read or send reports to physical devices without explicit authorization for that operation. Keep startup and offline snapshot checks free of device reads, even with a prior grant. Use mocks or a browser with HID unavailable.
- Keep configuration writes disabled in the UI, bridge and transport. A read requires a short feature request. Allow only reviewed requests for the selected model. Never bypass the gate with a flag, console snippet, hidden shortcut or direct call to core or HID.
- No firmware flashing or factory resets. Do not retry uncertain writes or experiment with RGB packets. Stop on a disconnect, unexpected response or readback mismatch.
- Re-enabling writes is a separate review. Require validated complete snapshots, offline recovery tests, serialized operations, an explicit diff, consent and per-mode readback. RGB requires separate evidence and a recovery plan.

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
