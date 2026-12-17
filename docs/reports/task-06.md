# Task 06 — Mock-only keymap write and readback

Baseline: `38f7cc7`. This increment is an isolated software simulation for wired Air75 V1 keymaps. It neither enables device writes nor implements a live trial.

## What is checked

1. Prepare the exact selected modes from a full canonical, checksum-verified JSON snapshot and the existing merge or explicit replacement preview. Start both intended maps from snapshot words. Only selected named positions can change; reject a change to protected Fn even in merge. A YAML profile is not a recovery image.
2. Require confirmation of the exact immutable prepared plan and the eligible mock device/session. Reject overlapping transactions using the same mock device identity, including across handles. Recheck identity after asynchronous operations.
3. Check the whole original pair against mock reads before issuing any send. Refresh each selected mode immediately before its send or no-op result. Each read checks its simulated device, generation, request and mode independently of payload equality.
4. Send one complete report per changed mode, in the explicitly selected order. Treat the outcome as uncertain as soon as the send is attempted. Only a full well-framed readback matching all 256 intended words can mark that mode verified. Stop at the first failure. No retry, rollback or automatic restore is issued.
5. After the per-mode checks, reread both complete maps and match them against the intended pair, including the original words of a mode that was not selected. A final mismatch fails the simulated transaction without erasing historical per-mode checkpoint facts.
6. Keep the unchanged original snapshot and original JSON in the result. Report the failing stage, mode and the first mismatching slot when available. A verified mode was matched at its readback checkpoint; an untouched mode had no send attempted for it. Only a successful final audit establishes that both simulated modes were observed as intended at their final checks. An unchanged mode had its baseline rechecked and needed no send.

## Evidence and limits

- macOS on the pinned Node.js 22.14.0 and pnpm 12.29.0 toolchain: 231/231 tests (24 new), lint, source and test type checks, production build and whitespace checks passed.
- [Tests](../../packages/core/test/mockVerifiedWrite.test.ts) inject malformed reports, ambiguous identity, disconnects, overlapping handles, baseline drift (including unnamed slots), wrong or stale read provenance with matching payloads, silently dropped sends, mutated buffers and rejected sends that nevertheless changed a map. A simulated two-mode run can report one verified mode plus one uncertain one. The final-pair audit detects corruption from a later send in an earlier mode, or corruption in an unselected mode.
- Simulated mode/request/device labels are out-of-band inputs to the test seam. The existing GET frame parser only validates framing; it does **not** prove mode or freshness on a real Air75 V1. The mock device lock applies only inside one process and depends on sharing an identity. It does not coordinate browser tabs, native clients or another computer.
- The two final mock reads are consecutive, not atomic. The work does not establish power-cycle persistence, decide real write timing, exercise a physical restore, or provide a new recovery action. A pending mock call retains its lock until it settles; no timeout or recovery policy for a real transport is inferred.
- The simulator is not exported by the core barrel or wired to the editor, bridge or transport. Existing write restrictions, report codecs and RGB behavior are unchanged. No physical HID operation, firmware work, commit or push was performed.

Before any limited physical trial, resolve mode/freshness evidence for the actual device and build, prove recovery readiness, and get separate explicit authorization for the proposed operation. See the [hardware policy](../HARDWARE_VALIDATION.md#conditions-for-enabling-writes).

## Optional read diagnostics

The direct, reverse and combined sequences are covered by fourteen simulated UI/transport regressions. The full suite passed 245/245 tests, plus lint, type checking, production build and whitespace checks.

For a separately authorized read-only run, close other keyboard utilities and configurator tabs; use one wired Air75 V1 and leave the keyboard switch and settings unchanged. In Chrome at the app’s localhost URL, choose **Connect keyboard** → **Read diagnostics** → **Run four reads**. Opening the dialog or changing the starting mode does not read anything. The default requests Windows, Mac, Mac, then Windows. **Start with Mac** changes the order to Mac, Windows, Windows, then Mac; both runs use the same two reviewed GET requests. Closing the dialog stops new requests; a pending browser operation may still need to settle and close before another read can start.

For the reverse-order follow-up, close the previous diagnostics dialog, unplug and reconnect USB once, keep using the same local Chrome app with no other client, and reconnect using **Connect keyboard**. Open **Read diagnostics**, select **Start with Mac**, check the displayed order, then press **Run four reads** once. Do not change the keyboard side switch or settings before or between the reads.

**Copy report** copies only the fixed, local JSON. It includes requested modes, count of completed reads, generic errors or framing status, equality classes for complete payloads and headers, and offsets whose header values varied (not the values). It excludes raw data, hashes, model or serial identifiers from the device, filesystem paths, time of capture, typed input and exact error text. It is not uploaded automatically. Share just this JSON, not a raw USB trace or keymap snapshot.

Order and equalities are observations, not response identity. A stable pair such as `ABBA` means the repeated requested modes each produced matching payloads and the two groups differed. `AAAA` can be legitimate when maps are equal. Header differences are not a proven mode field or request identifier. A correctly sized swapped or stale response can still pass framing. The letters are assigned independently inside each report. An `A` in one report has no identity relationship to an `A` or `B` in another; raw values and digests are not retained across runs. Another `ABBA` would show that within-run pattern also occurred after a USB reconnect and with the other request first; it would not show that the same payloads returned across runs. In every case mode identity and freshness remain `unverified`. No write, rollback, RGB or firmware command is available from diagnostics.

### Both orders in one comparison

Use the same wired keyboard and one localhost Chrome tab. Leave the side switch and settings unchanged. Close the former dialog, open **Read diagnostics**, select **Compare both orders in one run (8 reads)**, then press **Run eight reads** once. This alone opts into Windows → Mac → Mac → Windows → Mac → Windows → Windows → Mac, with one reservation and no reconnect during the run. Each individual read still uses only the two reviewed GET commands. Copy only the sanitized report.

Four-read reports remain `air75-read-diagnostics-v1`. An eight-read report uses `air75-read-diagnostics-v2` with the same fields and a single equality grouping across all eight responses. At most eight GETs are attempted; a failure stops the sequence without retry. No previous runs are retained or consulted.

If two distinct groups consistently correspond to the labels of the requested modes, expect `ABBABAAB`. A result `ABBAABBA` would instead repeat the same position-based pattern in both halves, so its groups do not line up with the request labels across the run. Neither result identifies the actual response mode, a freshness token, or any field in the response header.

### Owner-reported read-only observations

December 17, 2026 (UTC+7), wired Air75 V1 in the localhost Chrome app. Both sanitized `air75-read-diagnostics-v1` reports show four valid frames, full payload groups `ABBA`, header groups `ABBA`, and only header offset `2` varying:

| Run | Requested order | Response mode and freshness |
|---|---|---|
| First run | Windows → Mac → Mac → Windows | Unverified |
| Reverse-order follow-up | Mac → Windows → Windows → Mac | Unverified |

The four-read reports show repeatability of the within-run pattern only. The letters were assigned separately, so the reports cannot show whether either run returned the same payloads or headers as the other.

Later the same day, the owner shared an `air75-read-diagnostics-v2` report with **8/8 valid responses** in one diagnostic session. The request order was Windows → Mac → Mac → Windows → Mac → Windows → Windows → Mac. Both `payloadGroups` and `headerGroups` were `ABBABAAB`; only header offset `2` varied. Within this shared run, the two groups stayed associated with the requested mode labels across both orders.

These runs do not independently identify the actual response modes, establish what offset 2 means, or test freshness after a write. Exact firmware and browser/OS builds were not recorded. Hardware writes remain disabled.
