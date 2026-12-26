# Task 19C.3 — independent targeted remediation audit

**M1: PASS. M2: PASS. Safety/regression protection: PASS in the tested software scope. Overall: CONDITIONAL PASS for the exact release-candidate artifact pending the separately supplied expected archive checksum.**

This review supersedes the two mandatory findings of AUDIT-19C-FINAL.md for the corrected source, not the historical verdict on the earlier archive. No remaining mandatory source correction was identified within the requested scope. The external archive checksum discrepancy check remains a release gate until the owner supplies the expected value.

## 1. Exact artifact and integrity

Owner-supplied original: **19C.3-Review.tar.gz**, 3,678,317 bytes.

**Independently calculated SHA-256**
`97c78712e0305695bb3e67deb78bc31497e1bb5ff9ef46bfbd41332073eb1ce0`

No separate expected SHA-256 sidecar for 19C.3 was available in the provided archive or recent Library files at report completion. Its computed digest identifies the actual inspected bytes, but it is not evidence of an external checksum match. Do not substitute the checksum of the prior archive. Verify the owner-provided 19C.3 expected value matches exactly before treating artifact provenance as complete; if it differs, stop and investigate.

Independent internal integrity:

- 246 ordinary tar file members, 245 exact internal SHA256SUMS entries plus SHA256SUMS itself; no duplicate paths, non-regular entries, unsafe paths, missing or extra manifest entries. All 245 checksums matched.
- Re-calculated original previously accepted-review archive 19C-Final-Review.tar.gz SHA-256 `1fea5bcb7182e569382e9149459a84bef3b469c01d5d5ba3bee3be9b69d7dfff`, matching the earlier audit's independently matched owner sidecar.
- The included AUDIT-19C-FINAL.md, OWNER-19C-FINAL-RU.md, and 19C-Final.patch are byte-identical to the corresponding original files/reports inspected independently from Library.
- Compared all 214 source files by digest and mode/type. Exactly two content changes, no new/deleted file, no permission/type change: packages/web/src/contextHelp.js and packages/web/src/privateHelp.js. 212 other source files are identical, including public help catalog, UI/CSS, documentation, workflows, dependency manifests, protocol/transport, private backup/receipt/safety logic, and tests.
- Applied 19C.3.patch to the original audited 19C source in a disposable tree. No whitespace errors; exact match to supplied corrected source. Independently reversed the original accepted consolidated patch on the original audited source to reconstruct the previously authenticated main baseline acea9ba500c8f00d3111bd638cd58f51576e17a9, applied 19C.3-Final.patch with strict whitespace check, and compared the tree against the corrected archive: exact match. The earlier audit had directly downloaded this immutable public revision and independently verified the first consolidated patch. No GitHub mutation or redundant remote fetch was necessary.

## 2. M1 — hover continuity — RESOLVED

### Source inspection

The original 8 CSS pixel non-hoverable region with a 160ms dismissal interval caused a reproducible failure in 4/4 earlier scenarios when a pointer paused 250ms partway between the trigger and tooltip. The targeted correction introduces coordinate-based `inGap()` and one document pointermove listener; the safe strip spans the rendered horizontal extent and vertical distance between facing edges. Entering the strip clears a pending dismissal and marks an active crossing. It remains active indefinitely while the pointer is in that strip. Leaving the strip dismisses or considers the new control; returning to trigger or entering tooltip clears crossing state. Pointer leaving the window with null relatedTarget dismisses. The 160ms ordinary exit and 450ms hover onset delays are unchanged. This is not a timeout extension, nor does it add a DOM layer over controls. Existing keydown, pointerdown, scroll, resize, touch and focus behavior remains in place.

### Independent reproduction and extended regression

Used fresh frozen builds, Linux Chromium headless shell 159.0.8154.112, offline context, native WebHID disabled, bundled synthetic fixture. Derived a separate extended audit harness from the supplied browser harness (only audit test code; no product edits). For each of EN/RU and public/private:

1. At desktop 1440 CSS px, hover the actual snapshot check control. Assert 8px gap below; move 2 CSS px into it. Pause **250, 1000 and 3000 ms** separately. Enter tooltip and wait 270ms; verify still visible. Leave both and verify dismissal. 12/12 PASS.
2. At narrow 360 CSS px, position the same trigger in the isolated test page near bottom and left to force shifted above placement. Repeat all three pause durations and identical assertions. 12/12 PASS.
3. Narrow below placement, same isolated positioning. Repeat all three pauses and one direct rapid crossing per configuration. 16/16 PASS.
4. Escape while in the gap closes the visible tooltip. Wheel/scroll closes it; neighboring tooltip replaces old; keyboard focus and Escape work. Touch-access reader opens and closes. Real underlying theme button positioned inside the gap in the test page remains the actual hit target: while gap is active, the pointer reaches it and an intentional click changes theme. No synthetic layer intercepts intended clicks. 4/4 PASS.
5. Additional independent supplemental harness deliberately placed the real theme button underneath a visible tooltip: clicking the tooltip itself did not change theme or forward activation to that underlying control. Depart the viewport while crossing: tooltip dismissed. Rapid pending-hover change selected the correct neighbor after 100ms. 4/4 PASS.

**Total: 40/40 gap crossings including 36 slow and 4 rapid, plus four connected interaction scenarios and four supplemental scenarios.** The previous reproduced failure is now absent at all three longer waits. Other control and no-click-through assertions passed in both languages and editions. No page errors observed. The narrow positioning and artificial overlap are deliberately isolated geometry probes, not a claim that the application normally positions a theme button there.

