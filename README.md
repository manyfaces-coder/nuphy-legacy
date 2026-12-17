# NuPhy Legacy

English · [Русский](README.ru.md)

An unofficial, open-source configurator for legacy NuPhy keyboards. **NuPhy Legacy** is a working name. This independent project is unaffiliated with NuPhy Studio.

> **Read-only preview for the wired Air75 V1.** Keyboard and RGB writes are disabled. You can edit a local profile. YAML exports can omit device settings and cannot restore lighting. Keep your original files.

## What works today

| Status | Scope |
|---|---|
| Implemented | WebHID connection and reading both keymaps, local remapping with modifiers and presets, per-key override removal and undo, YAML import and export, raw keymap snapshots and offline verification. The main editor and guide can switch between English and Russian without reloading. |
| Observed on hardware | Before this fork, an Air75 V1 on macOS and Chrome connected, exported YAML and applied a physical remap. Onboard Fn lighting worked. On revision `e2a8abc`, the owner reported a wired Air75 V1 connection, JSON snapshot export, and a successful offline file check. Device writes and restore on that revision were not tested. |
| Offline development only | Keymap write/readback [simulation](docs/reports/task-06.md). It is not connected to WebHID and does not enable writing to the keyboard. |
| Experimental, disabled | Host RGB worked once and then failed repeatedly. Protocol encoders remain available for offline tests. |
| Planned | Verified hardware restore and writes, original accessible UI, complete localization, indexable guide pages and offline desktop apps for macOS, Windows and Linux. |

Air60 and Halo75 data are inherited references. The application accepts only the Air75 identity. Browser and USB identifiers alone cannot establish a hardware revision or firmware version. No wireless or newer-model support is claimed.

## Working with profiles

The web editor requires a connected target keyboard and WebHID in a secure context such as HTTPS or localhost. Reads start only after **Connect keyboard**. Each read sends a short feature request. For hardware-free development, run the tests or use an environment without WebHID.

