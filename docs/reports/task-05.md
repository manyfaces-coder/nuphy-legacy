# Task 05 — Air75 V1 layout corrections and legacy profile migration

2026-12-16 · NuPhy Legacy · `main` based on `41a86f4` · uncommitted, pending review

**Offline verification passed.** Both Air75 layouts match the supplied defaults. Ambiguous bracket imports require an explicit choice. Snapshot v1 and the physical write restrictions are unchanged.

## Corrections and evidence

The [Task 02 audit](task-02.md) identified three inconsistencies. The table uses zero-based 32-bit word indices, with the bytes in the [Windows](../../util/usb/Air75_win.annotated.hex) and [Mac](../../util/usb/Air75_mac.annotated.hex) payloads interpreted little-endian. The captures informed the original defaults, so agreement establishes internal consistency. Firmware and physical behavior for the user's board remain unknown.

| Physical key | Windows | Mac | Change |
|---|---|---|---|
| `[` and `]` | 68 · `0x2f000000` and 159 · `0x30000000` | Same | Paired the labels and shifted legends with `lbracket` and `rbracket` respectively. Corrected both index tables together. Output codes were already correct. |
| Up, Down, Left, Right | 149–152 · `0x52000000`, `0x51000000`, `0x50000000`, `0x4f000000` | Same | Added the missing Mac base IDs. Preserved the four separate Fn slots at 197–200. |
| Scissors (`screenshot`) | 78 · `0x46000000` | 144 · `0x210a0000` | Windows displays Print Screen (`sysrq`) with no modifiers. Mac retains `num4` with Meta and Shift. Explicit Win+Shift+S remaps remain valid. |
| F5 and F6 | Windows preset behavior unchanged | 136–137 · `0x0002000c` and `0x0001000c` | Corrected the preset hint that described the entire Mac row as plain function keys. These two slots contain backlight keycodes. No lighting code changed. |

Edited the [Windows](../../res/Air75/indices_win.yml) and [Mac](../../res/Air75/indices_mac.yml) resources and ran `pnpm gen`. Only the Air75 indices changed in [generated data](../../packages/core/src/data/air75.ts). Both 256-word default arrays and all fixtures are unchanged. [Layout tests](../../packages/web/test/layouts.test.ts) check 84 primary keys including protected Fn, 12 alternate entries and four additional Fn-arrow slots per mode, plus row alignment, modifier positions, labels and actual key selection targets. All seven preset groups and 31 options validate with the real layouts.

## Upstream review

