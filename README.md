# NuPhy Legacy

English · [Русский](README.ru.md)

An unofficial, open-source configurator for legacy NuPhy keyboards. **NuPhy Legacy** is a working name. This independent project is unaffiliated with NuPhy Studio.

> **Read-only preview for the wired Air75 V1.** Keyboard and RGB writes are disabled. You can edit a local profile. YAML exports can omit device settings and cannot restore lighting. Keep your original files.

## What works today

| Status | Scope |
|---|---|
| Implemented | WebHID connection and reading both keymaps, local remapping with modifiers and presets, YAML import and export. The inherited interface is in English. |
| Observed on hardware | Before this fork, an Air75 V1 on macOS and Chrome connected, exported YAML and applied a physical remap. Onboard Fn lighting worked. No hardware validation of this build has taken place. |
| Experimental, disabled | Host RGB worked once and then failed repeatedly. Protocol encoders remain available for offline tests. |
| Planned | Lossless backup, verified restore and writes, individual key reset, original accessible UI, instant English/Russian switching, searchable offline guide without a keyboard, indexable guide pages and offline desktop apps for macOS, Windows and Linux. |

Air60 and Halo75 data are inherited references. The application accepts only the Air75 identity. Browser and USB identifiers alone cannot establish a hardware revision or firmware version. No wireless or newer-model support is claimed.

## Working with profiles

The web editor requires a connected target keyboard and WebHID in a secure context such as HTTPS or localhost. A prior browser grant can trigger automatic reads on startup and device changes. Each read sends a short feature request. For hardware-free development, run the tests or use an environment without WebHID.

- **Open** loads a YAML profile into the editor. **Save** downloads the local draft.
- **Export remaps** rereads the keyboard and exports named deviations from defaults in both modes. It is a partial profile. **Revert** discards local edits.
- **Write** and lighting **Apply** are disabled. The physical side switch selects the active keymap independently of the editor.

The app uses bundled assets and has no telemetry, accounts or mandatory online service.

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

Modified for NuPhy Legacy on 2026-12-16. Changes include project identity, documentation, removal of analytics and read-only application safeguards. Distributed under [GPL-3.0-or-later](LICENSE), without warranty.
