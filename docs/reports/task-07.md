# Task 07 — Offline RGB stage diagnostics

RGB remains disabled. This increment adds no browser action, new device capability, live transport, or proposed firmware command. No physical keyboard was opened or used.

## Evidence and limits

- The [owner's earlier Air75 V1 observation](../HARDWARE_VALIDATION.md#reported-before-task-03) on macOS/Chrome was one successful host RGB change followed by repeated failures with “Failed to write the feature report”. The failing stage, exact application revision, browser/OS builds and firmware are unknown. The onboard Fn lighting path does not verify host RGB.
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

## Next evidence needed

Do not change framing, timing, reports, firmware or the write gates based on this simulation. A later physical comparison would require separate authorization, a known setup and a credible RGB recovery plan: a keymap snapshot does not restore RGB settings. The real failing stage and the actual lighting effect remain unverified.

## Verification

Node.js 22.14.0 and pnpm 12.29.0. All 9 new mock tests passed; the full working-tree suite (including pending Task 06 changes) passed 254 tests in 15 files. Formatting, type checks and the production build passed. No hardware or real lighting timing was tested.
