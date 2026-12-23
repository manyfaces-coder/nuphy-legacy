# Evaluation and recovery decision · 14F8

**Keep physical acquisition and experimentation blocked. There is no verified exact RGB recovery path on the owner's unit.** This memo describes evidence requirements only. It grants no authority to test hardware. The owner's report of independent 14F8P review leaves the existing decision intact.

## What could be evaluated

The immediate offline question is whether two requested Static colors produce different intended fields. The pure builder changes only the frame triplet. An identical choice changes nothing. Unchanged channels stay unchanged. This rules out an identical request projection for distinct valid colors, without identifying the bank, palette or final activation actually used.

Any future causal interpretation would require independently reviewed evidence specific to the hardware and firmware revision, known initial lighting, stable Static mode, profile, brightness, variation, switch position and comparable viewing conditions. Timing, host outcomes and stable observations must be recorded separately. Distinct requests should differ only in requested color. Independent evidence must establish freshness, mode identity, isolation, framing and safe handling of interruption. Any future physical proposal requires a separate risk review and explicit owner authorization. Neither this journal nor the previous one-session exception provides that authority.

| Evidence | Limited interpretation |
|---|---|
| No attempt or unknown result | No conclusion about physical response |
| Partway interruption, rejected final call or missing confirmation | Progress may have occurred. State remains uncertain |
| Matching sizes, completed host calls or matching keymaps alone | Description, call or keymap evidence only |
| Different requests, same stable appearance | No visible separation in that comparison. A selector, inactive bank, palette cell, final activation or other behavior remains unresolved |
| Different stable appearances with known matching controls | A visual distinction under those conditions. Exact sRGB, causation, repeatability and persistence remain unverified |
| Missing initial or stable observations, different controls or unexpected map differences | Inconclusive |

The journal uses broad labels. Its two filled examples are invented simulations. Profile labels are comparison labels, never a claim about bank count. A gap entered from an existing record is user-reported, not measured by the page. The flash is optional. Differences in appearance cannot identify firmware bytes.

## Stop conditions

Unknown identity, uncertain ownership, missing prerequisites, cancellation, a pending or overlapping operation, unexpected output, failed checks, timeout, disconnect, partial progress, uncertain state or changed keymaps end the evaluation. Preserve the evidence and mark it inconclusive. No retry, reconnect-to-resume, selector traffic, cleanup write, replay, activation guess, automatic rollback, firmware action or reset.

## Recovery inventory

- An original two-map snapshot and independently checked copies cover key assignments only. They cannot restore lighting. The existing private recovery path has separate prerequisites and remains outside this evaluation.
- A visual note, swatch or photograph may help approximate a prior appearance. It cannot reconstruct exact brightness, profile, palette cells, volatile or stored state, pending commands or activation.
- Historical templates and matching metadata are not backups. A verified complete RGB snapshot, safe restore mechanism, interruption recovery and independent verification of restored state are all missing.
- The smallest evidence that would reopen one safety question is independently attributable device-side documentation or authorized source for this revision showing what the profile selector changes, including abandonment before GET and effects on later operations. Even a benign finding would not clear the palette path, prove freshness or authorize acquisition. An already-existing sanitized controlled pair could refine interpretation without clearing safety gates.
