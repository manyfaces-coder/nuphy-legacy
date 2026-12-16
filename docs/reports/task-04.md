# Task 04 — Lossless Air75 V1 keymap snapshots

2026-12-16 · NuPhy Legacy · base `6d49cc6` · offline verification only

**Review history.** Task 04R found six defects in the original implementation. The original test results below describe that revision. [Task 04F](task-04f.md) records the fixes and expanded checks. Independent acceptance is pending.

## Implementation

**Export snapshot** sends new Windows and Mac read requests to one selected keyboard, checks both payloads, serializes and reimports the file, then requests a download of `air75-v1.keymap.json`. Local edits never enter this path. A browser download request cannot confirm a successful disk save.

**Check snapshot** validates a saved file and reconstructs both payloads locally. It works before connection and without WebHID. It leaves the draft and device untouched. Opening the app no longer reconnects automatically. The editor requires an explicit connection and successful initial reads.

**Open**, **Save** and **Export remaps** retain the legacy YAML profile workflow. Profiles can omit unnamed positions and unchanged keys. They cannot serve as lossless backups. The original YAML guard rejected intact snapshots but could load damaged snapshots as empty profiles. Task 04F also rejects recognizable remnants.

## Snapshot format v1

UTF-8 compact JSON in the following exact field order, using JavaScript `JSON.stringify` representation. Surrounding whitespace is tolerated. Duplicate keys, extra fields, noncanonical number spellings, reordered fields and internal formatting changes are rejected.

| Field | Required value |
|---|---|
| `format` | `"nuphy-legacy-keymap"` |
| `version` | Integer `1` |
| `model` | `"Air75 V1"`, the targeted model |
| `win` | Exactly 256 unsigned decimal integers in device slot order |
| `mac` | Exactly 256 unsigned decimal integers in device slot order |
| `sha256` | 64 lowercase hexadecimal digits, SHA-256 of the compact UTF-8 JSON object containing the first five fields in order |

Both arrays require dense entries in 0–4,294,967,295. No coercion, negative zero, inferred defaults, alias substitutions or named-key filtering. The codec owns frozen copies and freezes the containing object. Task 04R found that the original copy operation trusted custom iterators and inherited entries. Task 04F copies own indexed data properties and enforces payload lengths at reconstruction. The digest detects accidental changes, including swapping different maps after serialization, but anyone can recompute it. It cannot detect firmware returning the wrong mode during capture. The format excludes firmware, RGB, device identifiers such as serial numbers and local drafts. Web Crypto requires a secure context such as HTTPS or localhost.

`prepareRestore` revalidates the object and returns two independent 1,024-byte buffers of little-endian uint32 words without HID headers. Each decoded report must reproduce its input payload byte for byte. After file import, verification reads back every reconstructed word against the original snapshot on export or the digest-checked file on standalone import. There is no apply operation.

## Protocol evidence and limits

- [USB notes, W5–W7](../../util/usb/docs.md#L24-L28), [upstream comparison](task-02.md#L28-L31), [Windows dump](../../util/usb/Air75_win.annotated.hex) and [Mac dump](../../util/usb/Air75_mac.annotated.hex) support the request/GET sequence and 256 words per mode. The annotated dumps contain payloads only. Test headers are synthetic.
- The accepted frame is exactly 1,032 bytes including ID 6 at offset zero, seven opaque bytes and 1,024 payload bytes. This is a conservative rule derived from the inherited eight-byte offset and payload sizes. The 2,047-byte receive capacity does not establish valid padding. Reject short, trailing or wrong-ID frames.
- The original bridge serialized bridge reads only. Task 04F extends ownership to direct wrappers sharing the same WebHID device object in one adapter instance. The order is Windows `05 84 D8 00 00 00` followed by Mac `05 84 D4 00 00 00`. A failed open, request, receive, parse or close aborts capture without retries or fallback. Overlapping reads and ambiguous selections are rejected. Disconnect or reselection invalidates pending results.
- Mode comes from request order. No evidence establishes a GET echo, freshness indicator or device checksum in bytes 1–7. A stale or wrong-mode response with valid framing can pass. Identical maps are possible. Other clients can interfere between reads. The Air75 filters cannot prove revision or firmware. Physical framing and recovery remain unverified.

## Changed files

- Core under `packages/core/src/` — new `snapshot.ts`, public exports in `index.ts`, strict framing in `protocol.ts`, single-attempt reads in `device.ts`, profile separation in `yamlConfig.ts`.
- Web under `packages/web/src/` — session and snapshot operations in `bridge.ts`, controls and connection lifecycle in `app.js`, wrapping toolbar actions in `app.css`.
- Tests — new `packages/core/test/snapshot.test.ts`, updated `packages/core/test/protocol.test.ts` and `packages/web/test/readOnly.test.ts`.
- Documentation — `AGENTS.md`, `README.md`, `README.ru.md`, `docs/ARCHITECTURE.md`, `docs/HARDWARE_VALIDATION.md`, `docs/KNOWN_ISSUES.md`, `docs/ROADMAP.md` and this report.

## Verification and safety

Node.js 22.14.0 and pnpm 12.29.0. No dependency changes.

| Check | Result |
|---|---|
| Frozen offline installation | Passed with the local package cache |
| `pnpm test` | 118 passed across nine files, including both captured payloads, unknown slots, uint32 limits, invalid files and frames, failure injection, disconnects and write guards |
| `pnpm lint` | Prettier, core compilation and web type checking passed |
| Additional checks | Strict TypeScript check of the snapshot and read-only test files, `node --check packages/web/src/app.js` and `git diff --check` passed |
| `pnpm build` | Production build passed |
| Production bundle smoke test | Node VM with simulated DOM and WebHID. No startup reads, two read pairs for connection and export, local editing, disabled Write and Apply with no handlers, successful file check without WebHID. No real browser or disk download tested. |

The bridge rejects configuration and RGB calls before opening a device. The original transport blocked data writes and the tested RGB handshakes. Task 04R showed that a wider typed array could pass its element comparison. Task 04F pins the read allowlist and validates owned bytes. Tests also call inherited core write methods through the fake adapter. Only read primes can pass. Offline reconstruction has no transport dependency. No physical HID access, restoration, firmware changes, resets, RGB changes or upstream merges took place.

## Recommended next task

Complete independent review of Task 04F before committing. Then reconcile Air75 layout indices and labels against captured defaults and the unmerged layout work. Add legacy bracket-profile migration tests and confirm raw snapshots stay independent of display names. Keep writes locked. Separate, explicitly authorized read-only evidence of complete GET frames is still needed before relying on physical recovery.
