# NuPhy Legacy

[English](README.md) · [Русский](README.ru.md) · [![CI](https://github.com/manyfaces-coder/nuphy-legacy/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/manyfaces-coder/nuphy-legacy/actions/workflows/ci.yml)

An unofficial, local-first keyboard editor and shortcut guide for the **original NuPhy Air75 V1**. It keeps older boards useful by making both layouts easy to inspect, back up and edit offline. The **public web edition is read-only on the keyboard**. Only the experimental private build can apply settings.

Use a desktop browser with WebHID for wired USB. Owner observations cover Chrome and Yandex Browser on macOS. Linux Chromium checks used an emulator. Physical Windows and Linux support remains unverified.

[Download beta](https://github.com/manyfaces-coder/nuphy-legacy/releases/tag/v0.10.0-beta.1)

[**Open web app**](https://manyfaces-coder.github.io/nuphy-legacy/) · [Guide EN](https://manyfaces-coder.github.io/nuphy-legacy/en/air75-v1/) · [Guide RU](https://manyfaces-coder.github.io/nuphy-legacy/ru/air75-v1/)

![Air75 V1 with the Mac layout and USB connection controls](docs/screenshots/en-home.png)

*Public start screen with an emulated Air75 V1. [See the editor, guide and private RGB preview](docs/SCREENSHOTS.md).*

## What you can do

| Public edition | Private local edition only |
|---|---|
| Search 24 guide entries in English or Russian without USB. | Apply one reviewed layout with a verified backup and readback. |
| Read Windows and Mac maps, compare files, edit remaps and modifier chords, save a YAML draft. | Return to original assignments after a verified change in the same session. |
| Export both raw maps as JSON, check a snapshot offline and inspect connection diagnostics. | Set a Static RGB color after preparation and confirmation. Export the latest receipt and reopen it offline. |

## Quick start

With Node.js **22.14.0**, pnpm **12.29.0** and Python 3 installed, run these commands from the repository root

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

## Roadmap

**RGB Studio** is our main goal for lighting design. We want to preview effects in the browser and share lighting profiles. Per-key colors and custom animations on the Air75 V1 remain unverified. [Explore the roadmap](ROADMAP.md).

## Origins and contributions

The editor is based on [Nupsi](https://github.com/apelleti/nupsi) by Antoine Pelletier and contributors. [Nudelta](https://github.com/donn/nudelta) by Mohamed Gaber and contributors provided protocol and native implementation references. NuPhy Legacy adds Air75 layout corrections, the bilingual offline guide, backup checks and separate public and experimental private builds. [Project contributions](docs/README.md#project-contributions).

AI agents assisted with implementation. Two independent AI reviewers assessed the Task 16 changes. The owner set requirements, made acceptance decisions and performed the documented physical checks. [Independent review](docs/reports/AUDIT-17.md) · [Owner validation](docs/HARDWARE_VALIDATION.md#task-15a).

Unofficial and unaffiliated with NuPhy Studio. NuPhy® is its trademark. Modified for NuPhy Legacy, December 2026. [GPL-3.0-or-later](LICENSE), without warranty. [Third-party notices](packages/web/public/preview-notices.html).
