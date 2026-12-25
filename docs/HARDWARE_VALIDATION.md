# Hardware evidence and safety

**One owner-reported Air75 V1 read-only check.** Development through [Task 05](reports/task-05.md) used simulated devices and existing fixtures. On December 16, 2026, the owner reported that revision `e2a8abc` connected over wired USB, downloaded a JSON snapshot and passed the app's offline check. Test procedure: macOS, local web app in Chrome; exact OS, browser and firmware versions not recorded. No hardware writing, verification of the two modes' identities, or restoration was tested. File integrity cannot establish response freshness or physical state. [Task 04](reports/task-04.md) verified reconstruction of both captured payloads offline. Full GET headers, mode identity and physical restoration remain unverified. Do not run the historical Nupsi procedure against this preview. The [upstream record](../VALIDATION.md) documents a different build.

## Task 15B

**Accepted Task 15 checkpoint.** The [independent 15B audit](reports/AUDIT-15B.md) records **PASS for the presentation increment**. The reviewers checked the canonical presets and the confirmed arbitrary-color workflow on an emulator. The owner accepted this increment. This verdict leaves the [original 15A audit](reports/AUDIT-15A.md) at **CONDITIONAL PASS** and the inherited L1 limitation open. The normal build remains read-only. Hardware writes remain experimental and confined to the separate private local build.

2026-12-24 · Private presentation changes only. The ten named swatches supply literal RGB values to the existing local draft. Screens and keyboard LEDs can look different. The initial fifth swatch is independent of any device observation. Emulator checks only. No 15B physical approval.

## Task 15A

