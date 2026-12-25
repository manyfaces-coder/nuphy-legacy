# Documentation

[English quick start](../README.md) · [Начало работы](../README.ru.md)

## Using the app

- [Detailed reference](REFERENCE.md) · [Подробная справка](REFERENCE.ru.md) — offline guide, USB requirements, file types, editing, older bracket mappings and private beta instructions. Version-numbered tools and packages are historical references. They are separate from a normal web build.
- [Product screenshots](SCREENSHOTS.md) · [Guide coverage](guide-air75-v1-coverage.md) · [Local walkthrough](LOCAL_PREVIEW.md).

## Development and distribution

[Development and CI](DEVELOPMENT.md) · [Architecture](ARCHITECTURE.md) · [Contributor instructions](../AGENTS.md) · [Roadmap](ROADMAP.md) · [Readiness checklist](../RELEASE-CHECKLIST.md) · [Distribution options](../RELEASE-STRATEGY.md)

## Hardware safety and validation

Start with [hardware policy and observations](HARDWARE_VALIDATION.md) and [known limitations](KNOWN_ISSUES.md). The public edition stays read-only. Historical test approvals do not authorize new trials. [Upstream validation](../VALIDATION.md) describes another build.

## Project contributions

[Nupsi](https://github.com/apelleti/nupsi) supplied the TypeScript codecs, device layer, keymap resources and browser editor foundation. [Nudelta](https://github.com/donn/nudelta) informed the earlier protocol work and provided a native HID reference. See the [revision-pinned audit](reports/task-02.md) for provenance and outstanding hardware questions.

| NuPhy Legacy work | Evidence |
|---|---|
| Air75 V1 key positions, Mac arrows, bracket migration and preservation of unnamed slots | [Layout corrections](reports/task-05.md) · [Full snapshots](reports/task-04.md) |
| English/Russian workspace, searchable offline guide, local draft and profile comparison | [Guide coverage](guide-air75-v1-coverage.md) · [Editor walkthrough](LOCAL_PREVIEW.md) |
| Validated backups, controlled one-mode edits and restoration, separate build entry points | [Transaction simulator](reports/task-06.md) · [Private policy](HARDWARE_VALIDATION.md#task-13-private-local-build) |
| Connection diagnostics, lighting research and restricted Static configuration | [RGB analysis](reports/task-07.md) · [Connection evidence](reports/task-14f8.md) · [Owner observations](HARDWARE_VALIDATION.md#task-14f14d) |
| Emulated failures, single-use confirmation, receipt checkpoints and recovery after restart | [15A audit](reports/AUDIT-15A.md) · [15A acceptance](HARDWARE_VALIDATION.md#task-15a) · [15B scope](HARDWARE_VALIDATION.md#task-15b) |

## Historical reports and audits

[All reports](reports/) include the [foundation](reports/task-03.md), [first preview](reports/first-web-preview.md), [earlier RGB work](reports/task-14.md) and [15A independent report](reports/AUDIT-15A.md). Read each in its original scope. The 15A verdict remains **CONDITIONAL PASS**. The owner later fulfilled the physical conditions. The [independent 15B audit](reports/AUDIT-15B.md) records PASS for the presentation increment, subsequently accepted by the owner. L1 remains open.

The [Task 17 audit](reports/AUDIT-17.md) records PASS for committing the reviewed Task 16 changes and CONDITIONAL PASS for release readiness. The implementation agent reported 630 passing tests in 28 files. Task 17 reviewed that log. Its independent checks included lint, builds and comparison with the 15B outputs. See the [technical report](reports/AUDIT-17-TECHNICAL.md) and [product report](reports/AUDIT-17-PRODUCT.md).