The correction meets the tested hoverable/persistent/dismissible interaction objective of WCAG 2.2 SC 1.4.13. As before, this does not constitute complete WCAG compliance or native screen-reader certification ([W3C Understanding SC 1.4.13](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html)). Native assistive pointing devices and real OS/browser pinch zoom were not separately tested, and historical unrelated findings were not reopened.

## 3. M2 — private JSON backup meaning — RESOLVED

The only change in privateHelp.js is replacing EN/RU strings for the shared selector `#editor-export-snapshot, #private-backup-download` with the exact proposed wording from M2:

**EN:** Save the two original keyboard layouts captured in this session as a JSON backup. Keep the file unchanged for verification. It contains neither draft edits nor lighting settings.

**RU:** Сохрани обе исходные раскладки, прочитанные в этом сеансе, как резервную копию JSON. Не изменяй файл: он нужен для проверки. Правок черновика и настроек подсветки в нём нет.

Independent Chromium checks verified exact locale text for private Files → Export snapshot and private Review changes → Download original backup; each control's aria-describedby references that exact visible tooltip. The new wording also appears exactly in the main-screen reader for Export snapshot and the private review reader for Download original backup. This unambiguously excludes both edited drafts and RGB and does not promise restoration. Both locales pass.

The public Export snapshot still describes rereading both maps and explicitly excluding draft edits and lighting. Independently compared public tooltip and reader wording EN/RU against accepted string; unchanged. Compared entire public controlHelp.js byte-for-byte; unchanged. Original backup implementation and hardware semantics remain unchanged.

## 4. Safety, regression and edition isolation

Independent replay before and after one deliberately authorized **synthetic** connection per locale/edition case checked fixture calls, chooser counts, settings-send list and draft. Across extended and supplementary suites, help/reader/corridor actions caused exactly zero additional HID communication, zero additional chooser calls, zero settings writes and zero unexpected file choosers or page errors. Full serialized draft (`JSON.stringify(window.config.marshall())`) unchanged in all four supplement cases; original keyboard text and disabled Undo All invariant additionally passed all four extended connected cases. The CSS hit-target/intentional theme test and tooltip click-through negative test passed. No private safety confirmation was activated. Native hardware, permission requests and settings changes were never exercised.

All pre-existing bridge, transport, protocol, firmware restrictions, backup validation, receipt and explicit-confirmation files match prior accepted evidence. ContextHelp adds geometry and event-state handling only; no calls into any application actions, transport, storage, chooser or draft mutation. No click capture overlay was introduced. Private help change is text-only. Shared catalog remains at 58 EN/RU rule pairs and private at 40 EN/RU pairs. Independent emitted-JS scan: all 116 common language strings present in public JS, all 80 private language strings present in private JS, **0/80 private strings present in public JS**. Existing check-editions.mjs independently passed public/private entry points, UI, storage and HID send sites. Prior accepted physical and protocol evidence is reused, not extended. Public app remains read-only.

## 5. Independently executed checks versus developer claims

| Check | Independent result |
|---|---|
| Frozen cached clean install | PASS, exact Node 22.14.0 and pnpm 12.29.0. |
| Contextual help unit tests | 3/3 PASS (1 file). |
| Formatting / TypeScript | pnpm lint PASS. |
| Both separate builds | PASS. |
| Public/private isolation | PASS as detailed above. |
| Extended hover regression | 40/40 PASS, including 250/1000/3000ms. |
| Connected M2/interactions | 4/4 PASS. |
| Supplemental click-through/window-exit/pending-hover/draft | 4/4 PASS. |

Developer evidence reports 633/633 tests, 29 files, all lint and build checks, 12 hover crossings and four connected cases in Yandex Browser 26.12.0.0. The reported full test result and native Yandex execution are implementation claims, not this audit's independent rerun. No full test rerun was necessary; prior independent full 633/633 suite passed for the original candidate, and exactly two scoped source files changed. Browser coverage has intentionally been expanded only for M1/M2. This audit is not a new product, release packaging, or hardware audit.

## 6. Decisions

| Acceptance question | Verdict |
|---|---|
| M1 hover continuity | PASS — resolved, no remaining mandatory correction in tested scope. |
| M2 private backup wording | PASS — exact replacement verified on both private controls and reader; public unaffected. |
| Safety / regression protection | PASS — synthetic interactions and source/isolation verified. No new hardware claim. |
| 19C.3 source correction acceptance | PASS. |
| Readiness for commit/push | CONDITIONAL PASS solely on external expected 19C.3 archive SHA-256 comparison, plus usual owner authorization and confirmation that actual repo tree matches audited source/base. No source blocker remains. |
| Readiness to prepare beta.2 | CONDITIONAL PASS as above; preparation may proceed after the checksum gate and authorized commit. Exact final distribution, corresponding source/licenses, public-only archive and release integrity still need their own review. |
| Publication / Pages deployment | NOT AUTHORIZED or reviewed here. Prior beta.1 release/Pages control remains intact; later beta.2 artifact and pinned deployment reference updates require separate review. |

No Critical, High or Medium finding remains in M1/M2. The previous audit's unrelated low/editorial and informational items were explicitly deferred and remain outside this scope; historical receipt L1 is unchanged. Favicon remains expressly exempt from dedicated tests and audit.

**Next:** obtain the expected SHA from the implementation/owner delivery, compare against the computed hash, then owner can authorize commit and push of only this audited corrected increment. Check green CI and the main roadmap URL after authorized push. Continue beta.2 release preparation separately; no publish/deploy. No physical keyboard access, product source edits, repository changes, commits, pushes, release, tags, deployment or external communication occurred. Stop.
