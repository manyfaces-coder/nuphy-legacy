# Roadmap

Order is based on the [Task 02 audit](reports/task-02.md). Each stage has an independent acceptance check. A completed software test does not establish physical compatibility.

| Stage | Status | Acceptance check |
|---|---|---|
| 03 · Foundation | Implemented | Attribution and Git history preserved, analytics removed, device configuration blocked, existing tests and safety tests pass, web build succeeds. |
| 04 · Complete Air75 keymap snapshots | [Targeted fixes implemented and tested offline](reports/task-04f2.md); included in the accepted 09D baseline | Both 256-word maps round trip including unnamed slots. Reject bad framing, session changes and invalid files. Keep YAML separate and writes locked. Independent GET mode identification remains unverified. |
| 05 · Air75 V1 layout and profiles | [Implemented and fixture-tested](reports/task-05.md); included in the accepted 09D baseline | Verify both layouts and presets against captures, require own dictionary entries, resolve bracket inputs explicitly and retain byte-exact snapshots. |
| Local edit review | Offline merge and explicit replacement previews, individual draft reset and single undo implemented | Merge keeps omissions. Replacement restores omitted configurable slots only in selected, explicitly supplied modes and preserves unnamed slots. Either preview rejects a changed protected Fn. Saving a draft preserves explicitly imported empty maps without turning missing or null maps into reset intent. Per-key reset removes only the chosen draft override; undo stops at the next draft change. Keep writes disabled. |
| 08–09D · Bilingual interface | Guide, landing screen, local editor, and additional windows implemented in the accepted 09D software baseline | Interactive guide covers nine sections and both indicators. Isolated Chromium regressions check keyboard focus, locale/theme changes, draft continuity and approved frames. This is not a screen-reader or physical compatibility certification. |
| 10 · Linkable guide | Two locale-specific static HTML pages produced by the local build from the same guide cards | Check all 24 cards per locale without JavaScript, deep links, file access, print, keyboard focus and local asset requests. Public hosting and search inclusion are not part of this stage. |
| 06 · Verified configuration | [Mock-only transaction and readback implemented](reports/task-06.md); physical use gated | Complete [the remaining safety checks](HARDWARE_VALIDATION.md#conditions-for-enabling-writes) and obtain separately authorized Air75 evidence before enabling keymap writes or restoration. |
| RGB | [Private Static · 15A](HARDWARE_VALIDATION.md#task-15a) | 15A simplifies preparation and confirmation offline. For 14F14D the owner accepted the three-write transition and offline receipt recovery on the tested Air75 V1. Independent verdict remains CONDITIONAL PASS. Brightness control and other effects are outside scope. |
| Desktop and additional models | Planned | Validate offline operation and permissions independently on macOS, Windows and Linux. Extend supported models only after their own fixtures and hardware validation. |

Task 13 adds a separate **private local** one-mode editor Apply/Restore workflow with complete backups and readback checks. This is a software implementation, not hardware certification, public release or change to the default read-only gate. The later private RGB authorization is separate.

Before public distribution, review the working name and third-party notices, provide corresponding source for each release, and publish a compatibility matrix scoped to actual tested builds.
