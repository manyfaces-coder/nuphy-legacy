# Known issues

The [accepted Task 02 audit](reports/task-02.md) records the pre-fork findings with revision-pinned sources. Task 03 prevents live configuration in the application. The underlying protocol limitations remain.

## High priority

- **Task 05 requirement · YAML dictionary validation.** The inherited [profile validator](../packages/core/src/yamlConfig.ts) can accept inherited object properties such as `constructor` as a physical key ID, output keycode or modifier. Reconstruction can then put a function into a keymap. Require own-property checks for all three dictionaries and regression tests rejecting inherited names in each position. Verify that invalid imports preserve the draft. This must be fixed before enabling configuration writes.

- **Sparse YAML can lose data.** [Decoding](../packages/core/src/remapDecode.ts) keeps unknown words as raw values only at named indices. The original Air75 definitions cover 100 Windows and 96 Mac indices out of 256 each. In an offline example, a modified Mac arrow at word 149 disappeared on export. [Rebuilding](../packages/core/src/yamlConfig.ts) starts both modes from defaults, including an omitted section. Never treat a partial export as a complete backup.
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

Reviewed [Nupsi bd15225](https://github.com/apelleti/nupsi/compare/609d7c2...bd15225) without merging or cherry-picking. The three commits include cross-mode copying, corrections and regression coverage.

| Area | Current issue and candidate correction |
|---|---|
| Mac arrows | The editor exposes four keys missing from [Mac indices](../res/Air75/indices_mac.yml). The branch maps Up, Down, Left, Right to words 149–152, consistent with the [dump](../util/usb/Air75_mac.annotated.hex). |
| Brackets | Air75 YAML indices and UI IDs are both reversed, partly cancelling one another. Review both modes together with the labels. The candidate uses left 68 and right 159 and corrects Air75 and Halo75 keycap IDs. Plan migration for old named profiles. |
| Scissors key | The Windows default and preset hint should reflect Print Screen (`sysrq`) at word 78 in the [dump](../util/usb/Air75_win.annotated.hex). The current UI shows Win+Shift+S. |
| Regression tests | [Layout tests](https://github.com/apelleti/nupsi/blob/bd152252bb900c1fbb2e78bd9bab4af65d9e1534/packages/web/test/layouts.test.ts) check named slots, defaults, bracket identity and positional alignment. [Copy tests](https://github.com/apelleti/nupsi/blob/bd152252bb900c1fbb2e78bd9bab4af65d9e1534/packages/web/test/copyMode.test.ts) cover both directions, Alt/Cmd position, raw and Fn values, hidden slots and repeatability. |

Task 02 ran 75 tests on that separate revision. The current project retains its own suite. Compare against source during tests to avoid stale compiled data. Cross-mode copying is outside the foundation scope.

## Other limits

- Four modifier flags plus a base key encode many chords. Some special keycodes reuse modifier bits. Do not promise arbitrary combinations or macros.
- The lighting catalog, editor labels and included layout data are inherited. Full localization, accessible redesign, standalone guide and desktop packaging are planned.
- No automatic firmware identification in WebHID. Host OS, side-switch mode and keyboard firmware must be recorded separately.
