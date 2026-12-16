# Architecture

## Current build

NuPhy Legacy is a static Vite app in a pnpm workspace. It inherits [Nupsi at 609d7c2](https://github.com/apelleti/nupsi/tree/609d7c22ee71985e6f13b5673b7dd8d29a80a314). [Nudelta at 8468748](https://github.com/donn/nudelta/tree/846874860c14a844e8316ba108511c0a07d985b4) is a reference for HIDAPI and protocol behavior. The web app has no native runtime, backend or analytics. Fonts ship locally.

| Responsibility | Owner |
|---|---|
| Key indices, defaults, codes and modifier masks | [YAML resources](../res/) → [generator](../scripts/gen-data.mjs) → [generated TypeScript](../packages/core/src/data/). Captured lighting templates are separate. |
| Models and codecs | [Descriptors](../packages/core/src/descriptors.ts), [keymap protocol](../packages/core/src/protocol.ts), [profiles](../packages/core/src/yamlConfig.ts), [remap decoder](../packages/core/src/remapDecode.ts) and [lighting](../packages/core/src/lighting.ts) in `@nuphy-legacy/core` |
| Device operations | [NuPhyKeyboard](../packages/core/src/device.ts) opens and closes [abstract HID channels](../packages/core/src/transport.ts) for each operation. Upstream write APIs remain for compatibility and offline tests. |
| Application boundary | [Bridge](../packages/web/src/bridge.ts) owns selection, profile validation and device reads. [WebHID adapter](../packages/web/src/webHidTransport.ts) validates identity and frames reports. |
| Presentation | [Existing JavaScript editor](../packages/web/src/app.js), [layouts](../packages/web/src/keyboards.js) and [presets](../packages/web/src/presets.js) in `@nuphy-legacy/web` |

## Read-only boundary

The editor disables Write and lighting Apply with no send handlers. Both bridge write methods reject before opening a device. There is no runtime override. The adapter rejects all data writes. It checks the runtime byte-array type, copies the bytes and compares the copy with frozen Air75 Windows and Mac request constants independent of the exported core headers. Only that copy supplies the ID and five payload bytes to WebHID. Tests exercise the editor, bridge, direct wrappers and raw adapter channels with fakes.

The current target uses product string `Air75`, VID/PID `05ac:024f` and vendor usage `ff00:0001`. These are filters, not proof of revision. The UI requires an explicit connection. Offline checks work without WebHID. No guide should import this startup path.

A read sends `05 84 D8 00 00 00` for Windows or `05 84 D4 00 00 00` for Mac, then requests feature report 6. The core includes the report ID at offset zero. The adapter passes it separately on send. The decoder requires ID 6 and exactly 1,032 bytes including an eight-byte prefix, then checks the little-endian round trip of all 256 words. Bytes 1–7 are opaque. RGB handshakes also use ID 5, so allowing that ID alone would be unsafe.

## Air75 YAML profiles

The [core loader](../packages/core/src/yamlConfig.ts) scans for embedded snapshots and normalizes each mode into independent, validated remap entries. Physical IDs, output codes and modifier names must be own properties of the corresponding descriptor dictionaries. Both the editor and offline keymap builder use this result. The editor never reparses unchecked file contents into its draft.

For Air75, unmarked physical bracket IDs require an explicit convention. The editor offers a cancellable choice and rechecks the selection session before accepting it. Only the physical input names change under the old convention. Both draft and named-remap downloads use `serializeAir75Profile` to mark literal bracket inputs. See [Task 05](reports/task-05.md#profile-migration). This path does not process raw snapshots.

## Keymap snapshots

The adapter reserves each WebHID `HIDDevice` object before opening. A pair keeps one owner across both mode-specific open/close cycles and offline verification. Direct wrappers and direct channel opens use the same reservation. A closed channel cannot operate on or release a newer owner. A different device can proceed independently. This lock covers wrappers in one adapter instance. Other clients, tabs and separately exposed device objects are outside its scope.

The bridge invalidates the active session on disconnect or reselection. While a chooser or previously granted device lookup is pending, the bridge records which device objects disconnected during that attempt. A stale result for the same object requires a new selection. Other candidates and later attempts remain independent. In-flight browser calls can finish. The adapter checks cancellation at each stage, allows owned cleanup and discards cancelled results. The UI ignores callbacks from earlier sessions. Ambiguous selection or a failed transfer aborts capture. Both **Export remaps** and **Export snapshot** request new reads. **Save** exports the draft.

The [snapshot codec](../packages/core/src/snapshot.ts) freezes both raw arrays, checks the versioned JSON and digest, and reconstructs isolated payloads offline. It never invokes a device, fills defaults or applies aliases. See [Task 04](reports/task-04.md) for framing assumptions and file rules and [Task 04F](reports/task-04f.md) and [Task 04F2](reports/task-04f2.md) for regression evidence. The digest cannot establish response freshness, mode identity or physical device state.

## Next boundaries

- **Snapshots and profiles.** Keep both raw maps and identity metadata independent of the sparse `keys` and `mackeys` profile. Represent unknown slots exactly. Diff the full candidate against a validated baseline. Separate local edits, merge and complete restoration. Never infer lighting state from a keymap.
- **Writes.** Serialize operations per physical keyboard. On disconnect invalidate outstanding work. Require current identity, complete backup, preview, consent, per-mode readback and explicit partial or uncertain outcomes. Separate RGB independently by model and firmware. See [release gates](HARDWARE_VALIDATION.md).
- **Additional models and transports.** Add descriptors, verified layouts, fixtures and explicit capability checks per model. Keep protocol logic shared. Evaluate desktop WebHID first and native HID only when evidence warrants it. Verify Windows collection routing, Linux permissions and macOS behavior separately.
- **Localization and guide.** Use stable message IDs, model-specific shortcut data and local English/Russian dictionaries. Record physical keys, mode, action, hold conditions, version limits and evidence. Keep language outside session and device state. Generate searchable static pages, for example `/en/guide/air75-v1/` and `/ru/guide/air75-v1/`, with localized metadata, language links, canonical URLs and a sitemap. Bundle both locales and the search index for offline desktop use. Test cold start without a device, browser HID support or network.