Reviewed the three commits after Nupsi `609d7c2` through [bd15225](https://github.com/apelleti/nupsi/commit/bd152252bb900c1fbb2e78bd9bab4af65d9e1534) in the read-only sibling checkout.

- Adopted the verified Air75 indices and scissors correction from [db417c0](https://github.com/apelleti/nupsi/commit/db417c0ac04ac48f20a1b7ee9ffde15b47daa167), together with the final Air75 keycap and hint changes from `bd15225`. The intermediate index fix alone would have left the editor targeting opposite brackets. Generated Air75 TypeScript matches the tip byte for byte.
- Adapted the [layout regressions](https://github.com/apelleti/nupsi/blob/bd152252bb900c1fbb2e78bd9bab4af65d9e1534/packages/web/test/layouts.test.ts) to Air75. The local Vitest configuration already resolves core sources. Reviewed the [copy tests](https://github.com/apelleti/nupsi/blob/bd152252bb900c1fbb2e78bd9bab4af65d9e1534/packages/web/test/copyMode.test.ts) for positional differences, raw and hidden entries. Excluded `1e90d50` cross-mode copying, its follow-ups and Halo75 changes. Copying another mode and expanding model support need separate review.
- No merge or cherry-pick. Retained GPL-3.0-or-later and existing notices and credits for Antoine Pelletier, Nupsi, Mohamed Gaber, Nudelta and contributors.

## Profile migration

In [Nupsi 609d7c2](https://github.com/apelleti/nupsi/tree/609d7c22ee71985e6f13b5673b7dd8d29a80a314), the editor's `[` key carried `rbracket` and its index table mapped `rbracket` to 68. The two reversals cancelled for physical selection. Save used the editor ID and device export inverted the same table. Both could therefore emit `rbracket` for the left key. A handwritten file or a corrected build may use literal names. Neither a filename, `model`, `version`, the presence of Mac arrows nor a particular output establishes intent.

**Open** first validates both sections. If either contains an unmarked physical bracket ID, the draft stays unchanged pending a choice. A cancelled choice, invalid import or selection from an expired connection cannot replace the draft.

| Choice | Meaning of `keys: {rbracket: esc}` | Top-level YAML field for an explicit offline choice |
|---|---|---|
| **Old Nupsi** | Escape on the physical `[` at 68 | `air75BracketIds: nupsi-legacy` |
| **Literal IDs** | Escape on the physical `]` at 159 | `air75BracketIds: literal` |
| **Cancel** | Keep the current draft | Keep the original untouched while investigating |

The choice covers both `keys` and `mackeys`. Legacy conversion exchanges the two **input names** simultaneously, including one-sided assignments. It preserves raw values, named outputs and modifier lists. For example, an old `rbracket: {key: lbracket, modifiers: [shift]}` becomes `lbracket: {key: lbracket, modifiers: [shift]}`. A bracket used only as an output never requires migration.

Keep the original. Review both modes and **Save** a separate file. Save and **Export remaps** mark files containing bracket inputs with `air75BracketIds: literal` so reopening never swaps them again. Old readers can ignore the marker and target opposite keys. For mixed files, cancel, check each assignment independently and convert only known old input IDs in a copy before marking it literal. Omitted Mac arrows or unsaved overrides cannot be recovered from sparse YAML.

The editor normalizes both sections for editing, but tracks explicitly empty imported maps separately. **Save** emits a section only if it has entries or was explicitly empty in the imported YAML. Null and omitted sections are both absent in the saved draft; removing an ordinary last assignment does not create a replacement request. Presets preserve this distinction. Reopening reads the saved document's structure anew. **Export remaps** still reads the two device maps and emits both partial sections; do not treat that output as a restore file. Merge and replacement both reject any actual change to the protected Fn word in the compared modes. A matching raw Fn is a no-op and remains round-trippable in a draft. A targeted replacement does not compare the other mode's Fn value. Clicking Fn in the editor opens only a read-only hint. Repeated clicks and imported Fn values never enable editing; saving still preserves the raw value unchanged.

For hardware-free conversion, the [core API](../../packages/core/src/yamlConfig.ts) accepts the same explicit convention. This example assumes a confirmed old Air75 export.

```ts
import { AIR75, parseYamlProfile, serializeAir75Profile } from "@nuphy-legacy/core";

const profile = parseYamlProfile(AIR75, originalText, {
    air75BracketIds: "nupsi-legacy",
});
const migratedText = serializeAir75Profile(profile);
```

An unmarked ambiguous import raises `AmbiguousBracketsError` without a choice. Unknown and conflicting conventions fail. The editor and offline builder share a normalized validation path. Shorthand, named chords, unsigned raw words, empty documents, missing or null sections, aliases, metadata-bearing profiles and [example.yml](../../example.yml) remain supported. Save exports remaps, without preserving comments or arbitrary metadata. Raw words combined with a named key or nonempty modifier list are rejected to avoid conflicting instructions. Physical IDs, keycodes and modifier names must be own dictionary entries. Inherited names, unsupported names and non-string modifier elements fail before replacing the draft.

## Verification and snapshot integrity

macOS 26.6.2 arm64 · Node.js 22.14.0 · pnpm 12.29.0 · Vitest 3.2.7 · Vite 6.4.3. Simulated DOM and WebHID only. No real browser, physical keyboard or firmware tested.

| Check | Result |
|---|---|
| Frozen offline install and regeneration | Passed. No dependency or lockfile changes. |
| `pnpm test` | **193 passed in 12 files**, including [profiles](../../packages/core/test/profiles.test.ts), [layouts](../../packages/web/test/layouts.test.ts), [editor callbacks](../../packages/web/test/appSafety.test.ts), [snapshot cases](../../packages/core/test/snapshot.test.ts) and all [read-only safeguards](../../packages/web/test/readOnly.test.ts). |
| `pnpm lint` | Prettier, core compilation and web TypeScript checks passed. |
| Additional checks | Strict no-emit TypeScript check of the four changed test files, `node --check` on all three changed JS files and `git diff --check` passed. |
| `pnpm build` | Core and production web build passed. |
| Independent historical replay | Loaded the original `609d7c2` encoder, decoder and generated dictionaries in memory. Tested 1,296 synthetic pairs using six values at each of the four bracket positions across modes. Each old export, legacy conversion, canonical save and reopen reproduced both complete input maps with other slots at defaults. |

The [Task 04](task-04.md) codec and format are untouched. Independent parsing of the two fixtures and the regression suite reproduced the [Task 04F](task-04f.md) SHA-256 digest `f2b09acb77bf777a06ce902e6f6321ae5312e8ed2bb73ff893da0e25ca299eee` and **both 1,024-byte payloads exactly**. Additional tests vary bracket, arrow, scissors and unnamed words before profile decoding. The snapshot text and reconstructed bytes remain identical. Embedded snapshot rejection from [Task 04F2](task-04f2.md) remains covered.

## Limits and next task

- Each sparse mode names 100 of 256 slots. Rebuilding YAML starts from defaults, including for an omitted section. The 16 Ctrl, Shift, Alt and Meta subsets round-trip on representative ordinary keys. Special keycodes can overlap modifier bits. Firmware behavior, GET identity, freshness and physical recovery remain unverified.
- Write and lighting Apply remain disabled without send handlers. The bridge rejects configuration calls and the adapter retains its two-request allowlist. No physical HID access, RGB experiment, firmware operation, reset, upstream change, commit or push occurred.
- **Recommended next task** — review these changes, then implement an offline per-mode diff against a validated snapshot. Keep merge and replacement explicit, preserve unnamed slots and untouched modes, and support individual reset and undo. Keep physical writes gated by the [hardware policy](../HARDWARE_VALIDATION.md).
