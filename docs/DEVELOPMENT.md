# Development and continuous integration

Use [Node from .nvmrc](../.nvmrc) and the [packageManager pin](../package.json). In the repository root with that Node version, the local equivalent of [CI](../.github/workflows/ci.yml) is

```sh
npm install --global "$(node -p 'require("./package.json").packageManager')"
pnpm install --frozen-lockfile
pnpm test
pnpm lint
pnpm build
pnpm build:private
node scripts/check-editions.mjs
```

Skip the first line if the pinned pnpm is already installed. Lint runs Prettier and `pnpm typecheck`, including core compilation, web TypeScript and the diagnostic project. The JavaScript UI relies on tests and Vite build checks. Vitest uses synthetic devices. No USB access is needed.

One Ubuntu job runs on main pushes and pull requests. It reads repository contents without retaining checkout credentials. No deployment, artifact upload or publishing step runs. The private build stays on the runner. The [output check](../scripts/check-editions.mjs) compares entry files, private UI and storage markers and HID send sites in emitted JavaScript. Public reads need one selector send site. Treat new sites or changed bundler output as review triggers. This smoke check complements the bridge and adapter tests and cannot prove arbitrary code safe.

For local use serve only `packages/web/dist` as described in the [quick start](../README.md). The separate private Vite configuration produces `packages/web/dist-private` for controlled local use. Never combine these directories or serve the repository root. Use a clean source selection for [packaging with corresponding source](LOCAL_PREVIEW.md#package-a-selected-source-tree-for-local-handoff). Keep personal backups, receipts and generated output outside that selection. The [release checklist](../RELEASE-CHECKLIST.md) applies before distribution.
