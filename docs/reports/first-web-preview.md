# First web preview · local RC1 handoff

2026-12-18 (UTC+7) · **Local read-only candidate; not published.**

## Candidate

- Base Git commit: `449fa01`. RC1 includes selected local release-preparation edits beyond that base.
- Exact RC1 source archive SHA-256: `c3692d337a58ff82a75fe9453af27963506f775427f9e111c75af5308819b1c3`. This identifies the corresponding source archive, not a Git commit, snapshot or firmware revision.
- The packaged site includes the matching source archive and checksum, build information, GPL notice and shipped third-party notices. See [local build and packaging](../LOCAL_PREVIEW.md). This handoff is a separate record, not part of the frozen RC1 archive.

## Compatibility and evidence

| Surface | Tested evidence | Limit |
|---|---|---|
| Local RC1 physical read and export | **Owner-reported pass, December 18 (UTC+7).** The owner confirmed connecting one Air75 V1 by USB and downloading the JSON via **Export snapshot** in the new RC1 build. | One device and one setup. Exact browser/OS versions and firmware were not recorded. This does not independently verify the response mode, freshness or physical state. No settings were written. |
| Offline check of that file | The owner's screenshot showed that the localized **Check snapshot** accepted the file and its payload reconstruction. The app reported that device state was not checked and nothing was applied. | The screenshot establishes local file acceptance only. The separate owner confirmation, not the screenshot, establishes that the file had just been exported over USB from RC1. |
| RC1 with simulated Air75 V1 | 287 tests, lint/typecheck and production build passed on the exact selected source. In Yandex Browser on macOS, the production smoke covered simulated connection and export of both 256-word maps, local editing including protected Fn, YAML save/reopen and offline comparison. | Simulated WebHID is not evidence of physical compatibility. No device writes, RGB, firmware access or restore. |
| RC1 without WebHID | Independent production smoke in Yandex Browser: the local guide opened, a synthetic snapshot passed review and a synthetic YAML produced the expected one-row merge. No external requests were observed. | Local smoke only; not a hosted HTTPS check or evidence of physical compatibility. |
| Physical USB capture, earlier build | The owner reported that wired Air75 V1 connected and downloaded a JSON snapshot that passed offline verification on `e2a8abc`, using macOS and Chrome. See [hardware evidence](../HARDWARE_VALIDATION.md). | Separate older build. Exact browser/OS builds and firmware unknown; no response mode identity or freshness proof. |
| Other hosts, browsers, devices or connection modes | The first-preview target is wired Air75 V1 and desktop Chromium with WebHID on localhost or HTTPS. Offline guide, file check and comparisons do not require WebHID or a connected device. | Other host/browser combinations are unverified. No wireless, other model, desktop packaging or firmware compatibility claimed. |

## Release gates

- **Local physical read gate passed by owner:** USB connection, new snapshot export and offline acceptance on RC1. No repeat is required for this local gate. The connected editing and comparison flow remains covered with simulated Air75 hardware.
- **Hosted HTTPS smoke pending:** After separate approval and deployment to the intended HTTPS origin, verify the same artifact and its source archive/checksum and notices, and test offline features without WebHID there. Scope compatibility claims to observed results only. Stage, commit, push or publish only when separately approved.
- **Out of scope:** Keyboard writes, device restore, RGB controls and firmware operations remain disabled. They are not prerequisites for a read-only release.
