# Distribution strategy

**Recommendation:** start with a versioned, read-only web bundle and matching source. Keep hardware-enabled builds under separate local review. No release, domain or deployment is configured here.

| Channel | Benefit | Cost and required decision |
|---|---|---|
| GitHub Release with public ZIP | Stable download, checksums and offline guide. No hosting dependency for guide reading. | Owner selects a reviewed commit and version. Users need a loopback server for the app. Include source, licenses and startup instructions. Do not attach private builds, backups or receipts. |
| GitHub Pages | Static hosting with HTTPS. Relative Vite assets fit a project subpath. | Owner must approve Pages and a separate deployment process. Verify the actual project path, directory indexes and source archive availability. Never serve a checkout or the private output. |
| Other static HTTPS host | Control over headers, caching and domain. | Owner manages hosting, logs and access. Review integrations and disable unintended automatic publishing. Existing Vercel settings only describe a build. |
| Private local beta | Preserves the accepted wired Air75 V1 workflow and local origin. | Restrict distribution and review separately. Public source includes private build code. Build separation limits shipped capabilities and provides no source confidentiality. |

## Public handoff

1. Obtain approval for the revision and version. Keep the [readiness checklist](RELEASE-CHECKLIST.md) with the review. Verify CI and the [edition check](scripts/check-editions.mjs).
2. Follow the [selected-source procedure](docs/LOCAL_PREVIEW.md#package-a-selected-source-tree-for-local-handoff) from a clean tree. Include corresponding GPL source, license notices and SHA-256. Inspect the output file list again. Keep the private launcher and compiled private app out of the public site.
3. For portable downloads leave `NUPHY_PUBLIC_BASE_URL` unset. For hosting supply the approved HTTPS base including any project path. Check both language routes, canonical links, sitemap, fonts, offline guide and notice downloads under that base. Use synthetic devices for smoke checks. A static app requires no account or backend, though the host may retain request logs.
4. Only after separate approval distribute the chosen package. Retain the previous version for site replacement. Reverting site files does not revert keyboard settings.

The standalone private launcher packages both editions for local use. It is unsuitable as a public release asset. Do not widen model support, lower safeguards or infer present state from an old receipt.
