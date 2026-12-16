# Roadmap

Order is based on the [Task 02 audit](reports/task-02.md). Each stage has an independent acceptance check. A completed software test does not establish physical compatibility.

| Stage | Status | Acceptance check |
|---|---|---|
| 03 · Foundation | Implemented | Attribution and Git history preserved, analytics removed, device configuration blocked, existing tests and safety tests pass, web build succeeds. |
| 04 · Complete Air75 keymap snapshots | [Targeted fixes pending independent review](reports/task-04f2.md) | Both 256-word maps round trip including unnamed slots. Reject bad framing, session changes and invalid files. Keep YAML separate and writes locked. Independent GET mode identification remains unverified. |
| 05 · Layout and editor correctness | Recommended next | Fix [inherited YAML dictionary lookups](KNOWN_ISSUES.md#high-priority) before enabling any configuration writes. Reconcile keycaps, named indices, captured defaults and preset labels. Review [the unmerged branch](KNOWN_ISSUES.md#unmerged-layout-work). Test older bracket profiles, modifiers, individual key reset and unknown values. |
| Bilingual editor and guide | Planned, independent of hardware | Original accessible UI with keyboard navigation, screen reader labels, visible focus and instant English/Russian switching. Search shortcuts by model and mode offline without HID. Publish equivalent crawlable localized pages when approved. |
| Verified configuration | Planned, gated | Complete [the safety checks](HARDWARE_VALIDATION.md#conditions-for-enabling-writes) with mock failure injection and separately authorized Air75 hardware evidence before enabling keymap writes or restoration. |
| RGB | Experimental, blocked | Identify the failed report and characterize repeated operation with matched traces. Require model-specific evidence, recovery and independent verification before enabling any effect. |
| Desktop and additional models | Planned | Validate offline operation and permissions independently on macOS, Windows and Linux. Extend supported models only after their own fixtures and hardware validation. |

Before public distribution, review the working name and third-party notices, provide corresponding source for each release, and publish a compatibility matrix scoped to actual tested builds.
