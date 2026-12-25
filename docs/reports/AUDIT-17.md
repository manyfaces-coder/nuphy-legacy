# Task 17 — Final Independent Release Readiness Audit

**Overall verdict: CONDITIONAL PASS for release readiness; PASS for committing the exact Task 16 increment, subject to owner approval.** Neither independent reviewer found a Critical, High or Medium defect. The remaining conditions are publication gates, not a requirement to redo development or physical experiments.

## Scope and provenance

Two independent GPT-6.2 Astra Ultra reviewers worked in parallel after Astra 6.3 High launches were rejected by the account. Reviewer A (technical): PASS for commit. Reviewer B (product): PASS for commit. Review target was the supplied 16-Review.tar.gz, not only GitHub main. Archive SHA-256: `feb68f7087cdccf5936e1cf9f821384077fe4371b539062733ccec6ef1a17a01`. Baseline: `be0c75311d4330df8737fc197a80b3504365c655`.

Supporting reports: AUDIT-17-TECHNICAL.md and AUDIT-17-PRODUCT.md, retained separately in Library. Reuse original 15A CONDITIONAL PASS, subsequent owner acceptance, and independent 15B PASS (presentation increment only); 15B report exists separately from the Task 16 package. Historical L1 remains open. No new physical evidence was collected.

## Verification of implementation claims

| Claim | Independent result |
|---|---|
| 230 archive files verified | 230/230 listed checksums passed; 231 unique regular members including checksum list. |
| Incremental patch / 22 changed repo files | Reverse replay matched all 183 baseline GitHub blobs and modes, forward replay all 200 delivered files; 22 changes exactly, 17 added/5 modified. |
| 630 automated tests | Supplied log: 630 passed in 28 files; not independently re-executed. Unchanged tests/application source and independent artifact equivalence support earlier accepted evidence; no exhaustive hardware-sensitive retest. |
| Lint/types and builds | Independently passed with Node 22.14.0, pnpm 12.29.0 and fresh frozen offline installation (57 packages). Fresh public 33/33 and private 34/34 files byte-identical to audited 15B Mac ZIP, SHA-256 `053c4ba3ffcdc7b20c8d479194628718723c109514cc13db4f0203a5e433849b`. |
| CI validation | Actual YAML, steps, triggers, read-only permission, checkout credential isolation and both official action SHAs independently checked; no publish/deploy/release steps. Supplied actionlint result is implementation evidence. GitHub-hosted CI has NOT run on Task 16. |
| Documentation links/screenshots | 302/302 local links independently checked; eight distinct 1440×960 PNGs visually inspected, gallery/source bytes match, emulator labels appropriate. Both language quick starts agree; independently rendered 24 guide articles per language and validated project-subpath URLs, alternates and sitemap. Implementation browser-run logs were not rerun. |
| Hardware-sensitive changes | None: app entry points, HID/firmware logic, write ordering, consent, deadlines, receipts, layout guards, dependencies and lockfile unchanged; both accepted builds identical. |

## Isolation and packaging safeguard

**Public/private runtime isolation: CONFIRMED for reviewed artifacts.** Fresh edition assertion passed, public excludes private entry and write-path markers; its HID read selector is not a settings write. Private build retains accepted capabilities. Public source may include private-edition source code; this does not authorize publication of its compiled hardware-enabled binaries. GPL and notice sources preserved; no private compiled output, personal snapshots/receipts, or obvious common secrets identified in the supplied archive (not a guarantee about all history).

**New packaging safeguard: PASS, with a Low limitation.** Canonical root and nested `dist-private` rejected before output creation by actual independent negative invocations. Normal private build intact. No hardware logic change or new public-runtime bypass. Name-based guard is not a general content classifier: renamed or separately staged files (e.g. `private-beta`, embedded ZIPs) are not necessarily caught. Final packaging must start from an exact clean approved source export, then inventory both public ZIP and embedded corresponding-source archive. Never use a local staging tree, private launcher, or review archive as the public distribution.

## Findings

