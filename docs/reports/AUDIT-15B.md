# Task 15B — Independent targeted acceptance audit

**Verdict: PASS for the 15B increment. Accept without another physical test. Ready to proceed to release preparation, not authorized for publication.** No blocking defect, required correction, or new hardware experiment. This does not upgrade the earlier 15A audit or establish that every preset was physically tested.

**Reviewed Mac ZIP:** `NuPhy-Legacy-15B-Mac.zip`  
**SHA-256:** `053c4ba3ffcdc7b20c8d479194628718723c109514cc13db4f0203a5e433849b`

## What changed

Inspected `15B.patch` first. Replayed it independently against a disposable copy of the accepted 15A source. The resulting tree matched all 182 supplied 15B files, with identical source file membership and permission modes between releases. Exactly nine files changed: the English/Russian READMEs; HARDWARE_VALIDATION, KNOWN_ISSUES and ROADMAP; private.html, privateEdition.js, privateRgb.css and privateRgb.js. No additional repository changes in the delivered snapshot.

The active changes are private version labels, canonical draft values, localized swatch labels, a draft/LED disclaimer, removal of duplicate last-read wording from the same row, and disabled-color presentation. Red uses the same draft-change handler as every swatch, not the original-red device command. Fifth-preset initialization is unchanged in intent; its new value is cyan and is not read from the device. The UI still distinguishes the live last read from preview. All protocol and payload code, acquisition, backup verification, explicit confirmation and cancellation, ownership, bridge/transport, sequence scheduler, six-second deadline, layout checks and receipt persistence are unchanged; the corresponding 15A/14F14D evidence carries forward. No new retry or rollback path.

## Packaged app: independent offline evidence

Ran six targeted Chromium 159 scenarios (private success, narrow review/cancel, public isolation in each language), using shipped assets and a synthetic Air75. Adapted the supplied instrumented fixture/driver in a separate harness; used a different non-preset color, additional initial-state and disabled-state assertions, and native WebHID disabled.

| EN / RU tooltip name | Swatch and draft | EN / RU tooltip name | Swatch and draft |
|---|---|---|---|
| Red / Красный | #FF0000 | Light Blue / Голубой | #0080FF |
| Orange / Оранжевый | #FF8000 | Blue / Синий | #0000FF |
| Yellow / Жёлтый | #FFFF00 | Purple / Фиолетовый | #8000FF |
| Green / Зелёный | #00FF00 | Pink / Розовый | #FF0080 |
| Cyan / Бирюзовый | #00FFFF | White / Белый | #FFFFFF |

All 20 language/preset combinations matched: computed background channels, full opacity/no filter, exact title and accessible name (name + HEX), a single selected button, keyboard diagram color variable, color picker and HEX field. No extra chooser, device calls, or settings sends during selection. Initial draft was cyan. Picker-to-HEX and HEX-to-preset updates worked; invalid HEX blocked Apply. The diagram uses the selected value for lighting effects, not as a claim of exact optical reproduction.

**Independent arbitrary-color test:** starting from simulated position 2/orange, chose `#FF349B`. Apply performed one read-only preflight and prepared a verified backup. No settings writes occurred before trusted confirmation. Then exactly three sends and three verifications: original red (profile [54] 01→00), save custom ([201] 80→34, [202] 00→9B), select custom ([54] 00→01). Four matching comparisons of both layouts, close confirmed, terminal receipt `matched / close`. The complete observed emulator operation sequence matched the expected trace; the fixture checked entire outbound settings payloads. Neither language introduced an extra send.

**UI/accessibility:** USB setup and separate backup consent remained explicit. The intended path was select → Apply → review risks, exact changes and actions → Confirm; focus first landed on Cancel. Changing a draft invalidated the old confirmation. Manual backup/reselect/verification handlers and history remained available. Exercised palette download and historical JSON export; history exports matched through modal, tab and reload transitions without additional emulator calls. Screenshots supported, rather than replaced, the bilingual 360-pixel checks; no horizontal overflow at confirmation. Disabled swatches stayed true to color, natively disabled, with a not-allowed pointer and a visible operation status; the swatch fill itself is intentionally not a disabled-state cue.

## Integrity, previous evidence and limits

- Independently checked review manifest (43 entries), source manifest (182), ZIP CRC, path uniqueness, executable launcher, internal checksums, owner guide and both launcher manifest pins. Built both editions offline from the replayed sources using cached dependencies with a matching lockfile. All 34 private and 33 public built files matched their shipped content byte for byte. The public 33 files **and manifest** also matched the accepted 15A ZIP (baseline ZIP SHA-256 `e9d6676719d528a9a0dbe9f32fb3dfdf3496e47c1570e0659ec154aec8dee954`). Both public UI checks found no private RGB controls and a disabled settings Apply; unchanged public enforcement is inherited.
- Documentation correctly separates the 15A **CONDITIONAL PASS** from subsequent owner-confirmed 15A blue-to-orange acceptance, normal input and matching immediate/recovered receipts after full restart. Additional arbitrary colors and visible green were reported by the owner, not independently verified, and do not establish current state. 15B physical behavior was not tested. Palette backup is not claimed as proven RGB restoration.
- **Inherited Low L1 remains open:** a historical pre-14F14C single-key receipt without an attempt ID may appear successful without a later storage acknowledgment. Not new to 15B, not corrected by later successful exports, and not a blocker for this presentation-only increment. New attempts and recovered history must not be mistaken for current state.
- The packaged 15A audit matched the separately obtained original. The supplied 15B browser log records successful restart checks in both languages; 15A already verified restart independently. This reviewer did not repeat a full browser restart, the full historical safety matrix, owner physical checks or native Mac/Yandex launching. Screenshot colors are not calibrated LED evidence.
- The expected Git commit is `e93ae5a364f0370d5799f74a8dd3470f5bf1f1bb`. Baseline ZIP, source content, patch replay and rebuilt browser assets were checked. The supplied Git logs are not an independent inspection of the owner's Git objects or working tree; no signed provenance attestation. Intentionally uncommitted changes are not a finding. No hardware access, project edits, publishing or Task 16 work.

**Для Олега:** 15B можно принять и переходить к подготовке релиза. Все десять образцов проверены в RU и EN: выбор меняет только черновик. Произвольный HEX прошёл полный сценарий на имитаторе. Снова подключать клавиатуру и повторять физический тест не нужно. Старое ограничение L1 относится к истории отчётов и остаётся открытым.
