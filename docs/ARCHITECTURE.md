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

The editor disables Write and lighting Apply with no send handlers. Both bridge write methods reject before opening a device. There is no runtime override. The adapter rejects all data writes and all request packets except the exact Air75 Win and Mac keymap requests. Tests exercise both layers using a fake device.

The current target uses product string `Air75`, VID/PID `05ac:024f` and vendor usage `ff00:0001`. These are filters, not proof of revision. A WebHID grant may be reused on startup and hotplug. No guide should import this startup path.

A read sends `05 84 D8 00 00 00` for Windows or `05 84 D4 00 00 00` for Mac, then requests feature report 6. The core includes the report ID at offset zero. The adapter passes it separately on send. The decoder skips eight bytes and reads little-endian 32-bit words. Captured defaults contain 256 words per mode. Current parsing does not prove a complete response. RGB handshakes also use ID 5, so allowing that ID alone would be unsafe.

## Next boundaries

- **Snapshots and profiles.** Keep both raw maps and identity metadata independent of the sparse `keys` and `mackeys` profile. Represent unknown slots exactly. Diff the full candidate against a validated baseline. Separate local edits, merge and complete restoration. Never infer lighting state from a keymap.
- **Writes.** Serialize operations per physical keyboard. On disconnect invalidate outstanding work. Require current identity, complete backup, preview, consent, per-mode readback and explicit partial or uncertain outcomes. Separate RGB independently by model and firmware. See [release gates](HARDWARE_VALIDATION.md).
- **Additional models and transports.** Add descriptors, verified layouts, fixtures and explicit capability checks per model. Keep protocol logic shared. Evaluate desktop WebHID first and native HID only when evidence warrants it. Verify Windows collection routing, Linux permissions and macOS behavior separately.
- **Localization and guide.** Use stable message IDs, model-specific shortcut data and local English/Russian dictionaries. Record physical keys, mode, action, hold conditions, version limits and evidence. Keep language outside session and device state. Generate searchable static pages, for example `/en/guide/air75-v1/` and `/ru/guide/air75-v1/`, with localized metadata, language links, canonical URLs and a sitemap. Bundle both locales and the search index for offline desktop use. Test cold start without a device, browser HID support or network.
