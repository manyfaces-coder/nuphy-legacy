# Known issues

The [accepted Task 02 audit](reports/task-02.md) records the pre-fork findings with revision-pinned sources. Task 03 prevents live configuration in the application. The underlying protocol limitations remain.

**Task 13:** the separate private beta has an explicit, one-map Apply/Restore path. The default bundle remains read-only. No simulator test resolves firmware, stale responses, concurrent external writers, power loss or emergency recovery. Altered left Alt/Meta mode-marker positions, ambiguous words and unsupported functions deliberately block affected operations. No automatic retry. See [private beta policy](HARDWARE_VALIDATION.md#task-13-private-local-build).

## High priority

- **Sparse YAML can lose data.** [Decoding](../packages/core/src/remapDecode.ts) preserves unknown words only at named indices. Air75 now names 100 of 256 positions in each mode. Older exports could omit Mac arrows at 149–152. [Rebuilding](../packages/core/src/yamlConfig.ts) starts both modes from defaults, including an omitted section. Only a complete snapshot preserves all slots.
- **Bracket ambiguity.** Original Air75 exports used reversed physical IDs. Unmarked files can also have literal names. [Migration](reports/task-05.md#profile-migration) requires a choice for these inputs. A single convention cannot represent a mixed file. Older readers may ignore the new marker.
- **Response identity.** [Parsing](../packages/core/src/protocol.ts) checks report ID and exact size. The captures do not establish a GET mode echo. A stale response of the right shape could pass. File checksums cannot validate the source. The upstream device layer lacks write readback.
- **Operation overlap.** Task 02 reproduced interleaved RGB transactions with a fake device. The ordinary build remains read-only. The [Task 04F adapter](reports/task-04f.md) rejects overlapping operations on one WebHID device object, including direct wrappers. The bridge rejects ambiguous selections. A pending browser call can delay reuse of that object until cleanup finishes. Other tabs, distinct handles and external clients can still interfere. Save drafts before disconnecting or starting a new session.
- **Recovery reference.** Nudelta is useful for independent native I/O comparison, but shares the keymap data and has no RGB implementation. Its [binary loader](https://github.com/donn/nudelta/blob/846874860c14a844e8316ba108511c0a07d985b4/src/main.cpp#L135-L164) does not require a complete read. Do not use that path for automated recovery.

## Connection evidence · 14F8

Optional localized connection details distinguish failures observable in the current attempt. The generic error seen earlier in the embedded browser cannot be retrospectively classified. The owner's [separate 14F7 metadata](reports/task-14f8.md) does not establish why the earlier attempt failed.

## Static activation · 14F14D

**Low L1 · Legacy receipt display.** As documented again in the 15A audit, a pre-14F14C single-key receipt without an attempt ID can appear successful without the later storage acknowledgment. The owner’s new 15A exports do not resolve this limitation. The display issue for older receipts identified in `AUDIT-14F14D.md` remains open. Keep the original export for comparison. The [successful 14F14D owner check](HARDWARE_VALIDATION.md#task-14f14d) covers a new receipt.

### Earlier observations through 14F14C

The owner confirmed 14F13 selection from red. Palette readback alone does not establish activation, optical accuracy or persistence. The owner saw 14F14 change orange to red. No accompanying log establishes palette or layout equality. Stage 1 had a full receipt and visual confirmation. The earlier Stage 2 trial lost its receipt, leaving only the reported visual result. Browser history depends on the same origin, profile and retained site data. Older entries may survive if storage fails. Compare the full JSON with the initial export. A partial sequence may leave red selected or a preset replaced. Browser palette copies may be lost with site data and cannot restore lighting. [Evidence and limits](HARDWARE_VALIDATION.md#task-14f14c). The historical template sender below is excluded from the current private UI.

## Historical RGB failure

Task 14 permitted two private effects only. A first Static attempt on the owner’s keyboard failed at 4/4 with no visible change. The owner tested [14F](reports/task-14f.md) and observed a flash followed by a similar purple across selections. No programmatic color selection was confirmed in those early attempts. See the [14F3 investigation](reports/task-14f3.md). See [Task 14](reports/task-14.md).

See the [macOS observation](HARDWARE_VALIDATION.md#reported-before-task-03). The upstream [lighting sequence](../packages/core/src/device.ts) sends two six-byte requests and two 1,032-byte data reports with delays of 30, 30, 30 and 150 ms. There is no RGB readback. [Templates](../packages/core/src/data/lighting.ts) patch RGB at frame offsets 533–535 and the effect at config offset 144. The original raw capture was not committed.

An [offline regression and limited planner](reports/task-07.md#offline-correction-colour-selection-and-the-send-error-are-separate) confirm that the old code edits the wrong colour bytes for Breathing under the evidence for one 0x0119 unit. That explains an ineffective colour change after an accepted send, not the historical Chrome rejection on the owner's Air75. The planner remains offline.

The legacy builder also consumes the previous picker value for effects with no colour control, including Off. The offline planner now drops that value for all five such catalog entries and does not generate a byte plan for them. The inherited builder is unchanged and is not a fix for the physical send failure.

Hypotheses for the send rejection remain unconfirmed.

1. Firmware busy state or missing exchange. Linux keymap stalls are documented. [Older mixed Apply notes](../util/usb/docs.md) include intervening reads and a final report 7. [Later lighting notes](../util/nuphy-console-notes.md) describe four writes. Different workflows prevent concluding that extra reports are required.
2. Firmware, effect or template state mismatch. Unknown configuration fields are replayed. Only Static and Reaction have direct upstream effect evidence.
3. Overlapping operations or a competing client. Mock overlap was reproducible. No incident trace confirms it.
4. Browser or macOS HID routing, access or framing. Success with keymaps cannot establish lighting support. The original Chrome failure stage is unknown.

## Unmerged layout work

[Task 05](reports/task-05.md) selectively adopted the Air75 corrections from [Nupsi bd15225](https://github.com/apelleti/nupsi/compare/609d7c2...bd15225). [Layout tests](../packages/web/test/layouts.test.ts) cover the Mac arrows, both bracket keycaps, Windows Print Screen and preset defaults. Cross-mode copying and changes to other models remain outside scope. The [profile tests](../packages/core/test/profiles.test.ts) cover own-property checks and legacy migration. These checks establish consistency with supplied payloads. Physical behavior across firmware versions remains unverified.

## Other limits

- Four modifier flags plus a base key encode many chords. Some special keycodes reuse modifier bits. Do not promise arbitrary combinations or macros.
- The inherited protocol and layout data remain model-specific. Both guide locales, the redesigned interface and secondary-dialog localization are present; software checks do not establish complete accessibility. Native desktop packaging remains a future possibility.
- No automatic firmware identification in WebHID. Host OS, side-switch mode and keyboard firmware must be recorded separately.