- Critical/High/Medium: none in either scope; no mandatory code or cosmetic corrections required before committing.
- Low (Technical): packaging exclusion is name-based, not a classifier. Contain via clean source export and final archive inventory; optional allowlist/negative regression after release.
- Low (Product): OWNER-RU/checklist can suggest no independent 15B report exists. Clarify that the separate audit is PASS but not included in Task 16; preserve 15A conditional verdict and separate owner acceptance, no hardware certification claim.
- Low (Product): detailed reads begin with historical separate 14F8 rehearsal artifact absent from normal distribution. Optional label/reorder to emphasize the current public path.
- Historical Low L1: authentic legacy receipts without newer operation ID/storage acknowledgment can be displayed as verified. Unchanged; disclose limitation. No new physical test or remediation demanded by this increment.
- Optional polish: label emulator hero images explicitly and mention Python 3 beside local-server example. No release blocker.

## Distribution recommendation and gates

Recommend `v0.10.0-beta.1` (verify tag unused; align release metadata with 0.10.0 package family), **public read-only beta**, not stable or write-enabled. Scope and platform claims remain bounded by single-board Mac evidence; no public writes, RGB restoration guarantee, cross-OS or emergency recovery claims.

Commit readiness: owner may approve the exact verified Task 16 diff. Commit/push are separate authorizations. Publication readiness: not yet cleared. Required gates:

1. Owner decides version/tag, public beta scope, license/source and notices, exact revision, downloadable ZIP vs ZIP + hosted site, approved origin and timing.
2. Verify first actual GitHub-hosted CI on the approved revision, including pinned frozen install, checks, both builds and output isolation. Local CI validation is not hosted execution.
3. Produce versioned read-only ZIP from the clean approved revision, with local startup instructions, bilingual offline guide, exact GPL corresponding source, notices/licenses, build information and SHA-256. Independently extract and verify public file inventory AND embedded source archive, source/notices download and integrity. No raw Vite output, combined private Mac launcher, private compiled distribution or review archive as a release asset.
4. Optional GitHub Pages is appropriate for static public output using separate owner-authorized built-artifact deploy. Portable builds leave `NUPHY_PUBLIC_BASE_URL` unset; hosted builds set exact approved HTTPS origin and project prefix. Verify on actual host app entry, RU/EN deep links and anchors, assets/fonts, canonical/alternate URLs, sitemap, source/notice links and any required HTTP headers; use a static host with configurable headers if Pages cannot meet requirements. No CI deployment currently configured. Source can be public without distributing private runtime. See product report for official GitHub references.
5. Owner approves actual public package and publication separately. Keep private experimental build/launcher, review bundles, personal snapshots, backups and receipts private. No physical test needed: source and both binaries match accepted 15B; new changes concern documentation/CI/package tooling, and neither reviewer identified new hardware-sensitive behavior. Do not infer general hardware compatibility from this finding.

## Explicit limitations

Neither review ran hosted CI, accessed physical HID, tested native platform matrix or real LED color, executed the full 630-test suite, or approved a live host. Source inspection, independent builds/checks, supplied logs and historical owner observations are distinguished above. Review package is not itself a release asset. No source changes, commits, pushes, deployments, public releases, added subagents or Task 18 work.

## Коротко для владельца

Task 17: CONDITIONAL PASS к публикации, PASS к коммиту Task 16. Два независимых ревьюера не нашли критических, серьёзных или средних дефектов. Обе сборки совпали с 15B побайтно (33 публичных и 34 приватных файла), все 302 локальные ссылки и 230 контрольных сумм проверены. Новый запрет dist-private работает. Повторно проверять клавиатуру не нужно. Следующий шаг после твоего согласия: закоммитить точный Task 16, дождаться зелёного CI на GitHub, собрать и проверить исключительно публичный архив, выбрать версию v0.10.0-beta.1 и канал (ZIP или ZIP + GitHub Pages). Только после отдельного одобрения публикация. Приватную сборку и личные данные не раздавать. Task 18 не начат.
