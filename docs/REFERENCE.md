# Detailed reference · Air75 V1

[Quick start](../README.md) · [Русский](REFERENCE.ru.md)

**NuPhy Legacy** is an unofficial web configurator and shortcut guide for the original **NuPhy Air75 V1**. Look up a shortcut without a keyboard, compare local files, or edit a local draft after reading a wired board. This independent project is not affiliated with NuPhy Studio.

## Offline comparison and connection details · 14F8

Open **NuPhy-14F8-Rehearsal.html** directly to compare two Static requests and record simulations or existing observations. No server or keyboard is needed. The page holds 12 pairs until cleared or closed. JSON export is explicit. Both app editions show optional connection details before the editor, including the known layout and cleanup failure when observable. The guide now rejects a partial key in the middle of a chord. [Evidence](reports/task-14f8.md) · [Decision](reports/task-14f8-decision.md)

## Offline RGB diagnostic · 14F5

The [standalone reader](reports/task-14f5.md) simulates profile and palette reads and compares existing local response pairs. With development dependencies installed, run `pnpm build:rgb-reader` followed by `node packages/core/diagnostic/dist/cli.js demo`. Neither app bundle includes this tool. [Physical acquisition remains blocked](reports/task-14f5-safety.md).

## Private local beta · 15B

The ten swatches use the HEX shown in their tooltips. Selecting one only edits the draft. The colors are uncalibrated and LEDs may look different.

