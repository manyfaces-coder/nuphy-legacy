# 14F8 · Evidence and interpretation · 20 December 2026

## Three separate observations

1. The local agent’s 14F7B session ended when a loopback preflight returned EPERM. The launcher never started. There was no chooser or keyboard operation. This was a server environment failure. The temporary exception expired.
2. Separately, a verified standard 14F7 server ran on the owner’s Mac. The embedded browser showed a generic keymap read failure after selection. The old message cannot locate the failed step. Browser, USB and client conditions were not isolated. It establishes no incompatibility, competing client, cable fault or OS permission cause.
3. The owner subsequently reached the editor and supplied a matching screenshot and JSON for the passive size check. Original Air75 V1, wired USB, macOS. Exact browser and OS versions for that success are unknown. The previously recorded USB release 0x0124 does not identify the installed firmware build, which remains unknown.

The owner supplied this metadata for that last session. It is a regression fixture in `packages/web/test/rgbReportSizes.test.ts`. Production values come only from current browser metadata and the existing builder.

```json
{"format":"air75-rgb-report-sizes-v1","scope":"browser-visible-feature-metadata","acceptance":"unverified","reports":[{"reportId":5,"appPayloadBytes":[5],"visiblePayloadBytes":5,"comparison":"matches-visible"},{"reportId":6,"appPayloadBytes":[1031],"visiblePayloadBytes":1031,"comparison":"matches-visible"}]}
```

These browser-visible payload lengths exclude report IDs. They establish no wire length, RGB acceptance, freshness, palette identity or displayed color. There was no new agent hardware session.

## Earlier lighting evidence

The owner’s wired 14F Static tests on macOS with Yandex Browser produced a flash and similar perceived purple across different choices. #AC71FF was an estimate. The reported 302 ms interval was measured on the host. Matching keymaps do not measure light. Reliable programmatic color selection has never been established on this unit. The owner did not test diagnostic-only 14F2. See the [14F3 investigation](task-14f3.md).

14F4 identified separable profile and palette paths in one OEM utility. The active path here remains unknown. The [14F5 reader](task-14f5.md) stays offline. 14F6 did not establish what a selector leaves pending if a subsequent GET is interrupted. Per the owner's update, independent 14F8P review supplied no basis to change the sender or enable physical acquisition. No new device behavior follows from any of these records.

## Software changes

A connection attempt carries a local stage and known mode through the existing calls. Failures expose only a bounded category, optional admission code and optional close error. A browser exception category is evidence about the API result only. An empty chooser result and an explicit cancellation are separate reasons. Both end without opening. A replacement session owns its UI. Late settlements cannot repaint it. The existing private deadline still bounds the UI, while the actual operation retains its reservation. A subsequent late cleanup error may remain unobservable.

The guide rejects a partially typed physical token in an intermediate position when the other tokens also look like keys. Deleting the b in Fn+Tab+S formerly matched eight cards through prose fallback. The incomplete final token in Fn+Ta remains valid. No guide action issues a shortcut.

The standalone page models Static only. The build script compares the pure builder's four results for every value of each channel against zero, a two-channel contrast and an identical control. For frame ID 6 the R/G/B positions are 533–535 counting ID at zero, or 532–534 counting the first payload byte at zero. Reports and transport code stay out of the page. The build verifies the projection, not a device. See the [decision memo](task-14f8-decision.md).
