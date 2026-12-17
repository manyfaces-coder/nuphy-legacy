# Roadmap

Order is based on the [Task 02 audit](reports/task-02.md). Each stage has an independent acceptance check. A completed software test does not establish physical compatibility.

| Stage | Status | Acceptance check |
|---|---|---|
| 03 · Foundation | Implemented | Attribution and Git history preserved, analytics removed, device configuration blocked, existing tests and safety tests pass, web build succeeds. |
| 04 · Complete Air75 keymap snapshots | [Targeted fixes pending independent review](reports/task-04f2.md) | Both 256-word maps round trip including unnamed slots. Reject bad framing, session changes and invalid files. Keep YAML separate and writes locked. Independent GET mode identification remains unverified. |
| 05 · Air75 V1 layout and profiles | [Implemented offline, pending review](reports/task-05.md) | Verify both layouts and presets against captures, require own dictionary entries, resolve bracket inputs explicitly and retain byte-exact snapshots. |
| Local edit review | Offline merge and explicit replacement previews, individual draft reset and single undo implemented | Merge keeps omissions. Replacement restores omitted configurable slots only in selected, explicitly supplied modes and preserves unnamed slots. Either preview rejects a changed protected Fn. Saving a draft preserves explicitly imported empty maps without turning missing or null maps into reset intent. Per-key reset removes only the chosen draft override; undo stops at the next draft change. Keep writes disabled. |
| Bilingual editor and guide | Searchable offline Air75 V1 guide and in-place language switching for the main editor and open guide | Verify both locales without HID and preserve drafts, focus, mode and session across language switches. Editable keycaps and the assignment picker support keyboard navigation and focus restoration. File and snapshot feedback and preset copy are bilingual; machine-readable fields and diagnostic codes are unchanged. Finish inherited effect and editor localization, accessibility in other panels and indexable guide pages separately. |
| 06 · Verified configuration | [Mock-only transaction and readback implemented](reports/task-06.md); physical use gated | Complete [the remaining safety checks](HARDWARE_VALIDATION.md#conditions-for-enabling-writes) and obtain separately authorized Air75 evidence before enabling keymap writes or restoration. |
| RGB | Experimental, blocked | Identify the failed report and characterize repeated operation with matched traces. Require model-specific evidence, recovery and independent verification before enabling any effect. |
| Desktop and additional models | Planned | Validate offline operation and permissions independently on macOS, Windows and Linux. Extend supported models only after their own fixtures and hardware validation. |

Before public distribution, review the working name and third-party notices, provide corresponding source for each release, and publish a compatibility matrix scoped to actual tested builds.
