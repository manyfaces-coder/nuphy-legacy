# Task 03 — Project foundation

2026-12-16 · NuPhy Legacy · Ready for review, uncommitted

## 1. Implementation summary

Established the independent, unofficial NuPhy Legacy identity in the existing `nuphy-legacy` checkout. Preserved GPL-3.0-or-later, upstream notices, protocol code, model resources and all 54 inherited tests. Removed Vercel Analytics from startup, dependencies and the lockfile. No hosting service is required.

The application now targets the wired Air75 V1 and prevents keymap and RGB writes. Local edits and sparse YAML exports remain available. The English and Russian READMEs, contributor instructions, hardware evidence and development plan distinguish this preview from future functionality. The [accepted audit](task-02.md) is archived unchanged.

**Git verification.** Main remains at Nupsi `609d7c22ee71985e6f13b5673b7dd8d29a80a314` with 36 reachable commits and a non-shallow history. The sole remote is `upstream` pointing to Nupsi. No independent publication remote was configured. The three other Nupsi commits were present but unreachable from named refs. A local archive ref `refs/archive/nupsi/bd15225` now retains their tip `bd152252bb900c1fbb2e78bd9bab4af65d9e1534`. All 39 reachable commit IDs match the local Nupsi repository. No merge or cherry-pick occurred. Nudelta `846874860c14a844e8316ba108511c0a07d985b4` remains a reference only. Both sibling repositories stayed clean.

## 2. Changed and created files

All paths are relative to the NuPhy Legacy repository. Generated dependencies and build output are ignored.

| Change | Paths |
|---|---|
| Created · governance, setup and Russian introduction | `AGENTS.md`, `.nvmrc`, `README.ru.md` |
| Created · engineering documentation | `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/HARDWARE_VALIDATION.md`, `docs/KNOWN_ISSUES.md` |
| Created · reports | `docs/reports/task-02.md`, `docs/reports/task-03.md` |
| Created · regression coverage | `packages/web/test/readOnly.test.ts` |
| Updated · introduction and historical warning | `README.md`, `VALIDATION.md` |
| Updated · metadata and tooling | `.gitignore`, `package.json`, `packages/core/package.json`, `packages/web/package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `vitest.config.ts`, `vercel.json` |
| Updated · web identity, controls and device policy | `packages/web/index.html`, `packages/web/src/app.js`, `packages/web/src/keyboards.js`, `packages/web/src/bridge.ts`, `packages/web/src/webHidTransport.ts` |

## 3. Architecture decisions

- Keep the existing Vite and JavaScript editor, TypeScript core and WebHID bridge. Use private `@nuphy-legacy/core` and `@nuphy-legacy/web` workspace packages. Retain upstream version numbers pending release planning. Keep Vercel’s optional static build settings separate from runtime behavior.
- Remove live handlers from Write and lighting Apply. [Bridge methods](../../packages/web/src/bridge.ts) reject before device open, including direct calls. The [adapter](../../packages/web/src/webHidTransport.ts) blocks every data send and permits only two exact short Air75 read requests. RGB handshakes share their ID, so filtering by ID alone is insufficient. No override is exposed.
- Use the Air75 identity and vendor usage as an application filter. Keep inherited Air60 and Halo75 data for later validation. Display a partial-export warning and distinguish Save from Export remaps. Use the generic web permission message instead of suggesting broad Linux access.
- Pin Node.js and pnpm, restrict dependency build permission to esbuild and resolve the core from source in tests. A default offline install selected an empty parent cache. That temporary cache was moved inside ignored dependencies and the project now uses `node_modules/.store`. Reinstallation succeeded offline.
- Defer redesign, application localization, guide generation, desktop packaging and RGB experimentation. The [architecture](../ARCHITECTURE.md) defines the intended bilingual, offline and public documentation boundaries.

## 4. Test and build results

Tested with **Node.js 22.14.0** and **pnpm 12.29.0**. All checks were hardware-free.

| Check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Passed. Frozen offline reinstall reused all 58 packages from the populated project store. |
| `pnpm test` | **58/58 passed** in eight files. All 54 inherited tests plus four new mock WebHID cases covering bridge rejection, two-mode reads, blocked packets and model filtering. |
| `pnpm lint` including `pnpm typecheck` | Passed Prettier, TypeScript 5.9.3 core compilation and web TS checking with no emit. The first run caught two implicit types in the request filter, corrected before retesting. JavaScript UI files are outside the TS check. |
| `pnpm build` | Passed core compilation and Vite 6.4.3 production build. Output in `packages/web/dist/`. |
| Production smoke check | Node VM with simulated DOM and HID APIs. Unsupported-browser onboarding rendered. A simulated Air75 issued only two expected read requests. Write stayed disabled after a local edit and lighting Apply was disabled. Both had no click handler. This was not a real browser or hardware test. |
| Static and repository checks | No analytics markers in the production JS. Local documentation links, Git connectivity, tracked diff whitespace and unchanged upstream source/test comparisons passed. |

## 5. Risks and blockers

- YAML can omit unknown slots and cannot restore lighting. Full response validation, complete recovery, operation serialization and verified readback remain open. Reopening the app with prior browser permission may initiate reads.
- Earlier macOS Chrome observations and Linux upstream validation apply only to those environments. No NuPhy Legacy build has been hardware-verified. RGB failed after one success and remained broken after restarting. The failing stage, browser build and firmware are unknown. See [hardware evidence](../HARDWARE_VALIDATION.md).
- [Unmerged changes](../KNOWN_ISSUES.md#unmerged-layout-work) address Mac arrows, bracket IDs and indices, Windows Print Screen and regression coverage. Existing named bracket profiles need migration review. No candidate corrections were applied.
- Before distribution, configure an independent destination, check branding and third-party notices, and provide matching source for releases. No commit, push, publication, physical HID access, flashing or reset occurred.

## 6. Recommended next task

**Task 04 — Lossless Air75 V1 keymap snapshots and offline restore verification.** Preserve all 256 words in each mode, including unknown slots. Prove byte-for-byte round trips with synthetic mutations and existing dumps. Reject incomplete, mismatched or malformed inputs. Distinguish profile import from recovery. Keep hardware writes disabled throughout this work.
