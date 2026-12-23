# Task 07 — Offline RGB stage diagnostics

RGB remains disabled. The original simulation adds no device capability, live transport, or proposed firmware command. The follow-up browser action compares metadata only. No physical keyboard was opened or used for development or verification.

## Evidence and limits

- The [owner's earlier Air75 V1 observation](../HARDWARE_VALIDATION.md#reported-before-task-03) on macOS/Chrome included no confirmed host color change (owner clarification at 14F3) and repeated failures with “Failed to write the feature report”. The failing stage, exact application revision, browser/OS builds and firmware are unknown. The onboard Fn lighting path does not verify host RGB.
- The [historical Linux record](../../VALIDATION.md#validated-boards) for Air75 firmware 0110 reports solid-colour and Static/Reaction results and separate keymap commit stalls and silent drops. It does not establish either the owner's firmware or the cause of the RGB failure.
- The [later RGB-only capture notes](../../util/nuphy-console-notes.md#lighting-wire-format--recovered-by-usb-capture-usbmon-full-data) describe four feature writes; the raw capture is not in the repository. The [older mixed RGB/keymap notes](../../util/usb/docs.md#nuphy-console-applywrite) include reads and a report 7 in a different workflow. They do not establish a missing RGB exchange. The [Task 02 audit](task-02.md) reproduced overlap with fakes, not with the owner's device.
- Existing [legacy code](../../packages/core/src/device.ts) opens one channel, sends handshake 1, handshake 2, frame, then config and closes the channel. There is no RGB GET, retry, separate commit report or readback. Its fixed delays are implementation behavior, not verified optimal hardware timing. A failed cleanup can mask an earlier send error in the legacy method's thrown exception.

## What the mock records

The [internal fixture](../../packages/core/src/mockLightingTrace.ts) invokes the unchanged legacy sequence with a fixed synthetic colour/effect and a local fake. It accepts no device, transport, custom packets or real lighting profile. The [tests](../../packages/core/test/mockLightingTrace.test.ts) use a scoped fake clock and scheduler. No transport, UI or package export imports the fixture.

| Stage | Report ID and length (including ID) | Simulated elapsed time in a clean run |
| --- | --- | --- |
| Open | — | 0 ms |
| First handshake | 5, 6 bytes | 0 ms |
| Second handshake | 5, 6 bytes | 30 ms |
| Colour frame | 6, 1,032 bytes | 60 ms |
| Configuration | 6, 1,032 bytes | 90 ms |
| Close | — | 240 ms |

The trace contains the stage, outcome, relative elapsed time, report ID/length and generic synthetic error kind. It contains no payload bytes, raw exceptions, device identifiers, real settings, keystrokes or absolute timestamps. A clean simulation reports completion with the effect unverified. A synthetic stage failure stops the remaining sends; an opened channel still closes once. Dual failure records both send and close stages. Separate explicitly started mock runs produce independent traces. An attempted read is rejected as an unexpected action.

## Passive WebHID report-size check

Connect one wired Air75 V1 with **Connect keyboard** as usual (this performs the existing keymap reads). Under **Tools**, select **Check RGB report sizes** / **Проверить размеры RGB**. This action uses only `HIDDevice.collections` on the already selected device: no enumeration, permission prompt, open, close, feature request, or other keyboard I/O. **Copy report** / **Скопировать отчёт** copies only the local JSON summary. Nothing is uploaded or copied automatically.

The four packets in the offline builder use feature IDs `0x05` and `0x06`. Their data lengths for a WebHID send would be 5 and 1,031 bytes respectively, excluding the separately supplied report ID. The check walks the visible collection tree and sums `reportSize × reportCount` in bits for one complete visible description per ID, including constant/padding items, then rounds up to bytes. See the [WebHID report item definition](https://wicg.github.io/webhid/#hidreportitem-dictionary) and [Chromium's HID metadata conversion](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/modules/hid/hid_device.cc#L156-L185).

- `matches-visible`, `below-visible` and `exceeds-visible` compare only the lengths shown by WebHID.
- `not-visible` means the ID did not appear in the exposed metadata. `ambiguous` means multiple descriptions had the ID and were not merged. `unknown` means the required metadata was incomplete, invalid, or could not be counted safely.
- Every result says `acceptance: "unverified"`. This is not the effective browser limit: the [Chromium size guard](https://github.com/chromium/chromium/blob/main/services/device/hid/hid_connection.cc#L122-L151) is feature-flagged and checks a device-wide maximum, not the visible per-ID description. [Protected reports can be omitted](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/modules/hid/hid_device.cc#L398-L414). A match cannot rule out a browser restriction or a native macOS/keyboard rejection. A mismatch cannot establish which stage failed. The report contains no raw descriptor, usage fields, device identifiers, timestamps, firmware, or keymaps.

Use existing [Chrome HID logs](https://developer.chrome.com/docs/capabilities/hid#dev-tips) if available to look for a past failure; do not reproduce a physical RGB write to obtain a fresh log under this task. Both write gates are unchanged. On December 17, 2026 at 14:21 (UTC+7), the owner shared a passive report for a wired Air75 V1 on Yandex Browser/macOS using a local working build based on `82cd78f` with uncommitted metadata changes. Visible payloads were 5 bytes (ID `0x05`) and 1,031 bytes (ID `0x06`), both `matches-visible`, with `acceptance: "unverified"`. Exact browser/macOS versions, keyboard firmware and build revision were not confirmed. This is metadata, not an RGB read or write, and does not establish what happened in the earlier Chrome incident.

## RGB backup evidence: preserved bytes are not a restore image

The [independent author's report](https://github.com/apelleti/nupsi/issues/1) describes one Air75 V1 on Apple Silicon macOS, using native Python HID on firmware reported as `0x0119`. The author reports a 262-byte config response and a colour frame, with different read and write headers. The author's suggested Mac/Win bank layout remains a hypothesis for the owner's board. The checked-in [Legacy templates](../../packages/core/src/data/lighting.ts) are outgoing reports, not backup reads, and cannot fill missing bytes.

The [pinned implementation](https://github.com/LYL010-ADELA/nuphy-air75-claude-light/blob/7a82eb52aacff0f78b6e83fcbdddd447fdc2d7f5/nuphy_light.py) requests config, then frame, each with a short feature send and GET. The interface probe also sends a request. GET copies at most 1,032 bytes, so the saved data cannot establish whether the complete original response was that size. The config check accepts lengths greater than 144 rather than verifying exactly 262. The 1,032-byte frame check happens after truncation. The backup replaces headers and stores normalized outgoing images, including the files labelled `orig`; it is not an opaque raw archive. Restore sends those files without readback. Neither path is suitable to adopt as-is.

Assuming the reported read lengths, this is the byte accounting for that conversion. Ranges are zero-based, end-exclusive, and include the report ID at offset 0.

| Reply | Raw read bytes | Body copied unchanged | Header replaced | Tail assumed zero |
| --- | ---: | --- | --- | --- |
| Config | 262 | `[14, 262)` (248 bytes) | `[0, 14)` | `[262, 1032)` (770 bytes) |
| Frame | 1,032 | `[8, 1032)` (1,024 bytes) | `[0, 8)` | None |

The [synthetic test-only rehearsal](../../packages/core/test/mockLightingRecovery.test.ts) checks config/frame order, mocked session/switch labels, strict lengths and expected prefixes for this fixture. It checks that full raw bytes survive an offline round trip and that different raw headers can have identical copied bodies. The labels are supplied by the fixture, not decoded from the response. Nothing produces an outgoing packet, reads from a device, or verifies bank identity, freshness, header substitution, padding or recoverability. Present evidence supports a lossless archive of what was read, not an exact restore image or a verified physical backup.

## Offline correction: colour selection and the send error are separate

A later, separately approved passive macOS USB registry check identified the owner's wired Air75 V1 as `05ac:024f` with `bcdDevice = 0x0124` (1.24). [USB defines this as a device-reported release number](https://learn.microsoft.com/en-us/windows-hardware/drivers/usbcon/usb-device-descriptors), not a mapping to NuPhy's updater versions or proof of firmware identity. The [other Air75 0124 report](https://github.com/donn/nudelta/issues/37) concerns a keymap error, not RGB. No matched RGB-read safety evidence for 0x0124 was found.

**Colour-selection bug reproduced.** The legacy builder changes the same Static colour triplet at bytes 533–535 for every effect and sets only the second config bank's effect selector. A separate [0x0119 Air75 V1 observation](https://github.com/apelleti/nupsi/issues/1) reports that Breathing uses different palette locations for the two banks, and confirmed blue on both switch positions. The regression changes blue for Breathing with the old builder: only frame byte 535 changes, while both Breathing slots are unchanged. The WebHID IDs and data lengths stay identical for Static, Breathing, and different colours. The [old Nupsi UI](https://github.com/apelleti/nupsi/blob/609d7c22ee71985e6f13b5673b7dd8d29a80a314/packages/web/src/app.js#L969-L1068) also initializes the controls to Static/red on open and treats a resolved operation as success, without reading the actual lighting state. Neither behaviour implies a transport rejection.

The [new internal planner](../../packages/core/src/air75RgbColorPlan.ts) models just the visually observed Breathing case. Given an archived pair of raw RGB response shapes attributed to Air75 V1 release 0x0119, and an explicit selection of the first or second bank, it checks the lengths, response prefixes and both bank signatures. It proposes only the minimal before/after changes in the selected bank's Breathing colour at offset 50 or 554. It refuses to change the effect, palette selection or brightness. Other effects, incompatible or unknown release, converted images, unexpected report framing, nonzero palette index, or unverified brightness range are unsupported. Bank names do not imply Mac/Win, and the supplied release/shape do not authenticate a capture or establish freshness.

**Hidden-colour regression.** Nupsi's legacy UI hid the colour picker for five of the 20 catalog entries, including Off, but still passed its old value to the builder. The internal offline planner now uses the same effect catalog and represents those selections without inspecting or carrying a colour value. This effect-only intent produces no byte plan: the catalog is not evidence that an effect change is safe. Tests compare two prior colours across all 20 entries, verify the five cases ignore even a missing or unreadable colour, and reject every entry on 0x0124 or an unknown USB release. Only the already-active 0x0119 Breathing case can propose a colour diff. The disabled UI and legacy packet builder were not changed.

This is an **offline preview**, not a verified hardware fix. [Synthetic regression tests](../../packages/core/test/air75RgbColorPlan.test.ts) ensure neither original response is changed, no bytes outside the selected colour are proposed, and 0x0124 cannot produce a plan even with otherwise matching bytes. No app UI, transport, protocol allowlist or package entry point uses the planner. It does not construct a replacement header, zero-pad a config, emit an outbound report or enable writes.

**Historical Chrome rejection not isolated.** The [pinned legacy adapter](https://github.com/apelleti/nupsi/blob/609d7c22ee71985e6f13b5673b7dd8d29a80a314/packages/web/src/webHidTransport.ts#L47-L65) already splits ID from payload in both request and data sends. [Chromium](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/modules/hid/hid_device.cc#L504-L514) uses the same message when any feature send returns a failure. It is not a report-length diagnosis, an open error, a GET error, or proof of a permission denial. A browser check or [macOS IOHID rejection](https://github.com/chromium/chromium/blob/main/services/device/hid/hid_connection_mac.cc#L148-L174) can both lead to it. The later Yandex descriptor matches do not prove older Chrome's checks or tell which of the four sends was rejected. Earlier successful keymap reads exercised a different short request and a feature GET, not either long RGB feature SET. The audited re-entrancy problem is reproducible with mocks only; no matching failure log was recovered from the incident. A same-revision trace identifying the first failed stage and relevant browser or native code would be needed to isolate transport; do not try a speculative write to obtain it.

## OEM Console read-path rehearsal

The owner supplied the [NuPhy Console 1.0.3 Windows installer](https://nuphy.com.au/pages/nuphy-console). Static examination matched the expected installer SHA-256, decoded its Inno Setup archive in memory, identified the Air75 member from the internal file index and checked its archive checksum. No vendor binary was executed and no keyboard was accessed. Inspection linked imports and call sites to the Air75 Apply path: `GetProfile` queries the selected profile; a separate, conditional `GetLedRgbTab` queries the palette. Both send a short selector and then call [Windows HID feature GET](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/hidsdi/nf-hidsdi-hidd_getfeature). The same parent workflow can write settings later. Neither a standalone backup UI nor a revision-specific guarantee of non-mutation was verified.

| Rehearsal intent | Response checks justified by the observed path | Body span consumed |
| --- | --- | --- |
| Profile | Requested report ID `0x06`, returned command `0x83` | 254 bytes after the first eight bytes of an ID-inclusive envelope |
| Palette frame | Requested report ID `0x06`, returned command `0x88` | 1,024 bytes after the first eight bytes of an ID-inclusive envelope |

**1,032 is the Windows GET buffer capacity**, not an observed USB response length. The mock explicitly models an ID-inclusive envelope with enough bytes for the corresponding copy. It does not infer whether Windows pads, how a given browser exposes the ID, or whether any other header byte identifies a bank or a request. The accepted profile length can be 262 bytes or longer within the model; the frame copy reaches the modeled capacity. Known clipping or oversize fails rather than silently truncating. The source uses a short SET-feature transfer to select each read; a Windows buffer convention is not permission to replay its bytes through WebHID.

The [test-only script runner](../../packages/core/test/fixtures/mockOemRgbRead.ts) rehearses profile then palette frame as two logical read intents, not the entire OEM Apply workflow. It stops on the first invalid response, context change or disconnect, never retries, and has no writer or transport. On a successful synthetic run it verifies a private in-memory round trip of the original bytes, including everything outside the consumed body. The summary contains only intent names, outcome, observed lengths and verification flags; no raw responses, device identifiers or generated padding. Actual wire length, freshness, bank identity and recovery remain unverified. The [0x0119 rehearsal above](#rgb-backup-evidence-preserved-bytes-are-not-a-restore-image) serves a different purpose: accounting for an independent utility's specific normalization, not defining all valid OEM envelopes.

For an eventual hardware trial, first establish exact selector framing and risk on a matching spare wired Air75 V1 revision independently of these fixtures. If those preconditions are met, propose separate consent for **one explicit start, one profile select+GET, then one palette select+GET only if the first response and session match**. No config or colour writes, no retries, no firmware actions. Archive observed responses locally, share only sanitized lengths and status, and stop on any discrepancy or disconnect. The static analysis and this rehearsal do not clear that hardware gate for the owner's keyboard.

## OEM profile write: confirmed host padding

This is a static result from the same SHA-256-matched Air75 member of NuPhy Console 1.0.3 described above. It follows buffer initialization, the profile copy and the call to [Windows `HidD_SetFeature`](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/hidsdi/nf-hidsdi-hidd_setfeature), not just the executable's strings. The profile sender passes a 1,032-byte Windows buffer including the report ID. The ranges below are zero-based and end-exclusive; an API buffer is not itself a live USB trace.

| ID-inclusive range | Origin in the OEM profile sender |
| --- | --- |
| `[0, 8)` | An outgoing header with feature ID `0x06`, command `0x03`, and the selected profile slot (`0xB6` or `0xBA`); the remaining five header bytes are zero. |
| `[8, 262)` | The 254-byte profile body supplied by the caller. The successful read path copies this span out of the GET response. In the reviewed Apply path, the client replaces byte 8 with its selected-config flag and can edit fields later in the body. Offsets 9–13 remain read-derived in that path. The slot selector and flag do not prove physical Mac/Win identity. |
| `[262, 1032)` | Exactly 770 bytes zero-initialized by the host, not bytes recovered from the report or another bank. |

The [pinned Nupsi template](https://github.com/apelleti/nupsi/blob/609d7c22ee71985e6f13b5673b7dd8d29a80a314/packages/core/src/data/lighting.ts#L7-L17) has the same zero-tail boundary. Its observed `5A A5` at offsets 260–261 are inside the copied body: this OEM sender does not add them, and the read helper's command check does not verify them as a terminator or checksum. No separate commit report follows this profile write on the directly traced Apply path. The [older mixed-operation notes](../../util/usb/docs.md#nuphy-console-applywrite) tentatively label a different transfer as report 7; neither that note nor the static result establishes a universal commit step. The separate palette-frame helper also sends up to the same Windows API count on the reviewed path but takes a full 1,024-byte frame body after its own eight-byte header. The profile's 770-byte padding rule does not apply to that frame.

The [independent Python tool](https://github.com/LYL010-ADELA/nuphy-air75-claude-light/blob/7a82eb52aacff0f78b6e83fcbdddd447fdc2d7f5/nuphy_light.py#L49-L69) also appends zeros when its config response is shorter, but hardcodes a 14-byte prefix. It thereby replaces six bytes that the OEM sender treats as part of its profile body; the first of those bytes can be set by OEM caller state, not universally fixed to the captured template's value. Alignment of the zero tail is not enough to call the Python output an exact restore image.

This establishes a **host-side padding rule for the audited stock profile path**, not what the owner's unit reporting release `0x0124` does with the tail, whether a browser presents exactly the same read bytes, or which operation caused its prior RGB rejection. Do not treat padding as captured data or use it to infer a complete device backup. No physical write, restore or readback was performed and no write gate changed.

## Next evidence needed

1. **Before a host RGB read:** independently tie the known commands and exact response shapes to the owner's wired Air75 V1 and known device/firmware revision. Do not infer firmware from report length. Review a trustworthy matching protocol reference or already acquired sanctioned trace to see whether the feature sends only select read data, and what the browser actually returns (ID placement, raw length, any host-added padding). Use a single verified vendor collection. Separately approve the exact allowlisted sequence before writing or running a read adapter; the metadata check did not authorize it.
2. **Proposed initial read-only validation, only after that review and explicit consent:** a bounded, user-started config/frame comparison in one wired session, with a fixed switch position and no concurrent clients. Keep complete raw responses unchanged and local and share only lengths, framing status and equality. Stop on the first unexpected selection, length, prefix, disconnect or mismatch. Agreement alone cannot prove freshness or which bank the data represents.
3. **Before any physical RGB write:** verify independently that all intended settings are represented, including both modes and non-colour fields, and how the write format treats substituted headers and the unobserved config tail. Require a trusted recovery route with scoped readback, exact-diff review, and separate consent. Do not reuse fixed templates as backups or change framing, delays, permissions, firmware or write gates based on these results. A keymap snapshot cannot restore RGB. The original Chrome failure stage and cause remain unknown.

## Verification

Node.js 22.14.0 and pnpm 12.29.0. All 9 new mock tests passed; the full working-tree suite (including pending Task 06 changes) passed 254 tests in 15 files. Formatting, type checks and the production build passed. No hardware or real lighting timing was tested.

The metadata and recovery follow-up added 17 metadata/UI tests and 6 synthetic recovery tests. The full suite passed 277 tests in 17 files; lint/type checks, production build and `git diff --check` passed. No physical RGB reads or writes were tested.

The offline colour-selection follow-up added eight regressions. All 285 tests in 18 files passed, as did lint/type checks, the production build and `git diff --check`. The web bundle did not change. This does not establish a physical RGB fix on any revision.

The OEM read rehearsal added 15 tests. Strict TypeScript on the fixture and its test, all 300 tests in 19 files, lint/type checks, production build and `git diff --check` passed. The web bundle did not change.
