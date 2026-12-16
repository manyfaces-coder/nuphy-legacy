# Hardware evidence and safety

**NuPhy Legacy has no hardware-verified build yet.** Tasks 03, 04 and [04F](reports/task-04f.md) used simulated devices and existing fixtures. File integrity cannot establish response freshness or physical state. [Task 04](reports/task-04.md) verified reconstruction of both captured payloads offline. Full GET headers, mode identity and physical restoration remain unverified. Do not run the historical Nupsi procedure against this preview. The [upstream record](../VALIDATION.md) documents a different build.

## Evidence register

### Reported before Task 03

The user tested a NuPhy Air75 V1 on macOS in Google Chrome over a direct wired USB connection. Exact firmware and Chrome versions are **unconfirmed**. The macOS build, application revision, failing report and scope of the restart were not recorded.

| Operation | Observation | Limit |
|---|---|---|
| USB detection and connection | Both worked. | One setup. |
| YAML export | A file was saved. | It may be incomplete. Lossless restoration was not demonstrated. |
| Key remapping | A physical key produced the new mapping. | Other keys, modes and firmware versions remain unverified. |
| Physical Fn lighting controls | Worked. | These operate on the keyboard independently of the host RGB transaction. |
| Host RGB configuration | Worked once, then repeatedly failed with “Failed to write the feature report.” | Restarting did not resolve the error. The cause remains unknown. |

### Upstream only

[Nupsi’s validation record](https://github.com/apelleti/nupsi/blob/609d7c22ee71985e6f13b5673b7dd8d29a80a314/VALIDATION.md#L54-L78) reports Air75 firmware `0110` on Linux in July 2026. Evidence includes CLI map comparisons, physical remapping, restoration, a Chrome UI run and separate RGB observations for solid colors and Static/Reaction. Firmware commit stalls and silently dropped writes were also observed. Do not assign that firmware to the macOS report.

Air60, Halo75, wireless modes and other device generations are outside the initial target. No Windows, Linux, macOS or desktop release is certified by these records.

## Conditions for enabling writes

Task 05 must first correct [YAML dictionary validation](KNOWN_ISSUES.md#high-priority) and test that inherited properties cannot be used as physical keys, keycodes or modifiers. Keep configuration writes disabled until this and the following conditions are met.

1. Prove offline that a full snapshot preserves both modes, including unknown words. Check model, size and format. Never use remap YAML as a recovery image.
2. Test malformed reads, multiple matches, stale sessions, disconnects, serialization, partial completion and silent drops with fakes. Keep writes disabled when identity or baseline is uncertain.
3. Review an exact per-mode diff and recovery plan. Require explicit permission for a limited hardware trial and separate review before changing the default gate.
4. Validate readback against the intended full data after each mode. Stop on a mismatch, failed operation or disconnect. Record uncertainty and preserve the original snapshot. Never retry an uncertain write automatically.
5. Require independent RGB evidence and recovery. A keymap snapshot cannot restore RGB settings. No speculative commands, firmware flashes or factory resets.

## Future RGB investigation

Start with existing logs. Record the exact app revision, OS, browser, model, firmware if independently confirmed, USB connection, mode, effect, color, timing and client count. Do not collect typed input, device serials or private profiles.

First reproduce the operation sequence with a fake transport and log each stage, elapsed time, report ID and length, exception and close outcome. For any later authorized physical comparison, use a single client and a stable direct connection. Confirm reads and backup integrity before considering one approved lighting action. Stop at the first failure. Compare the trace against a successful one before proposing a change. See [known issues](KNOWN_ISSUES.md#rgb-failure).

Add future records with date, operator, build, environment, scope of authorization, expected result, observed result, readback evidence and remaining unknowns.
