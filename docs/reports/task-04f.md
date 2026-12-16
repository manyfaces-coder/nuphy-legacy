# Task 04F — Snapshot safety remediation

2026-12-16 · NuPhy Legacy · `main` based on `6d49cc6` · uncommitted

**Status — offline checks passed. Independent review is pending.** The six Task 04R findings have implementation changes and regression coverage. Task 04 remains unapproved for commit. See the [original implementation and format](task-04.md) and the [hardware policy](../HARDWARE_VALIDATION.md).

## Remediation matrix

| Task 04R finding | Root cause | Change | Regression evidence |
|---|---|---|---|
| 1 · High · Operation isolation | A page-wide bridge flag left direct wrappers free to interrupt capture. | The [adapter](../../packages/web/src/webHidTransport.ts) reserves each WebHID device object synchronously before opening. A pair keeps its own token across both open/read/close cycles and verification. Direct channels hold the same reservation until close settles. | Competing Mac read and raw open during Windows capture, direct open during hashing, concurrent stages, pending open/close and reuse of stale channels. |
| 2 · High · Request bytes | Element comparisons allowed wider views. The filter trusted mutable descriptor arrays and caller slicing. | The adapter checks the built-in typed array brand, copies the bytes, compares all six bytes with private frozen request definitions and sends only the copy's ID and five payload bytes. Its mode assignment is independent of the exported core headers. | Wide and clamped arrays, plain arrays, buffer, DataView, wrong ID, wrong length or content, modified descriptor, misleading slice method and offset view. |
| 3 · High · Cancellation | Session checks ran only after each mode. | The [bridge](../../packages/web/src/bridge.ts) cancels the active owner on disconnect or reselection. The adapter checks ownership and cancellation around asynchronous I/O. Only the current owner can clean up or release. | Disconnect in open, send, receive and close for each mode, cancellation during digest verification, pending direct close and same-device reselection. Each second-mode stage also has a failure test. |
| 4 · Medium · Stale callbacks | An old initial read could clear a new selection. A global busy flag blocked unrelated replacements. | The [editor](../../packages/web/src/app.js) checks the originating session before publishing a connection, reporting errors, loading a profile or downloading an export. The bridge checks selection tokens. Separate devices have independent reservations. | Late successful and failed responses after reconnect, stale chooser completion, delayed YAML import and a replacement device completing while its predecessor drains. |
| 5 · Medium · Profile confusion | A snapshot missing its format field could become an empty draft. | The [profile loader](../../packages/core/src/yamlConfig.ts) rejects recognizable fragments and mixed files before changing the draft. It accepts empty documents, empty maps, null sections and sparse legacy profiles. | Missing format, isolated snapshot fields, damaged and mixed documents, legacy examples, invalid import with a nonempty draft and intentional empty import. |
| 6 · Medium · Runtime array validation | Iterator-based copying could substitute inherited values or shorten the validated map. | The [codec](../../packages/core/src/snapshot.ts) reads exactly 256 own indexed data properties per mode, validates uint32 values, freezes its copies and requires two 1,024-byte outputs in the shared reconstruction path. | Sparse and inherited slots, misleading iterator, digest over shortened data, unsigned boundaries, independent output lengths and every reconstructed word. |

The new tests reproduced failures before the corresponding fixes. In particular, the original UI cleared an already connected replacement when the previous read settled. The direct-wrapper test now rejects the competing operation before it opens the device.

## Verification

Node.js 22.14.0, pnpm 12.29.0, Vitest 3.2.7 and Vite 6.4.3. Existing dependencies and lockfile were unchanged. All device objects were simulated. UI tests ran against the application callbacks with a minimal simulated DOM. No physical keyboard, real browser or downloaded file was tested.

| Check | Outcome |
|---|---|
| `pnpm test` | **147 passed in 10 files**, up from 118 in nine files. Includes [adapter and bridge tests](../../packages/web/test/readOnly.test.ts), [editor tests](../../packages/web/test/appSafety.test.ts) and [snapshot tests](../../packages/core/test/snapshot.test.ts). |
| `pnpm lint` | Prettier, core compilation and web TypeScript checks passed. |
| Additional checks | Strict no-emit TypeScript check of all three test files, `node --check packages/web/src/app.js` and `git diff --check` passed. |
| `pnpm build` | Core and production web build passed. |
| Additional in-memory probes | Independently parsed both annotated Air75 payloads and checked all 512 words, both byte streams and the SHA-256 digest. All 24 synthetic full-map mutation cases reconstructed exactly. Competing direct read and raw open were refused during a paused Windows request. |

The v1 snapshot of the Windows and Mac fixtures retained the Task 04R digest `f2b09acb77bf777a06ce902e6f6321ae5312e8ed2bb73ff893da0e25ca299eee`. This checks compatibility with those inputs only.

## Remaining limits and hardware safety

- Ownership is shared by wrappers around the same `HIDDevice` object within one adapter instance. Separate handles, tabs and external clients can still interfere. USB identifiers alone cannot safely correlate physical units. The adapter rejects contention. An outstanding browser operation must settle before cleanup and reuse of the same object. A direct channel caller must close its channel.
- The [USB notes](../../util/usb/docs.md#L24-L28) and [Task 02 audit](task-02.md#L24-L31) support the request sequence. The annotated dumps contain payloads only. Exact 1,032-byte framing with ID 6 and seven opaque bytes remains a conservative software rule. Physical GET headers, firmware version and revision are unverified.
- **Correctly framed stale or wrong-mode firmware responses remain indistinguishable until sufficient hardware evidence is available.** Mode labels follow request order. Tests demonstrate that swapped firmware responses can pass and identical maps are accepted. Offline checks establish file integrity and byte reconstruction. They cannot prove physical device state, response freshness or authenticity.
- **Configuration and lighting writes remain blocked.** Write and Apply are disabled without handlers. Bridge calls reject before opening. Adapter data sends reject and only the two reviewed short read requests can reach the fake feature-send method. Inherited core write methods can attempt read primes through the adapter. No restoration command exists in the snapshot path. No physical HID access, firmware update, reset, RGB experiment, upstream edit, commit or push occurred.
