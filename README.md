# NuPhy Legacy

[English](README.md) · [Русский](README.ru.md) · [![CI](https://github.com/manyfaces-coder/nuphy-legacy/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/manyfaces-coder/nuphy-legacy/actions/workflows/ci.yml)

An unofficial, local-first keyboard editor and shortcut guide for the **original NuPhy Air75 V1**. It keeps older boards useful by making both layouts easy to inspect, back up and edit offline. The **public web edition is read-only on the keyboard**. Only the experimental private build can apply settings.

Use a desktop browser with WebHID for wired USB. Owner observations cover Chrome and Yandex Browser on macOS. Linux Chromium checks used an emulator. Physical Windows and Linux support remains unverified.

![Air75 V1 with the Mac layout and USB connection controls](docs/screenshots/en-home.png)

*Public start screen showing an example layout. [See the editor, guide and private RGB preview](docs/SCREENSHOTS.md).*

## What you can do

| Public edition | Private local edition only |
|---|---|
| Search 24 guide entries in English or Russian without USB. | Apply one reviewed layout with a verified backup and readback. |
| Read Windows and Mac maps, compare files, edit remaps and modifier chords, save a YAML draft. | Return to original assignments after a verified change in the same session. |
| Export both raw maps as JSON, check a snapshot offline and inspect connection diagnostics. | Set a Static RGB color after preparation and confirmation. Export the latest receipt and reopen it offline. |

## Quick start

From the repository root with Node.js **22.14.0** and pnpm **12.29.0**, run

```sh
pnpm install --frozen-lockfile
pnpm build
python3 -m http.server 4173 --bind 127.0.0.1 --directory packages/web/dist
```

1. Open [the local app](http://127.0.0.1:4173/). Choose **Air75 V1 Guide** and search for `Fn+2`. The built English and Russian guide pages also open directly from disk.
2. For device reads, use localhost or HTTPS, wired mode and a USB data cable. Close competing keyboard tools. Choose **Connect keyboard** and select one original Air75 V1 in the browser prompt. The editor needs both maps.
3. Choose Windows or Mac, select a key and save the draft with **Download YAML profile**. For a complete keymap copy use **Files → Export snapshot**. Keep personal backups private.

If the chooser or read fails, check the connection details and leave browser security settings intact. Wireless configuration, other models, firmware and physical recovery are unsupported. A YAML file contains named edits. A JSON snapshot preserves both keymaps but cannot restore RGB. A readback or historical receipt cannot prove current light or persistence. Legacy receipt issue **L1** remains open. On an uncertain private operation, stop and retain the backup and receipt. Do not retry or restore.

[Detailed instructions](docs/REFERENCE.md) · [Documentation](docs/README.md) · [Hardware evidence](docs/HARDWARE_VALIDATION.md) · [Known issues](docs/KNOWN_ISSUES.md) · [CI and development](docs/DEVELOPMENT.md)

## Origins and contributions

Derived from [Nupsi](https://github.com/apelleti/nupsi) by Antoine Pelletier and contributors, building on [Nudelta](https://github.com/donn/nudelta) by Mohamed Gaber and contributors. NuPhy Legacy adapted the existing editor and protocol work with Air75 layout corrections, a bilingual offline guide, snapshot validation, draft safeguards, controlled restore and RGB, diagnostics, emulator tests, recoverable receipts and separate build capabilities. [Changes and evidence](docs/README.md#project-contributions).

Unofficial and unaffiliated with NuPhy Studio. NuPhy® is its trademark. Modified for NuPhy Legacy, December 2026. [GPL-3.0-or-later](LICENSE), without warranty. [Third-party notices](packages/web/public/preview-notices.html).
