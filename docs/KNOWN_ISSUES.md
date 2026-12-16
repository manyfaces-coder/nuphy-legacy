# Known issues

The [accepted Task 02 audit](reports/task-02.md) records the pre-fork findings with revision-pinned sources. Task 03 prevents live configuration in the application. The underlying protocol limitations remain.

## High priority

- **Sparse YAML can lose data.** [Decoding](../packages/core/src/remapDecode.ts) preserves unknown words only at named indices. Air75 now names 100 of 256 positions in each mode. Older exports could omit Mac arrows at 149–152. [Rebuilding](../packages/core/src/yamlConfig.ts) starts both modes from defaults, including an omitted section. Only a complete snapshot preserves all slots.
- **Bracket ambiguity.** Original Air75 exports used reversed physical IDs. Unmarked files can also have literal names. [Migration](reports/task-05.md#profile-migration) requires a choice for these inputs. A single convention cannot represent a mixed file. Older readers may ignore the new marker.
- **Response identity.** [Parsing](../packages/core/src/protocol.ts) checks report ID and exact size. The captures do not establish a GET mode echo. A stale response of the right shape could pass. File checksums cannot validate the source. The upstream device layer lacks write readback.
- **Operation overlap.** Task 02 reproduced interleaved RGB transactions with a fake device. Writes remain blocked. The [Task 04F adapter](reports/task-04f.md) rejects overlapping operations on one WebHID device object, including direct wrappers. The bridge rejects ambiguous selections. A pending browser call can delay reuse of that object until cleanup finishes. Other tabs, distinct handles and external clients can still interfere. Save drafts before disconnecting or starting a new session.
- **Recovery reference.** Nudelta is useful for independent native I/O comparison, but shares the keymap data and has no RGB implementation. Its [binary loader](https://github.com/donn/nudelta/blob/846874860c14a844e8316ba108511c0a07d985b4/src/main.cpp#L135-L164) does not require a complete read. Do not use that path for automated recovery.

## RGB failure

See the [macOS observation](HARDWARE_VALIDATION.md#reported-before-task-03). The upstream [lighting sequence](../packages/core/src/device.ts) sends two six-byte requests and two 1,032-byte data reports with delays of 30, 30, 30 and 150 ms. There is no RGB readback. [Templates](../packages/core/src/data/lighting.ts) patch RGB at frame offsets 533–535 and the effect at config offset 144. The original raw capture was not committed.

Hypotheses, strongest evidence first, remain unconfirmed.

1. Firmware busy state or missing exchange. Linux keymap stalls are documented. [Older mixed Apply notes](../util/usb/docs.md) include intervening reads and a final report 7. [Later lighting notes](../util/nuphy-console-notes.md) describe four writes. Different workflows prevent concluding that extra reports are required.
2. Firmware, effect or template state mismatch. Unknown configuration fields are replayed. Only Static and Reaction have direct upstream effect evidence.
3. Overlapping operations or a competing client. Mock overlap was reproducible. No incident trace confirms it.
4. Browser or macOS HID routing, access or framing. The first RGB success and physical remap weaken a fixed framing explanation. Capture the exact failing stage and OS error first.

## Unmerged layout work

[Task 05](reports/task-05.md) selectively adopted the Air75 corrections from [Nupsi bd15225](https://github.com/apelleti/nupsi/compare/609d7c2...bd15225). [Layout tests](../packages/web/test/layouts.test.ts) cover the Mac arrows, both bracket keycaps, Windows Print Screen and preset defaults. Cross-mode copying and changes to other models remain outside scope. The [profile tests](../packages/core/test/profiles.test.ts) cover own-property checks and legacy migration. These checks establish consistency with supplied payloads. Physical behavior across firmware versions remains unverified.

## Other limits

- Four modifier flags plus a base key encode many chords. Some special keycodes reuse modifier bits. Do not promise arbitrary combinations or macros.
- The lighting catalog, editor labels and included layout data are inherited. Full localization, accessible redesign, standalone guide and desktop packaging are planned.
- No automatic firmware identification in WebHID. Host OS, side-switch mode and keyboard firmware must be recorded separately.
