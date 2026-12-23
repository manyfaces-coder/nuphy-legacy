# Task 14 · Private Air75 V1 RGB · 2026-12-20

The owner authorized only Static and Reaction, confirmed separately. The private launch button and editor lighting menu share a localized modal. The existing Air75 drawing supports a local color preview and a click pulse. These are illustrations. No event stream from physical keys, host animation engine, per-key transfer, firmware change, side-light editing, brightness, speed or Off command was added.

## What reaches the device

The adapter uses one freshly validated device, one handle and the same exclusive lock as keymaps. A pending normal keymap restore prevents RGB transfer. A frozen single-use review is invalidated on session or choice changes. Before and after lighting the adapter reads and compares both complete maps and the expected header pattern with the connected session. These checks cannot prove freshness, LED state or persistence.

The existing [capture notes](../../util/nuphy-console-notes.md) and [codec](../../packages/core/src/lighting.ts) are the source of the four commands. Reports 5 and 5 carry five payload bytes each, reports 6 and 6 carry 1031 each. WebHID receives the ID separately. Only the RGB triplet at full frame offsets 533–535 and the effect at full config offset 144 vary. Delays after each command are 30, 30, 30 and 150 ms as in the existing core. The captured template may overwrite other lighting settings. No speculative reads or retries were added between lighting commands.

Any failure from the first possible lighting send through cleanup stops mutation for this workflow. The diagnostic reports a phase and a limited error code. Raw errors and keymaps are not logged. A normal return from all calls does not prove a visible change. A keymap snapshot cannot recover lighting. The original macOS repeated-send problem has not been reproduced on real hardware in this release.

## Evidence and limits

The release tests exercise the delivered JavaScript in an isolated Node VM with synthetic DOM and HID. The RGB suite compares every byte against the captured template with independent offsets and verifies repeated color selection, language switching, reconfirmation, fault handling, timeout, and a keymap apply/restore cycle. The ordinary build is byte-identical to 13F3. No physical device, native browser, macOS or firmware test. No publication.
