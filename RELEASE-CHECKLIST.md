# Release readiness

**Preparation only.** The read-only build is a candidate for review. No channel is enabled by this checklist.

## Completed locally

- [x] Frozen install with Node 22.14.0 and pnpm 12.29.0, automated tests, lint including type checks and both production builds.
- [x] Validate workflow syntax and output separation. Public Apply is disabled and private controls are absent in the emulated public editor.
- [x] Review English and Russian onboarding, guide, editor, error guidance, USB prerequisites and private RGB labeling.
- [x] Check GPL declarations, upstream credits and generated YAML, Nunito and Vite notices. No dependency change.
- [x] Review changed paths and screenshots for identifiers, personal files, generated applications and hardware-sensitive changes.

## Release blockers

- [ ] A distributable public package with matching source, checksums and working notice links must be assembled and verified for the exact approved release revision. Raw Vite output carries development notices. This review archive is for source review.
- [ ] For hosted distribution, verify the final HTTPS origin, subpath, direct guide links, source download and static assets before announcing a URL. No authorized live site was available for this check.
- [ ] Public hardware writes remain blocked. The limited private evidence does not establish general compatibility or physical recovery. This restriction does not prevent a read-only release.

## Pending owner decisions

- [ ] Choose version, scope, host or downloadable archive and release timing. Approve the project name, compatibility wording, notices and source delivery.
- [ ] Review the first GitHub-hosted CI result after an authorized push or PR. The badge has no verified hosted result yet.
- [ ] Keep the experimental hardware build local unless separately authorized. Decide whether the missing 15B audit artifact should be obtained for the evidence archive.

## Known limitations

- WebHID requires a compatible desktop browser, user permission, a secure context and wired USB. Windows and Linux physical support is unverified. A Mac/Windows layout selector does not identify the host OS.
- A refused chooser, ambiguous device, unsupported descriptor or incomplete read can block editing. Inspect connection details. Never bypass OS or browser protections.
- [L1](docs/KNOWN_ISSUES.md) affects legacy receipt display. Storage loss can remove history. Matching bytes cannot prove device freshness, LED appearance, permanence or recovery. On uncertainty stop and retain evidence.
- [15A](docs/reports/AUDIT-15A.md) remains CONDITIONAL PASS with subsequent owner acceptance. 15B has owner acceptance and an owner-reported PASS without a separate report.

## Optional improvements after release

- Expand screen-reader and browser coverage, review translated copy with native speakers and automate link checks.
- Consider signed provenance and independent rebuilds on a second OS.
