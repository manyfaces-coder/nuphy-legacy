# Task 04F2 — Targeted snapshot safety corrections

2026-12-16 · NuPhy Legacy · `main` based on `6d49cc6` · uncommitted

**Offline verification passed. Independent acceptance remains pending.** Task 04R2 identified three remaining issues after [Task 04F](task-04f.md). Production changes in this pass are confined to device selection in the bridge and snapshot detection in the YAML loader.

## Remediation matrix

| Task 04R2 finding | Change | Regression evidence |
|---|---|---|
| Disconnect before device adoption | The [bridge](../../packages/web/src/bridge.ts) records the selection attempt in which each WebHID object disconnected. Both chooser and prior-grant results must pass the session check and the device-specific disconnect check before adoption. | [Bridge tests](../../packages/web/test/readOnly.test.ts) cover delayed results, reselecting the same object, an unrelated device with the same USB identifiers and older attempts finishing after a new selection. The [editor test](../../packages/web/test/appSafety.test.ts) verifies zero opens and sends for the stale choice and successful subsequent connection. |
| Nested snapshot imports could clear the draft | The [profile loader](../../packages/core/src/yamlConfig.ts) checks parsed mappings and sequences before the editor replaces the draft. It rejects the snapshot format marker and fields named `win`, `mac` or `sha256` at any nesting level. | [Core tests](../../packages/core/test/snapshot.test.ts) cover full and damaged snapshots, missing metadata, sequences, repeated and cyclic YAML aliases, oversized scans and tagged collections. Editor tests preserve a nonempty draft after rejected imports. |
| Legacy metadata rejected | `model` and `version` can accompany ordinary profile sections. They no longer identify a snapshot by themselves. A nonempty document without a profile section still fails profile validation. | The exact Task 04R2 example maps Windows Caps Lock to Esc and preserves the Mac defaults in offline reconstruction. Mac-only, raw-word, shared-section, null-section and intentionally empty profiles remain covered. |
| Inherited dictionary validation | Deferred as requested. [Task 05](../ROADMAP.md) must require own properties for physical key IDs, keycodes and modifiers. | The [known issue](../KNOWN_ISSUES.md#high-priority) records the failure and required tests. The [hardware policy](../HARDWARE_VALIDATION.md#conditions-for-enabling-writes) requires the fix before any configuration writes are enabled. |

## Verification

Node.js 22.14.0, pnpm 12.29.0 and Vite 6.4.3. No dependency changes. Before the fixes, eight targeted cases failed across the bridge, editor and core suites. The stale editor selection opened the fake twice, nested imports passed and the reported metadata profile was rejected.

| Check | Result |
|---|---|
| `pnpm test` | **159 passed in 10 files**, including 12 additional cases since Task 04F. |
| `pnpm lint` | Prettier, core compilation and web TypeScript checks passed. |
| Additional checks | Strict no-emit TypeScript checks of the three changed test files, `node --check packages/web/src/app.js` and `git diff --check` passed. |
| `pnpm build` | Core and production web builds passed. |
| In-memory replay | A disconnect before chooser resolution produced zero device calls. A new choice of the same object succeeded. The exact metadata example loaded. A nested snapshot missing its format field and a cyclic document containing a raw array both left the draft unchanged. All 63 nonempty subsets of the six top-level snapshot fields were rejected as standalone profiles. |

## Limits and safety

- The disconnect check uses WebHID object identity and events delivered during that attempt. A reconnect cannot revive a stale result for the same object. The user can make a fresh choice. Separate handles, tabs and external clients remain outside the adapter's ownership guarantee.
- The iterative profile scan visits each container once and allows up to 16,384 mapping entries and sequence elements per scan. Repeated alias references count toward the limit. This is a post-parse traversal limit. YAML tagged collections producing JavaScript Map or Set objects are rejected. The reserved raw field names also apply to custom nested metadata.
- File integrity and byte reconstruction cannot establish physical device state. Properly framed stale or wrong-mode responses remain indistinguishable. Identical maps remain allowed. Full physical GET framing and recovery are unverified.
- All tests used simulated devices, a simulated DOM or offline fixtures. UI, bridge and transport write restrictions remain in place. No physical HID access, configuration or RGB writes, firmware changes, resets, upstream edits, commits or pushes occurred.
