# Air75 V1 RGB investigation · Task 14F3

**No evidence supports a packet or timing change on the owner's keyboard.** The strongest new lead is which stored lighting settings the keyboard uses. The 14F frame and final configuration contain two different, internally consistent candidates. Changing both would overwrite settings that the keymap backup cannot restore.

## Scope and corrected record

The owner tested private 14F over wired USB on macOS with Yandex Browser. Exact versions and firmware are unknown. The earlier local Task 07 notes record a USB release of `0x0124`. That value alone cannot identify firmware. No programmatic selection of different colors has been confirmed on this keyboard. Onboard controls work. End → S → End is keymap evidence only. The owner did not test the diagnostic 14F2. No agent accessed hardware.

* In 14, the first Static #FF5140 attempt reported NotAllowedError at 4/4. In 14F the owner reported 302 ms, matching keymaps and a flash followed by approximately the same purple with different choices. The color is a visual estimate. Reaction remains uncharacterized. A host error and an ineffective selection after completed calls need separate explanations.
* In 14F, `packages/web/src/privateHid.ts` measures the interval from completion of the frame send to the final config call. Its surrounding reads compare keymaps only. The nine synthetic browser samples in the handoff’s `original-trace.json` and the two audits agree with `packages/core/src/lighting.ts`. Both effects change the same frame triplet at 533–535, and only config byte 144 distinguishes Static and Reaction for a fixed color. All offsets here are zero-based and include the ID. The browser sends the ID separately. The logs establish neither a USB transfer trace nor the selected lighting state.
* Nupsi commits `0959610`, `a659f82` and `3acc806` document the color, effect and a physical green/red observation. I compared both decoded 1,032-byte literals from `3acc806`, Nupsi `609d7c2` and 14F. All three pairs are byte-identical. The validated upstream Linux Air75 is listed as 0110 in `VALIDATION.md`. That is an important counterexample to a universal claim that this exact template always forces purple. The original multi-color capture is absent.

## Cross-check against the earlier local work

The original workspace adds evidence missing from the supplied 14F tree. See `docs/reports/task-07.md`, `packages/core/src/air75RgbColorPlan.ts` and the associated tests. The local report records an independent Air75 observation on another release, 0x0119, with two distinct Breathing locations at 50 and 554. The synthetic tests cannot extend that observation to the owner's board. The planner deliberately rejects 0x0124, Static and Reaction.

I read the 14F literals directly, without using the builder. To test the bank hypothesis, I extended that limited model **for offline comparison only**. The two candidate config bases are 14 and 137. Both start with `5A A5 03 03`. The third `5A A5` at 260 occupies the last two bytes of the OEM profile body, followed by zero padding. It lacks the same signature and space for a third full record. There is no basis to equate these records with the Console's three user profiles.

For candidate row *e*, compare the pair at config base + 24 + 2 × (*e* − 1) with the seven triples starting at *B* + 21 × (*e* − 2), with *B* = 50 for block 14 and *B* = 554 for block 137. This extrapolates from Breathing and the measured Static position. I inspected rows 1 through 20. The current catalog has IDs 1 through 19 and Off at 0. Row 20 is a structural comparison only.

| Candidate block | Candidate row | Parameter pair (hex) | First frame triple | Interpretation to test |
| --- | --- | --- | --- | --- |
| 137 | 1 | 00 24 | FF0000 | Static in the upstream capture. 14F edits this triple. |
| 137 | 11 and 14 | 00 33 in both | 00C0FE and 0000FF | The only two rows in this range whose first triple differs from red. |
| 137 | 12 | 07 34 | FF0000 | 14F never changes this row when Reaction is selected. |
| 14 | 9 | 05 02 | FF0000 | Byte 21 is 9. If the first parameter selects a zero-based slot, slot 5 here is FF00FF. |
| 14 | 1 | 05 01 | FF0000 | The same conditional interpretation also gives FF00FF for this row. |

**Why this matters.** In the second candidate block only rows 1, 11 and 14 have a zero first parameter. These match the documented red selection and both exceptional first triples at 743 and 806. Every other first parameter in that range is 7, outside the seven zero-based slots. This pattern makes a separate selector plausible. It does not establish that 7 means random, or that row order equals the numeric effect ID in every case. The Console's UI slot order and IDs differ in Nupsi `c99165d`. The upstream notes list a random option but do not map its bit.

In particular, interpreting the low nibble of config[162] = 0x24 as slot 4 would predict magenta even in the known red template. The earlier Breathing model treats the corresponding nibble as brightness. Neither proves the Static encoding. The other block's possible magenta is a competing explanation, with no proof that this block is active, that the switch selects it, that effect 9 would appear steady, or that the estimated shade corresponds to that triple. The final config could also restore another state. A channel permutation alone preserves differences between distinct RGB triples.

## Is there a documented read?

Yes, at the level of historical host code. Nudelta `b13e41b`, `src/main.cpp`, calls a feature GET after each of the two short selectors and prints the responses separately from the keymap. At `8468748` the two constants remain in `lib/nuphy.cpp` without a lighting-state API. The mixed sequence in `util/usb/docs.md` does not justify appending report 7 or adding reads to the private sender. The annotated Air75 keymaps describe the Fn action, not its resulting color. No evidence requires Fn to send any USB command.

The local Task 07 static analysis of Console 1.0.3 identifies GetProfile and conditional GetLedRgbTab. They consume 254 and 1,024 bytes respectively after eight-byte headers. The profile sender can set byte 8 from caller state and includes read-derived bytes where 14F replays constants. Host buffer capacity does not establish the returned length. This analysis was recorded previously, and no OEM binary was executed here. No matched capture establishes a safe, fresh, active-bank read on 0x0124. These selectors themselves require feature sends. No adapter, experiment, retry or workaround was added.

## One discriminating observation

Look for **one already-recorded, sanitized before/after pair of profile and palette responses spanning a single visually confirmed onboard Fn + → change in Static**, on matching hardware with a fixed switch, profile, brightness and random setting. Compare the changed locations with both candidate blocks and the final 14F config. A localized parameter change with an unchanged palette would favor a stored selector and identify which block to investigate. A changed palette triple with unchanged parameters would favor rewriting a stored color. A change in another region would challenge this mapping. Identical responses despite a visible change would leave volatile state, a different bank or stale reads unresolved. No such pair was found. This is an evidence gap, not a request for a new capture or another palette sweep.