- Choose **English** or **Русский** in the header to switch the main editor labels in place, or switch inside the guide while it is open. The default follows the browser. The selection does not reload the page, change drafts or touch the keyboard. YAML and snapshot feedback, bracket choices and preset descriptions follow the selected language. Technical identifiers, effect names and some legacy diagnostic or editor labels remain in English.
- **Air75 V1 Guide** is available before connecting a keyboard and in the connected editor. Search for a connection option or a built-in shortcut. The guide is bundled; only opening the [original NuPhy quick guide (PDF)](https://cdn.shopify.com/s/files/1/0268/7297/1373/files/NuPhy_Air75_Quick_Guide.pdf?v=1701332157) requires internet access. Its language follows the app selection.
- In the connected editor, press **Tab** to reach the editable keycaps. The **arrow keys** move focus (Home/End jump to the ends of the row); **Enter** or **Space** selects a key, and **Tab** continues to the editor controls. Protected Fn and blank slots are skipped. This only edits a local profile.
- On a normal or alternate assignment button, **Enter** opens the keycode picker and focuses the search. Type to filter, then **↓** to enter the results and **↑/↓** to move. **Enter** or **Space** on a result selects it; **Esc** cancels without changes. Focus returns to the same assignment row. An empty result list cannot change the draft.
- **Export snapshot** reads both modes again and checks the data in memory before requesting a download of `air75-v1.keymap.json`. It preserves all 256 words per mode, including unnamed slots. It excludes local edits, RGB and firmware.
- **Check snapshot** checks the saved JSON, SHA-256 digest and reconstruction of both payloads locally without connecting or applying anything. A correctly framed stale or wrong-mode response can pass. The file cannot prove the keyboard’s state. Use HTTPS or localhost for Web Crypto. Keep the file unchanged. See the [format and evidence limits](docs/reports/task-04.md).
- **Preview changes** compares a saved JSON snapshot and a YAML profile locally. Save the draft to YAML first. Nothing is applied, downloaded or sent to the keyboard.
  - **Merge** (default) shows only assignments listed in the profile, in both modes. Omitted positions keep their snapshot values. Both Merge and Replace reject an assignment that would change the protected Fn word; a matching raw Fn value is accepted without a change.
  - **Replace** targets Windows, Mac or both. In the selected modes, omitted configurable keys return to the Air75 defaults and appear as **(default)** if changed. For example, omitting a remapped Caps Lock restores Caps Lock. The other mode, unnamed slots and Fn stay as in the snapshot.
  - Each selected mode needs an explicit YAML map (`keys` for Windows, `mackeys` for Mac). An empty map such as `keys: {}` previews resetting all configurable keys in that mode. Missing or null sections cannot trigger replacement. Choosing a new file returns to Merge.
- **Read diagnostics** → **Run four reads** is an optional read-only comparison on the connected Air75 V1. It never runs automatically. **Copy report** copies only an anonymized order-and-equality summary, not the snapshot or raw reports. Select **Start with Mac** to reverse the four requests, or **Compare both orders in one run (8 reads)** for a shared comparison. Group labels are local to each report and do not prove the response mode or freshness. See [instructions](docs/reports/task-06.md#optional-read-diagnostics).
- **Open** loads a sparse or intentionally empty YAML profile into the editor. Legacy profiles may include `model` and `version`. The editor rejects embedded snapshots before changing the draft. File errors show a short hint without quoting file contents or paths. **Save** starts a download of the local draft as `nuphy-legacy.yml`. It keeps an explicitly imported empty section but omits missing or null sections (unless you add an assignment). Removing the last assignment does not create an empty reset section. A draft with neither an assignment nor an explicitly empty section saves as `{}`.
- In the editor, select a mode and key, then use **Remove remap** on the row you want to clear. If the key has two rows, its other layer is untouched. This removes the selected override from the local profile; it does not set a factory value. **Undo removal** on that same row restores it until the next draft edit, import, revert or disconnect. **Save** a fresh YAML file and compare it with a snapshot using **Merge**: the removed assignment disappears from that mode’s comparison and the slot keeps its snapshot value.
- **Export remaps** rereads the keyboard and exports named deviations from defaults in both modes. It retains the two-section export format, but it is a partial profile, not a restore file. **Revert** reloads the initial local device draft and discards imported empty-section choices.
- **Write** and lighting **Apply** are disabled. The physical side switch selects the active keymap independently of the editor.

The app uses bundled assets and has no telemetry, accounts or mandatory online service.

### Opening older Air75 profiles

Mac arrows now have separate entries in `mackeys`. The scissors default is Print Screen (`sysrq`) on Windows and ⌘⇧4 on Mac. An explicit Win+Shift+S remap stays intact. Older exports may have omitted Mac arrows. Missing values cannot be recovered from YAML.

If **Open** finds an unmarked physical `lbracket` or `rbracket` in either mode, it leaves the draft unchanged until you choose how to read the file.

- **Old Nupsi** preserves the physical positions used by the original Air75 exporter. For example, `keys: {rbracket: esc}` puts Escape on `[`.
- **Literal IDs** uses `lbracket` for `[` and `rbracket` for `]`. The same example puts Escape on `]`.
- **Cancel** if unsure or if the file mixes conventions. Review each section separately in a copy. The choice covers both modes. Output codes such as `capslock: rbracket` never change.

Keep the original and **Save** a separate copy after reviewing both modes. New exports with bracket inputs include `air75BracketIds: literal`. Older readers may ignore that field and reverse the keys again. [Task 05](docs/reports/task-05.md) includes offline migration instructions and validation limits.

## Development

Tested with Node.js **22.14.0** and pnpm **12.29.0**. Use the versions pinned in [`.nvmrc`](.nvmrc) and [`package.json`](package.json). From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm lint
pnpm build
```

`pnpm lint` includes `pnpm typecheck`, which compiles the core and checks web TypeScript. The inherited JavaScript UI is outside the TypeScript check. The production site is in `packages/web/dist/`. After building, run `pnpm --filter @nuphy-legacy/web dev` for local development. No hosting provider is required.

## Project references

[Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) · [Hardware evidence and policy](docs/HARDWARE_VALIDATION.md) · [Known issues](docs/KNOWN_ISSUES.md) · [Upstream audit](docs/reports/task-02.md) · [Contributor instructions](AGENTS.md)

## Credits and license

Derived from [Nupsi](https://github.com/apelleti/nupsi) by Antoine Pelletier and contributors, based on [Nudelta](https://github.com/donn/nudelta) by Mohamed Gaber and contributors. The inherited sources retain their original copyright notices. NuPhy® is a trademark of NuPhy Studio.

Modified for NuPhy Legacy on 2026-12-16. Changes include project identity, documentation, removal of analytics, read-only application safeguards, offline snapshot verification, Air75 layout corrections and profile migration. Distributed under [GPL-3.0-or-later](LICENSE), without warranty.
