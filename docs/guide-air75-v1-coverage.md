# Air75 V1 quick guide: coverage and provenance

This is the audit index for the **original Air75**, not Air75 V2, V3 or HE. The two locales in `packages/web/src/air75GuideData.js` are independent paraphrases of the same evidence. The entries are read-only reference information, not commands implemented or verified on a physical keyboard.

**Primary source:** NuPhy, [Air75 Quick Guide (PDF)](https://cdn.shopify.com/s/files/1/0268/7297/1373/files/NuPhy_Air75_Quick_Guide.pdf?v=1701332157), supplied with Task 08. SHA-256: `585d008a19c9e641dcc2aeaf1f5ea39c120f0eb5ccbad1523322b31136d2ddf8`. The single illustrated sheet was read visually at enlargement, including the legends, keycaps, small English labels and footnotes. The original PDF and its artwork are not bundled. Coverage and locale checks here are content checks, not hardware, build or browser tests.

## Action map

Each row identifies the card and the specific action or signal in both Russian and English. Multiple rows can point to one card where the result depends on press length, arrow direction or indicator color. The three-position connection switch is separate from the two-position system switch. Left, middle and right below follow the printed diagram.

<!-- prettier-ignore -->
| PDF | Stable card ID | Control or signal | Conditions, result, and limits | RU / EN |
| --- | --- | --- | --- | --- |
| 1 | `system-mode` | System switch, left / right | Left: Windows. Right: Mac. A physical selector, not the editor’s map selector. | Both |
| 2 | `power-off` | Connection switch, left | Power off. | Both |
| 2 | `wired` | Connection switch, middle | Wired communication requires a USB data cable, not a power-only cable. | Both |
| 2 | `wireless` | Connection switch, right | Permits wireless connections; select the desired channel separately. | Both |
| 3 | `bluetooth` | Fn + 1, Fn + 2, Fn + 3; tap | Wireless mode. Select Bluetooth slot 1, 2, or 3 respectively. | Both |
| 3 | `bluetooth` | Same combination; hold 3 s | Enter pairing for the selected channel. The manufacturer's Air75 3.0 and Air75 5.0 labels refer to Bluetooth 3.0 and 5.0 respectively. | Both |
| 3 | `receiver` | Fn + 4; tap | Wireless mode: plug the 2.4 GHz receiver into the computer **first**; a short press selects this link. The section also gives a generic 3-second hold for pairing, not a separate receiver repair process. | Both |
| 4 | `backlight-effect` | Fn + ← | Next main key-light effect. | Both |
| 4 | `backlight-color` | Fn + → | Next main key-light color. | Both |
| 4 | `backlight-brightness` | Fn + ↑ / Fn + ↓ | Main key-light brightness: up increases, down decreases. | Both |
| 5 | `sidelight-effect` | Fn + ? + ← | Switches the sidelight effect. The drawn key carries both ? and /; no Shift appears. | Both |
| 5 | `sidelight-color` | Fn + ? + → | Changes sidelight color, not the color under the keys. | Both |
| 5 | `sidelight-brightness` | Fn + ? + ↑ / Fn + ? + ↓ | Sidelight brightness: up increases, down decreases. | Both |
| 6 | `battery-check` | Fn + &#124; | Brief charge-level display on the right. The printed chord is duplicated for disabling persistent indication. See note A. | Both |
| 6 | `battery-indicator` | Fn + ] | Always-on battery indication enabled. The cap shows } and ]; the action line says ]. | Both |
| 6 | `battery-indicator-off` | Fn + &#124; | Always-on indication disabled according to the action line. Same printed chord as the momentary check. See note A. | Both |
| 7 | `screenshot` | ✂ alone | Mac, selected area. The scissors key is immediately right of F12 on the original layout. See note B. | Both |
| 7 | `screenshot-mac-full` | Fn + ✂ | Mac, full screen. | Both |
| 7 | `screenshot-win` | ✂ alone | Windows, full screen; Fn is not specified. | Both |
| 7 + footnote | `assistant` | Assistant icon key, between ✂ and Del | Mac/Siri: original System Preferences → Siri setup, Fn + Space shortcut. This describes host setup, not pressing the key with Fn. | Both |
| 7 + footnote | `assistant` | Same icon key | Windows/Cortana: original Start → Settings → Cortana setup, Win + C shortcut. Today's OS may differ. See note B. | Both |
| 8 | `sleep-off` | Fn + Tab + S | Disables sleep; pink confirmation marked 2. No hold time stated. | Both |
| 8 | `sleep-on` | Fn + Tab + W | Enables sleep; green confirmation marked 2. No hold time stated. | Both |
| 9 | `factory-reset` | Fn + Tab + R | Restores factory settings; explicit warning of possible loss, risk `destructive`. No hold time specified; not an invitation to test a reset. | Both |
| Diagram, left LED | `indicator-left` | Turquoise / yellow / blue / green | Caps Lock / wired connection / Bluetooth / 2.4 GHz respectively; different from the charge legend on the right. | Both |
| Diagram, right LED | `indicator-right` | Red / orange / green | Charge: below 20% / 20–80% inclusive / above 80%. | Both |
| Diagram, right LED | `indicator-right` | Blue marked 1 / pink marked 1 | Windows signal / Mac signal respectively. See note C concerning signal counts. | Both |

## Limits and notation

- **A. Battery ambiguity (§6):** enlarged English action labels show the **same vertical bar** in the first and third lines. The diagram depicts a key with a vertical bar above a backslash and another with a right brace above a right square bracket; only the middle action is labeled `Fn + ]`. Neither a separate Shift modifier nor a short/long distinction for the two identical labels is supplied. Both cards show the overlap; the actual distinction cannot be established from this sheet. No firmware behavior was inferred or tested.
- **B. Host-dependent functions (§7):** the printed scissors key and the separate assistant icon are not the same control. The diagram locates both without assuming a localized key name. Capture outcomes are the original guide's mappings, not a guarantee about a particular OS version, key remap, clipboard, file destination or assistant availability.
- **C. Indicators (diagram and §8):** colors are read from the illustrated swatches. The diagram numbers the system confirmation swatches **1** and the sleep confirmation swatches **2**; the cards express these as one or two flashes. The sheet specifies no pulse durations, sleep timeout or explicit side for the sleep confirmation. Color names and outcomes are given in text, not inferred from a standalone color alone.

## Search acceptance examples

<!-- prettier-ignore -->
| Query (case-insensitive, both locales indexed) | Expected IDs (relevant hits, not a strict total count) |
| --- | --- |
| сон, sleep | `sleep-off`, `sleep-on` |
| заряд, батарея, battery | `battery-check`, `battery-indicator`, `battery-indicator-off`; charge controls precede incidental matches |
| боковая подсветка, sidelight | `sidelight-effect`, `sidelight-color`, `sidelight-brightness` |
| скриншот, screenshot | `screenshot`, `screenshot-mac-full`, `screenshot-win` |
| сброс, reset | `factory-reset` (with visible destructive warning) |
| яркость | `backlight-brightness`, `sidelight-brightness` |
| блютуз | `bluetooth` |
| Fn+4, Fn + 4 | `receiver` |
| xyz-no-such-chord-742 | No matches |
