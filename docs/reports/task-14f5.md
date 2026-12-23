# 14F5 · Offline Air75 V1 RGB state reader

20 December 2026 · Unofficial NuPhy Legacy development diagnostic

**Physical acquisition is blocked.** This tool runs a synthetic reader or compares a local pair of recorded inbound observations. It has no live backend. Do not collect data for this task. See the [acquisition assessment](task-14f5-safety.md) for the separate risks of each selector.

## Run locally

Use Node 22.14.0. From the extracted audit root, run the demo with `node reader/cli.js demo`. For the comparison report, run `node reader/cli.js compare examples/parameter-only.json`. Neither requires an install. In the development tree use pnpm 12.29.0, `pnpm install --frozen-lockfile` and `pnpm build:rgb-reader`, then substitute `packages/core/diagnostic/dist/cli.js` for the CLI path. No command starts automatically with the app. Machine-readable codes are language neutral.

Each demo line covers a pair of synthetic observations. Four reads mean profile then palette, once before and once after a simulated visual step. Ranges include both endpoints, counting the report ID at offset zero. A difference is an observation about bytes. It cannot tell what a person saw, whether the state persisted or whether a transfer would be safe. The displayed release in a synthetic pair is only a test label.

## Input contract

Supply one local regular JSON file, at most 16,384 bytes. Use the generated examples as schema references. The strict subset accepts ASCII with no escapes, duplicate names, extra fields, exponent notation or fractional numbers. The final path must not be a symlink. No free text, serials, keyboard events, timestamps, device paths or profile names. Never upload raw responses. No raw export or conversion to a write image is provided.

| Top-level member | Allowed values or meaning |
| --- | --- |
| format | `air75-rgb-pair-v1` |
| session | `same`, `different`, `unknown`. Same asserts one uninterrupted session with one device, owner and reservation across the pair. No persistent identity is collected. |
| visual | `one-visible-static-fn-right` records exactly one visually confirmed onboard change in Static. Other labels are `no-visible-change`, `other` and `unknown`. The program never sends or listens for the shortcut. |
| before, after | Each has exactly `source`, `context` and `replies`. |

Use `synthetic` for generated observations and `raw-inbound` only for separately documented, unmodified inbound responses. Neither designation authenticates the origin. Never relabel normalized backups, outbound captures or the Legacy templates. Source disagreement blocks interpretation.

The context fields are `model` = `air75-v1`, `link` = `wired-usb`, `release` = `0x0124`, `0x0119` or `0x0110` (reported USB release only), `switch` = `mac` or `win`, `profile` = `"1"`, `"2"`, `"3"` or `global` (human label only), `mode` = `static` or `other`, `brightness` = an independently known integer percentage 0–100, and `mixed` = `on` or `off`. Every field except model and link also accepts `unknown`. Do not derive missing labels from a template, USB ID or a brightness nibble. For other models and links this tool is inapplicable.

Each replies array must contain exactly two objects, profile then palette. The following fields are mandatory.

| Field | Meaning |
| --- | --- |
| intent | `profile` or `palette` in that order |
| request, completion | Two integers for the initiating operation and its associated completion. Both must be 1 for the first profile, 2 for its palette, 3 for the second profile and 4 for its palette. These are local ordering labels. They do not imply an echoed firmware token. |
| framing, clipped | Only `id-inclusive` and boolean `false` respectively. Reject unknown or clipped data. Never shift an ID or infer a missing header. |
| hex, observedLength | Continuous hex pairs for **all** bytes and the exact decimal byte count in the source envelope. Both must agree. Require ID 6, followed by command 0x83 for profile or 0x88 for palette. The rest is opaque. |
| lengthBasis | `returned-count`, `capacity-only` or `unknown`. Use returned-count only for a documented completed count. Buffer capacity and host padding do not establish wire length. |
| correlation, freshness | Each is `supported` or `unknown`. Supported asserts independent evidence for this specific reply and session or a fixture guarantee. Without evidence use unknown. Known stale, mismatched or repeated completions are invalid. Matching bytes, timestamps or a correct command cannot establish freshness. |

The accepted envelope sizes follow the earlier [OEM rehearsal](../../packages/core/test/fixtures/mockOemRgbRead.ts). Profile accepts 262–1,032 bytes and palette accepts 1,032. The minimums model eight header bytes plus consumed body spans of 254 and 1,024. The upper bound models a Windows caller buffer. These are input support limits only. For example, a complete profile longer than 262 retains its full tail. A short palette outside the model is rejected, never padded. Actual reply lengths on this board remain unknown.

## Output and stop rules

The CLI emits a sanitized JSON comparison with provenance and control labels in before/after order, separate observed lengths and framing, and exact changed-position ranges for each envelope. A one-sided trailing byte counts even if zero. Exit 0 means the file could be compared, including inconclusive pairs. Exit 1 means rejected input. Exit 2 means incorrect command usage. Errors omit filenames and input content. No report includes raw frames.

Conditions for interpretation include same known controls, Static with mixing off, single visual witness, comparable lengths and supported freshness and correlation for every reply. Missing, extra, stale or misordered replies are rejected. Uncertain claims, changed controls or unequal supported sizes keep the byte diff but yield `inconclusive`. An identical pair with unknown freshness cannot yield an unchanged-state claim. Even with all metadata supplied, the program cannot verify those claims. A mislabeled replay with freshly invented tags is undetectable from the bytes alone.

The two narrow hypotheses use only the **candidate** Static geometry from 14F4, `reports/OEM-CONSOLE.md`, 4f addresses 0x41c580–0x41c688 and 0x41c8f8–0x41cb63. Applying an outgoing host layout to replies is conditional. The program does not decode an active bank.

- `parameter-only` requires a change at exactly one of 38 or 161, unchanged high nibble and both low values in 0–6. This supports a selector hypothesis. The label does not cover the neighboring packed parameter or a transition to the possible random sentinel.
- `palette-only` requires one or more differences within one aligned three-byte slot among the seven starting at 29 or 533. This supports a stored-color hypothesis.
- `combined` means both narrow patterns. `unchanged` means equal observed bytes. `unknown-region-or-pattern` includes any other difference such as header, preamble, unclassified parameter, multiple triples or tail. None selects a cause.
- The [14F4 audit](task-14f5-safety.md) observed a zeroed 21-byte preamble in one serializer and 12 nonzero bytes there in the Legacy frame. Neither convention is imposed on input. The parser regression copies the span as test data and separately rejects the complete outgoing templates.

The synthetic sequencer has one nonqueued process-local reservation. It checks candidate count, device and generation tokens, connection, reservation and context on both sides of each await. A separate request token must match each completion. Invalidation and caller cancellation stop the wait immediately. A 1.5 s default deadline covers both reads. The lock remains held until the underlying operation settles, including when a transport ignores cancellation. A never-settling operation keeps the slot unavailable. No retry, cleanup send, resume, real I/O or protection against other processes is implied. The comparator reads complete files independently of the simulation. No previous 0x0119 planner, product adapter or 14F3 sender participates.