**Independent audit · CONDITIONAL PASS.** AUDIT-15A.md reviewed the private Mac ZIP with SHA-256 `e9d6676719d528a9a0dbe9f32fb3dfdf3496e47c1570e0659ec154aec8dee954`. It approved a single conditional owner-operated acceptance check. The review itself used synthetic evidence. [L1 remains open](KNOWN_ISSUES.md#static-activation--14f14d).

**Subsequent owner acceptance · conditions fulfilled.** For 15A at `e93ae5a` the owner confirmed the physical change from #0080FF to #FF8000 on the wired Air75 V1, three verified settings writes, four matching comparisons of both layouts, successful closure and normal physical input. Immediate and recovered JSON exports matched after a full browser restart. This is the owner's report, separate from the unchanged independent verdict. Exact firmware, OS and browser versions for the physical check are unreported.

**Outside the audit.** The owner also reported successful use of several arbitrary HEX colors. Those observations were not independently verified. The later visible green light establishes no internal position, stored value or current device state.

### Original 15A development record

2026-12-24 · Private UI only, based on checkpoint-14f14d. Offline emulator with a synthetic wired Air75 V1 and Mac-switch attestation. Firmware unknown. No device access or physical approval. Public remains read-only.

Apply color now initiates the existing separate read after explicit setup attestation. The UI never adopts a receipt, preview or earlier read as its baseline. Each replacement requires a newly verified original palette. Browser saving requires explicit consent within the open RGB dialog or a deliberate one-time save. The manual file path still compares all 1,032 bytes. Cancelling can leave a verified backup. It cannot authorize a send.

The single trusted confirmation covers the visible steady-color and unchanged setup statement, the fixed Static sequence and its risks. It replaces the separate approval checkbox plus button. The bridge retains single-use plans, receipt checkpoints and final acknowledgment. Origin reservation, identity, full preflight, 300 ms settling, layout and RGB checks and the six-second protective deadline are unchanged. Interruptions invalidate preparation. Stop on any discrepancy, partial result or uncertainty. Never retry, resume or roll back. History covers the last recorded attempt on this origin and browser profile. Only a new read can observe device bytes again. No optical or durability claim.

## Task 14F14D

**Independent review.** `AUDIT-14F14D.md` recorded **CONDITIONAL PASS**. The Low finding on legacy receipt display remains open.

**Owner acceptance · Stage 2.** The owner accepted the 14F private Static color workflow on the tested Air75 V1. The owner observed the transition from `#FF8000` through temporary red to `#0080FF`. The operation planned, dispatched and verified exactly three settings writes. All four layout comparisons across Windows and Mac matched. The connection closed successfully.

The receipt survived closing the modal, switching tabs, reloading the page and restarting the browser completely. The owner recovered it without reconnecting the keyboard. Both JSON exports were identical. A saved receipt describes a past operation and cannot establish current device state.

This evidence covers only the owner's keyboard and tested environment. Programmatic brightness control and other lighting effects remain outside the accepted scope. The public preview remains read-only. The entries below record earlier builds and the restrictions in effect at each review.

## Task 14F14C

2026-12-23. Independent review rejected 14F14B. A slow synchronous receipt checkpoint could outlast the six-second deadline before dispatch, and storage errors allowed sends without a durable record. For 14F14C each private settings operation requires a verified initial record and checkpoint readbacks. The final guard runs after the intent checkpoint and checks elapsed time again after device validation. Only actual dispatch attempts count. A stored armed step without a later checkpoint leaves that send unknown. A failed checkpoint stops the sequence. Keep the available JSON and original backup. No retry or continuation.

Synthetic tests only. Stage 1 stays accepted. Do not repeat it. Stage 2 requires independent re-audit and explicit approval of the new build before any physical trial. The earlier history below documents previous builds.

## Task 14F14B

2026-12-23. After the 14F14A review, the owner reported successful Stage 1 on the Air75 V1 with two sequential writes, a full app receipt and visible confirmation. Stage 2 produced a reported visible color change. The receipt was lost, so exact changes, verification, closure and layout equality for Stage 2 remain unknown. Exact versions and cause of loss are unknown. Earlier testing limits below describe the situation at the time of each review.

14F14B uses synthetic tests only. The private receipt records dispatch attempts, fully verified changes and final outcome independently of the dialog. An incomplete checkpoint never proves completion. A stored result cannot establish the present state, optical output or persistence on hardware. Only the owner may consider the proposed Stage 2 check after independent approval.

## Task 14F14A

2026-12-23. The owner reported that 14F14 changed the visible light on the Air75 V1 from orange to original red. No separate post-operation log established the palette, map equality, closure or persistence. Exact firmware, OS and browser versions for this observation are unknown. The earlier test instructions below are historical.

14F14A is synthetic only. The private UI stops on unsupported positions, stale preparation, failed verification or interruption. Keep the backup and message. No more reads or writes, Fn cycling, reconnection, retry or restore. The independent red action ignores draft HEX. New browser copies include SHA-256 over the full original palette. Export verifies that digest. Older copies without a digest stay listed with export blocked. This detects corruption but cannot authenticate storage controlled by the same origin.

No combined sequence is physically verified. Only the owner may consider the staged scenario in OWNER-RU.md after independent approval. The first proposal is a two-write change from steady red, contingent on a fresh position 1 and saved #FF8000. A three-write trial requires a separate decision. All prior admission and readback limits apply.

## Task 14F14

**Evidence recorded 2026-12-23 for 14F13.** On the same wired Air75 V1, Mac switch, macOS and Yandex WebHID, the owner confirmed selection of saved #0080FF from steady red. The screenshot showed position 2, only profile[54] 00 → 01, unchanged palette, matching keymaps and clean closure. The owner later described orange/yellow light after the separate #FF8000 save and select procedure. This appearance remained after closing the app and disconnecting and reconnecting USB. This was a visual USB reconnect observation. There is no second raw capture, calibrated measurement, evidence of complete power loss or fresh HEX readback after reconnect. Firmware and exact software versions are unknown.

**14F14 scope.** Private, local and synthetic testing only. The 14F13 admission, profile signature and original red triplet remain required. Zero-based offsets include the report ID. From position 1 (red), Apply selects preset 2 via profile[54] 00 → 01, first replacing palette[200–202] only if needed. From position 2 a new draft requires 01 → 00, replacement, then 00 → 01. Matching drafts at position 2 and other positions allow no Apply writes. Selecting original red separately sends only 01 → 00. At that review, reverse selection and multi-write sequences had no physical test. Reaction remains preview-only. Public builds remain read-only.

The owner explicitly reads and separately confirms one fixed sequence. Review and backup run while closed. Before any sequence with a palette change, compare all 1,032 bytes against the downloaded and reselected file or a new opt-in browser copy read back from storage. A new key preserves earlier copies. Only palette images are retained with a timestamp and random copy key, without device IDs, profiles, keymaps or consent. Site data is accessible to same-origin code and may be cleared or lost. Keep exported files private. No replay or RGB recovery. The origin lock covers preflight and all steps. Compare complete maps and RGB records before sending, then after each full live-body write with 300 ms settling. A partial sequence can leave red selected or replace a preset permanently. A possible RGB transfer without complete verification stops mutations for this page. Preserve the evidence. No retry, continuation, rollback or automatic sends. The observation and concurrency limits of 14F13 remain.

**Historical 14F14 check.** The proposal was one owner-only reverse selection from steady orange at position 2 after a live #FF8000 read. If anything differs, report it and stop without changing it. Require steady red, only profile[54] 01 → 00, unchanged palette and both maps, and clean closure. No other trial in that check.

## Task 14F13

Owner evidence on one original wired Air75 V1 with the Mac switch, macOS and Yandex WebHID. Prior USB evidence indicated 0x0124. Browser release metadata was unavailable. In 14F10 red to yellow coincided with profile[54] changing 0 to 1. In 14F11 a profile-only send reproduced that visible transition and readback with the palette unchanged. In 14F12 palette[200–202] alone changed from FFFF00 to 0080FF. There was a flash and the light stayed yellow. The owner subsequently observed the repeating sequence red → sky blue → green → turquoise → blue → pink → white → multicolor → red via Fn + Right. Yellow disappeared. Color names are approximate. This supports row 197, slot 1 on that setup. The firmware name of effect 9, immediate activation, calibration and persistence remain unknown.

14F13 uses the private browser session, exact read geometry and the observed profile fingerprint. It checks the mode switch and steady state by owner attestation. Only positions 1 and 2 can be edited. Only steady red at position 1 can select position 2. The first read and each confirmed operation have separate reservations. The existing lock covers this origin only. A selector SET can affect state. Matching bytes cannot establish freshness. The owner verifies visible light independently. File verification checks all 1032 bytes including the read header. The file is never sent. Keymap copies cannot restore RGB. Any possible RGB transfer with incomplete verification blocks further mutation in this page. Never retry or resume on uncertainty.

The owner must independently review this build before using it. No hardware testing of the integrated build by agents.

## Task 14F8 · 2026-12-20

The agent’s 14F7B loopback EPERM preceded launcher startup. In separate standard 14F7 use on macOS the embedded browser reported a generic post-selection failure. The owner later opened the editor with the wired Air75 V1 and reported browser-visible payloads of 5 bytes for ID 5 and 1031 bytes for ID 6. Both matched expectations. Acceptance remains unverified. Neither the cause of the earlier failure nor active RGB state is known. [Provenance](reports/task-14f8.md) · [Recovery limits](reports/task-14f8-decision.md). All 14F8 testing used isolated software only.

## Task 14F7 · 2026-12-20

The owner marked all 13 steps of the 14F3 Mac checklist OK for a wired Air75 V1. The guide had inconsistent intermediate search results. The panels opened and closed and edits cleared. The owner did not verify numerical metadata, Apply, Restore, physical lighting or persistence. Browser version, OS version and firmware are unknown. See the [qualified record](reports/task-14f7.md).

The one-session 14F7 check of the original read-only package stopped at launcher startup. Its loopback port was busy or unavailable. No chooser, connection, device operations or new hardware observations. Both lengths remain unconfirmed. Only simulations exercised the new build. The existing hardware policy remains in effect.

## Task 14F5 · 2026-12-20

The [offline reader](reports/task-14f5.md) accepts simulated observations and local files only. The [safety assessment](reports/task-14f5-safety.md) does not clear either selector or an owner-only trial. No physical evidence was collected. USB release 0x0124 remains a prior observation, with firmware unknown. The last owner-tested RGB build was 14F. The owner did not test 14F2. Neither 14F3 nor this diagnostic established a working programmatic color choice on this unit.

## Task 14F · 2026-12-20

The owner reported a first-attempt failure in private version 14 on their Air75 V1, Static #FF5140, stage 4/4, HID 6, NotAllowedError. No visible color change. macOS, Yandex Browser and wired USB are the established setup. Exact versions, firmware and actual device state are unknown. The owner tested [14F](reports/task-14f.md). They reported a 302 ms interval and two matching keymaps. Different choices flashed and returned to a similar purple (estimated #AC71FF). This does not verify lighting state. Reaction was not separately established. The owner did not test diagnostic-only 14F2.

## Task 14F3 · 2026-12-20

No physical tests by agents. [Investigation](reports/task-14f3.md) and browser checks with native WebHID disabled. The private sender retains 14F timing, templates, explicit consent, session checks and stop rules. An uncertain lighting result now also updates the visible editor warning and disables stale review controls. The public path stays read-only.

## Task 14 private RGB · 2026-12-20

The owner authorized private Static and Reaction lighting with separate confirmation. Synthetic tests cover the existing four-report protocol, selection, cancellation, stale state, transfer failures, session stop and layout comparison. No agent access to physical hardware. The observed 13F2 keymap test does not validate lighting. No firmware, generic sender, retry, rollback or RGB readback. No claim that the previous Nupsi failure has been fixed. See [Task 14](reports/task-14.md). Older evidence and restrictions below describe previous versions.

## 13F2 descriptor check · 2026-12-20

The owner saw H02 in 13F with Air75 V1 on macOS in Yandex Browser after choosing the device. Exact OS, browser version and firmware are unrecorded in this report. The precise descriptor is unknown. Synthetic tests reproduce this with multiple matching collections. 13F2 accepts unique reports 5 and 6 across matching top-level collections on a single handle. A second device candidate, repeated ID, wrong size, missing or foreign-only report blocks admission. The owner subsequently reported successful connection, remapping End to S and returning End on one physical wired Air75 V1 using 13F2. This observation does not establish which return path was used, persistence across power cycles or recovery after an interrupted write. No hardware access by agents. 13F3 updates the visual presentation of instructions only and was tested on synthetic data.

## Task 13 private local build

The owner's 2026-12-19 decision allows development of one separate loopback-only Air75 V1 keymap beta, not agent access to a physical device, publication, a standard-build unlock, or a claim of hardware safety. The default UI, bridge and adapter remain read-only. Historical physical-admission decisions below still describe the earlier packages. Historical observations are not Task 13 device tests.

- Only a deliberate choice through the browser’s standard WebHID chooser can select a matching Air75 vendor collection. Keep the board in wired mode; WebHID cannot attest the physical switch, firmware or revision. Missing/restricted interface means stop; never change browser or OS security settings.
- The original two-map snapshot must be downloaded and selected again. The beta checks the size, canonical format, SHA-256 and every word against that session's original data. Two opposite Alt/Meta markers per mode are conservative exclusion checks, not independent identities. Results with ambiguous or altered markers are refused. Unknown data outside edited slots is retained.
- One chosen map is sent in full under a single local transaction guard. Both complete maps and the built-in prime read are checked before the only send attempt. A later read of the selected map and fresh requests for both maps compare against the reviewed plan. The private adapter coordinates same-origin tabs within one browser profile using nonqueued Web Locks. It cannot lock a different origin or browser profile, another native application, or another physical client, nor make sequential samples atomic. A matching returned payload is evidence only of the bytes observed, not proof of actual memory, durability or physical mapping.
- Only normal return after matching reads, with the actual original backup, the same session and separate confirmation. Unknown outcome after a possible send permanently stops further mutation for the workflow. Do not retry, reconnect to resume, reset or flash. The backup does not cover RGB/firmware. A lost device or disabled input may not be recoverable by this app.
- No Task 13 hardware, macOS, Yandex Browser or physical restoration test was performed. The software double uses ordinary browser API shapes with independent memory; never infer hardware certification from it. External audit and the owner's separate decision come before any physical trial.

## Evidence register

### Reported before Task 03

The user tested a NuPhy Air75 V1 on macOS in Google Chrome over a direct wired USB connection. Exact firmware and Chrome versions are **unconfirmed**. The macOS build, application revision, failing report and scope of the restart were not recorded.

| Operation | Observation | Limit |
|---|---|---|
| USB detection and connection | Both worked. | One setup. |
| YAML export | A file was saved. | It may be incomplete. Lossless restoration was not demonstrated. |
| Key remapping | A physical key produced the new mapping. | Other keys, modes and firmware versions remain unverified. |
| Physical Fn lighting controls | Worked. | These operate on the keyboard independently of the host RGB transaction. |
| Host RGB configuration | No programmatic color selection confirmed by the owner. Repeated failures with “Failed to write the feature report.” | Restarting did not resolve the error. The cause remains unknown. |

### Upstream only

[Nupsi’s validation record](https://github.com/apelleti/nupsi/blob/609d7c22ee71985e6f13b5673b7dd8d29a80a314/VALIDATION.md#L54-L78) reports Air75 firmware `0110` on Linux in July 2026. Evidence includes CLI map comparisons, physical remapping, restoration, a Chrome UI run and separate RGB observations for solid colors and Static/Reaction. Firmware commit stalls and silently dropped writes were also observed. Do not assign that firmware to the macOS report.

Air60, Halo75, wireless modes and other device generations are outside the initial target. No Windows, Linux, macOS or desktop release is certified by these records.

## Conditions for enabling writes

[Task 06](reports/task-06.md) exercises a simulated keymap transaction with full per-mode readback and fault injection. The simulator supplies mode and freshness metadata outside the packet; the physical GET protocol is not known to provide that evidence. This is not an adapter, hardware trial or go-ahead to enable writes.

[Task 05](reports/task-05.md) added own-property checks for physical keys, output codes and modifiers. Retain those regressions and the explicit bracket migration check. Configuration writes remain disabled pending all of the following conditions.

1. Prove offline that a full snapshot preserves both modes, including unknown words. Check model, size and format. Never use remap YAML as a recovery image.
2. Test malformed reads, multiple matches, stale sessions, disconnects, serialization, partial completion and silent drops with fakes. Keep writes disabled when identity or baseline is uncertain.
3. Review an exact per-mode diff and recovery plan. Require explicit permission for a limited hardware trial and separate review before changing the default gate.
4. Validate readback against the intended full data after each mode. Stop on a mismatch, failed operation or disconnect. Record uncertainty and preserve the original snapshot. Never retry an uncertain write automatically.
5. Require independent RGB evidence and recovery. A keymap snapshot cannot restore RGB settings. No speculative commands, firmware flashes or factory resets.

## Optional GET read diagnostics

The [Task 06 instructions](reports/task-06.md#optional-read-diagnostics) describe the explicitly started, read-only diagnostic and the shareable local report. On December 17, 2026 (UTC+7) the owner reported separate Windows-first and Mac-first runs: both had four valid responses, with payload and header equality pattern `ABBA` and only header offset 2 varying. Groups are local to each report. The owner’s combined eight-read run in one diagnostic session then returned 8/8 valid responses, with payload and header patterns both `ABBABAAB` and only offset 2 varying. The groups associated with the request labels across both orders in that run. The response modes and the meaning of offset 2 are not independently verified. No post-write freshness was measured, and writes remain disabled.

## Optional RGB metadata check

The owner reported a passive size check on the wired Air75 V1 on December 17, 2026 (UTC+7) with Yandex Browser on macOS: browser-visible feature payload lengths matched the legacy RGB code for both IDs. No RGB reports were exchanged. See [limits, setup and recovery evidence](reports/task-07.md#passive-webhid-report-size-check).

## Future RGB investigation

Start with existing logs. Record the exact app revision, OS, browser, model, firmware if independently confirmed, USB connection, mode, effect, color, timing and client count. Do not collect typed input, device serials or private profiles.

First reproduce the operation sequence with a fake transport and log each stage, elapsed time, report ID and length, exception and close outcome. For any later authorized physical comparison, use a single client and a stable direct connection. Confirm reads and backup integrity before considering one approved lighting action. Stop at the first failure. Compare the trace against a successful one before proposing a change. See [known issues](KNOWN_ISSUES.md#historical-rgb-failure).

Add future records with date, operator, build, environment, scope of authorization, expected result, observed result, readback evidence and remaining unknowns.