**15A acceptance.** The [independent audit](HARDWARE_VALIDATION.md#task-15a) remains **CONDITIONAL PASS** with L1 open. The owner subsequently met the physical conditions for #0080FF → #FF8000 with three verified writes, four matching layout comparisons, clean closure, normal input and identical JSON receipts after a full restart. Additional arbitrary HEX observations were outside the audit. Visible green does not establish internal state.

**Offline review only. A physical test requires separate independent approval.** The new Static workflow reuses the [14F14D safeguards](HARDWARE_VALIDATION.md#task-15a). Reaction remains a diagram preview.

In **RGB lighting**, confirm one original wired Air75 V1, the Mac switch, steady single-color light and no competing clients. Selector SETs during reads may affect the keyboard. Automatic browser backups require a separate opt-in each time you open RGB. They are unencrypted, accessible within this site and browser profile, and lost if site data is cleared. Without consent, a replacement requires a one-time verified browser copy or a downloaded and reselected palette file.

1. Choose a swatch, use the picker or enter six-digit HEX with a leading #. The keyboard image previews the draft.
2. **Apply color** reads the device afresh and prepares a plan. When replacing preset 2 it verifies a new backup. A match at position 2 needs no change. Unsupported positions stop the workflow.
3. Review the transition, risks and stated conditions. **Confirm and apply** approves that sequence once. Cancel or edit to discard it. The app rechecks the device and verifies each change. A matching readback cannot establish visible color or persistence.

From position 2 a replacement selects red first. Red may remain after interruption and the old color can be lost permanently. From position 1, replacement is skipped if preset 2 already matches. Even #FF0000 targets preset 2. **Device details and original red** offers separate selection of preset 1 without replacing the palette. **Browser palette backups** allows export with a digest check and deletion. Older copies without a digest cannot be exported. No backup restores RGB.

**Saved RGB receipt · History** shows the last recorded attempt even without connecting. Export before confirming another change. Compare every field with your original export. An older entry or none may remain after storage failure. A receipt cannot establish current state. Some older successes lack the 14F14D acknowledgment and appear uncertain. Under [L1](KNOWN_ISSUES.md), a legacy single-key receipt can still look successful without that acknowledgment. On failure, interruption or uncertainty stop, keep the message, receipt and backup. No retry, Fn, restore or reconnect.

**Owner acceptance · 14F14D.** On the tested Air75 V1, the owner confirmed the change from `#FF8000` through red to `#0080FF` and recovered the same receipt offline after restarting the browser. The independent verdict remains **CONDITIONAL PASS**. A legacy receipt display issue remains open. Programmatic brightness and other effects are outside scope. [Stage 2 evidence and limits](HARDWARE_VALIDATION.md#task-14f14d).

Type `Fn+Tab` as text in the guide to see all three possible completions. The diagram shows one full combination at a time. The orange **Undo all edits** button asks before discarding both local drafts. **Tools → Check RGB report sizes** shows browser and expected payload bytes above the copyable JSON. The check uses existing metadata only. [Targeted retest and evidence](reports/task-14f7.md).

The **standard build stays read-only**. Only the separate `pnpm build:private` output adds explicit keymap Apply and Restore in the editor on loopback. It is not a public release or a recovery utility. No URL, preference or console switch enables writes in the standard bundle. In the Mac ZIP start with **START-HERE.md**. No development install is required to use the prebuilt files. Physical compatibility, response freshness and recovery are not certified.

For one chosen mode, review the exact changed positions, download and reselect the original full snapshot, then explicitly confirm. A second-mode draft is not written. A normal return after matching reads requires the original file and a separate review and confirmation in the same session; it does not mean factory reset. If a send might have happened and the reads are uncertain, **stop and retain the original backup. Do not retry, reconnect to resume or force a restore.** Firmware writes remain disabled. Everything below describes the standard build unless explicitly marked otherwise. [Private beta policy](HARDWARE_VALIDATION.md#task-13-private-local-build).

## Try it without a keyboard

In the unpacked site, open `en/air75-v1/index.html` or `ru/air75-v1/index.html`. Choose **Sleep → Turn sleep off**: the card shows **Fn + Tab + S**. Its language link opens the same card in Russian. Each page contains all 24 cards, including the reset warning, in ordinary HTML. Find a word with Ctrl/Cmd+F or print the page. No JavaScript, USB, server or internet is needed to read it. Only the linked manufacturer PDF is external.

To open that card directly on the [local server](#development): [English](http://127.0.0.1:4173/en/air75-v1/index.html#sleep-off) · [Русский](http://127.0.0.1:4173/ru/air75-v1/index.html#sleep-off). These links point to your own computer, not a published site. Open the configurator itself on localhost or HTTPS, not as a file.

## What has been checked?

| Environment | Evidence | What it does not establish |
|---|---|---|
| Linux, isolated Chromium; synthetic Air75 V1 | The 09D audit exercised connection and local edits, both modes, EN/RU, themes, guide and secondary dialogs. The static guides use the same card data. | No physical devices, real writes or recovery. See [local reproduction](LOCAL_PREVIEW.md). |
| Node.js 22.14.0, pnpm 12.29.0; offline fixtures | Keymap decoding, profile migration, snapshot checks and mock-only transaction/readback tests. | A simulated transaction is not available as a device action. |
| One wired Air75 V1, Chrome on macOS (historical owner report, `e2a8abc`) | Connected, exported a JSON snapshot and checked that file offline. Firmware, browser and OS versions were not recorded. | No independent proof of current device state, mode identity or restore capability. [Evidence and prior upstream observations](HARDWARE_VALIDATION.md). |
| Other browsers, OSes, models and wireless configuration | No compatibility claim for this build. The guide covers the original Air75 only. | Native apps are a future possibility, not downloads. |

**In the standard build, writes to the keyboard, RGB control from the app and physical restore are disabled.** The keyboard's own Fn shortcuts are reference material, not buttons that send commands. A YAML profile is a sparse set of named remaps; a JSON snapshot preserves both raw 256-word keymaps. Neither file backs up lighting or firmware. Keep the originals.

Air60 and Halo75 data are inherited references. The application accepts only the Air75 identity. Browser and USB identifiers alone cannot establish a hardware revision or firmware version. No wireless or newer-model support is claimed.

The start screen shows an **example Mac layout**, not a reading from your keyboard. Open the guide or compare/check local files without USB. Use **Connect keyboard** to enter the real editor after a successful read. The theme initially follows the system (dark fallback); only an explicit theme or language choice is stored, when storage is available. The decorative keycaps are not controls.

Search the offline guide for **Fn+2** to highlight just **Fn** and **2** on the shared Air75 diagram. A result with several shortcuts lets you choose one at a time; keycap outlines and a text label identify the positions without sending a key or changing lighting. During connection, the cable follows the **chooser → reading → ready** states, not the physical moment a cable is inserted. The editor opens only after both keymaps have been read. Reduced motion uses static positions.

## Working with profiles

For a plain **End → S**, select End, open **New key**, and choose S. If any modifiers are checked, press **S only**. To make **Command + S** on Mac, then select **⌘ Command**. **Download YAML profile** saves the draft on your computer; it never changes the keyboard.

The web editor requires a connected target keyboard and WebHID in a secure context such as HTTPS or localhost. Reads start only after **Connect keyboard**. Each read sends a short feature request. For hardware-free development, run the tests or use an environment without WebHID.

- Choose **English** or **Русский** in the shared header. Choose the theme there too. All dialogs inherit those preferences. An explicit choice is remembered on this browser when local storage is available; otherwise the initial language follows the browser (English fallback). The selection does not reload the page, change drafts or touch the keyboard. YAML and snapshot feedback, bracket choices and preset descriptions follow the selected language. Close the guide with ×, Escape or a click on the dimmed background. Focus returns to the opener. Lighting effect labels are translated; key legends, codes, filenames and technical report identifiers retain their original values. The inline tester can be closed without changing the draft.
- **Air75 V1 Guide** is available before connecting a keyboard and in the connected editor. Browse all nine sections of the original Air75 V1 sheet and the indicator legend, or search in English or Russian. Factory reset is described with a warning, not an executable action. See the [coverage table and printed battery-chord ambiguity](guide-air75-v1-coverage.md). The guide is bundled; only opening the [original NuPhy quick guide (PDF)](https://cdn.shopify.com/s/files/1/0268/7297/1373/files/NuPhy_Air75_Quick_Guide.pdf?v=1701332157) requires internet access. Its language follows the app selection.
- In the connected editor, press **Tab** to reach the editable keycaps. The **arrow keys** move focus (Home/End jump to the ends of the row); **Enter** or **Space** selects a key, and **Tab** continues to the editor controls. Protected Fn and blank slots are skipped. This only edits a local profile.
- On a normal or alternate assignment button, **Enter** opens the keycode picker and focuses the search. Type to filter, then **↓** to enter the results and **↑/↓** to move. **Enter** or **Space** on a result selects it; **Esc** cancels without changes. Focus returns to the same assignment row. An empty result list cannot change the draft.
- The ⌨ button listens for one key while that assignment is active. **Esc** cancels. Opening another control or moving focus to another field cancels immediately; typing there does not edit the profile.
- **Export snapshot** reads both modes again and checks the data in memory before requesting a download of `air75-v1.keymap.json`. It preserves all 256 words per mode, including unnamed slots. It excludes local edits, RGB and firmware.
- **Check snapshot** checks the saved JSON, SHA-256 digest and reconstruction of both payloads locally without connecting or applying anything. A correctly framed stale or wrong-mode response can pass. The file cannot prove the keyboard’s state. Use HTTPS or localhost for Web Crypto. Keep the file unchanged. See the [format and evidence limits](reports/task-04.md).
- **Preview changes** compares a saved JSON snapshot and a YAML profile locally. Save the draft to YAML first. Nothing is applied, downloaded or sent to the keyboard.
  - **Merge** (default) shows only assignments listed in the profile, in both modes. Omitted positions keep their snapshot values. Both Merge and Replace reject an assignment that would change the protected Fn word; a matching raw Fn value is accepted without a change.
  - **Replace** targets Windows, Mac or both. In the selected modes, omitted configurable keys return to the Air75 defaults and appear as **(default)** if changed. For example, omitting a remapped Caps Lock restores Caps Lock. The other mode, unnamed slots and Fn stay as in the snapshot.
  - Each selected mode needs an explicit YAML map (`keys` for Windows, `mackeys` for Mac). An empty map such as `keys: {}` previews resetting all configurable keys in that mode. Missing or null sections cannot trigger replacement. Choosing a new file returns to Merge.
- **Read diagnostics** → **Run four reads** is an optional read-only comparison on the connected Air75 V1. It never runs automatically. **Copy report** copies only an anonymized order-and-equality summary, not the snapshot or raw reports. Select **Start with Mac** to reverse the four requests, or **Compare both orders in one run (8 reads)** for a shared comparison. Group labels are local to each report and do not prove the response mode or freshness. See [instructions](reports/task-06.md#optional-read-diagnostics).
- **Check RGB report sizes** compares lengths in the old RGB code with metadata that WebHID already exposes for the selected keyboard. This action does not contact the keyboard or verify whether it accepts RGB reports. See [instructions](reports/task-07.md#passive-webhid-report-size-check). This is not an RGB backup. The [offline colour-selection correction](reports/task-07.md#offline-correction-colour-selection-and-the-send-error-are-separate) does not enable RGB writes. The internal RGB planner ignores old picker values for effects without a colour control, including Off. It does not apply effects or support the observed USB release 0x0124.
- **Import YAML** loads a sparse or intentionally empty YAML profile into the editor. Legacy profiles may include `model` and `version`. The editor rejects embedded snapshots before changing the draft. File errors show a short hint without quoting file contents or paths. **Download YAML profile** starts a download of the local draft as `nuphy-legacy.yml`. It keeps an explicitly imported empty section but omits missing or null sections (unless you add an assignment). Removing the last assignment does not create an empty reset section. A draft with neither an assignment nor an explicitly empty section saves as `{}`.
- In the editor, select a mode and key, then use **Remove remap** on the row you want to clear. If the key has two rows, its other layer is untouched. This removes the selected override from the local profile; it does not set a factory value. **Undo removal** on that same row restores it until the next draft edit, import, revert or disconnect. **Download YAML profile** a fresh YAML file and compare it with a snapshot using **Merge**: the removed assignment disappears from that mode’s comparison and the slot keeps its snapshot value.
- **Export remaps** rereads the keyboard and exports named deviations from defaults in both modes. It retains the two-section export format, but it is a partial profile, not a restore file. **Undo all edits** reloads the initial local device draft and discards imported empty-section choices.
- **Write** and lighting **Apply** are disabled. The physical side switch selects the active keymap independently of the editor.

The app uses bundled assets and has no telemetry, accounts or mandatory online service.

### Try the layout editor

Choose **Windows**, select the physical **Caps** key and pick **Esc** in its assignment control (search by name or number, e.g. `0x29000000`). Select another physical key, choose **C**, then toggle **Ctrl**. Physical legends stay in place: **✎** marks a draft edit and **↳** a remap from the initial read. Keys with a second layer show two independent rows. Use **Remove remap** on Caps Lock to remove just that assignment; **Undo removal** brings it back. If it was remapped at the initial read, removing the override returns the *draft* to its base function, not to that read mapping.

**Download YAML profile** saves only the draft. **Files** groups import, reread exports and offline checks. **Tools** holds presets, lighting, read diagnostics and the browser input field. Opening either menu performs no device reads. For a hardware-free walkthrough, use the audit’s isolated 09C test stand, not a regular browser with WebHID access.

### Opening older Air75 profiles

Mac arrows now have separate entries in `mackeys`. The scissors default is Print Screen (`sysrq`) on Windows and ⌘⇧4 on Mac. An explicit Win+Shift+S remap stays intact. Older exports may have omitted Mac arrows. Missing values cannot be recovered from YAML.

If **Import YAML** finds an unmarked physical `lbracket` or `rbracket` in either mode, it leaves the draft unchanged until you choose how to read the file.

- **Old Nupsi** preserves the physical positions used by the original Air75 exporter. For example, `keys: {rbracket: esc}` puts Escape on `[`.
- **Literal IDs** uses `lbracket` for `[` and `rbracket` for `]`. The same example puts Escape on `]`.
- **Cancel** if unsure or if the file mixes conventions. Review each section separately in a copy. The choice covers both modes. Output codes such as `capslock: rbracket` never change.

Keep the original and **Download YAML profile** a separate copy after reviewing both modes. New exports with bracket inputs include `air75BracketIds: literal`. Older readers may ignore that field and reverse the keys again. [Task 05](reports/task-05.md) includes offline migration instructions and validation limits.

## Development

Tested with Node.js **22.14.0** and pnpm **12.29.0**. Use the versions pinned in [`.nvmrc`](../.nvmrc) and [`package.json`](../package.json). From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm lint
pnpm build
python3 -m http.server 4173 --bind 127.0.0.1 --directory packages/web/dist
```

`pnpm lint` includes `pnpm typecheck`, which compiles the core and checks web TypeScript. The inherited JavaScript UI is outside the TypeScript check. The production site is in `packages/web/dist/`. Open [the local configurator](http://127.0.0.1:4173/). For a packaged handoff with matching source and notices, or for an optional public base URL, see [Local preview](LOCAL_PREVIEW.md). No hosting provider is required.

## Project references

[Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP.md) · [Hardware evidence and policy](HARDWARE_VALIDATION.md) · [Known issues](KNOWN_ISSUES.md) · [Upstream audit](reports/task-02.md) · [Contributor instructions](../AGENTS.md)

## Credits and license

Derived from [Nupsi](https://github.com/apelleti/nupsi) by Antoine Pelletier and contributors, based on [Nudelta](https://github.com/donn/nudelta) by Mohamed Gaber and contributors. The inherited sources retain their original copyright notices. NuPhy® is a trademark of NuPhy Studio.

Modified for NuPhy Legacy on 2026-12-16. Changes include project identity, documentation, removal of analytics, read-only application safeguards, offline snapshot verification, Air75 layout corrections and profile migration. Distributed under [GPL-3.0-or-later](../LICENSE), without warranty.

Task 10 adds locally generated reference pages and updates the documentation (2026-12-19). No public deployment is implied.

Task 12B1 (2026-12-19) adds an internal, tested planner for a synthetic Mac End rehearsal. It is not exported or used by the site. The separate local simulator is distributed with its audit; the public configurator remains read-only.

### Private beta 13F2 · December 20, 2026

Air75 V1 feature reports 5 and 6 may occupy separate matching top-level collections of one selected device. The private build checks uniqueness, ownership and size for each report, with a fresh descriptor tree per validation. Rejection shows a local summary of report sizes without key data. Verified on a simulated device only. The standard build remains read-only.

### Private beta 13F3 · December 20, 2026

Backup instructions now use three numbered steps in English and Russian. The owner reported End → S → End on one Air75 V1 with 13F2. The private device code remains unchanged. 13F3 checks used a simulated device.
