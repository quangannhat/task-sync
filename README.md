# Effect agent template

Agent instructions and checks for a project that uses Effect v4.

| File                     | Merge into the project                                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AGENTS.md`              | Add both sections. `## Learning more about Effect` is the block from Effect's [`effect-ts` skill](https://github.com/Effect-TS/skills/blob/main/skills/effect-ts/SKILL.md).                                              |
| `tsconfig.json`          | Add `$schema`, the options and the `plugins` entry to the existing `compilerOptions`. TypeScript 7 loads no `@types` package unless `types` names it; `.ts` import paths need `allowImportingTsExtensions` and `noEmit`. |
| `package.json`           | Add `"type": "module"`, the scripts and the dependencies. Replace an existing `typecheck`.                                                                                                                               |
| `oxlint.config.ts`       | Copy as is.                                                                                                                                                                                                              |
| `.prettierrc.json`       | Prettier uses four-space indentation and semicolons.                                                                                                                                                                     |
| `src/telemetry.ts`       | Copy; provide `TelemetryLive` at the program edge and pass `teardown` to `runMain`.                                                                                                                                      |
| `test/telemetry.test.ts` | Copy; an example `it.effect` test, and `vitest run` fails with no test files.                                                                                                                                            |
| `.gitignore`             | Add missing lines.                                                                                                                                                                                                       |

## Requirements

- Node `^22.18.0 || >=24` and `"type": "module"`: oxlint loads `oxlint.config.ts` natively.
- `effect` 4.x installed: `node_modules/effect/AGENTS.md` ships with it.
- TypeScript 7 (`typescript@7.0.2`), the version `@effect/tsgo@0.76.2` supports.
- `@effect/vitest` on the same version as `effect`.

## Checks

| Script         | Tool                                                                              | Notes                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `typecheck`    | [`@effect/tsgo`](https://github.com/Effect-TS/tsgo) (`effect-tsgo tsc`)           | TypeScript errors and Effect diagnostics in one pass. Runs the patched compiler it ships; `node_modules` is untouched. |
| `lint`         | [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config)        | Type-aware rules need `tsrs`. `import/no-namespace` is off for Effect imports.                                         |
| `format:check` | [Prettier](https://prettier.io/)                                                  | Four-space indentation and semicolons. `npm run format` fixes.                                                         |
| `test`         | [`@effect/vitest`](https://github.com/Effect-TS/effect/tree/main/packages/vitest) | `it.effect` runs a test as an Effect.                                                                                  |
| `check`        | all four                                                                          | Run before calling a change done.                                                                                      |

Editor: use `effect-tsgo` as the only TypeScript language server, not alongside `tsgo` (duplicate diagnostics).

## Local Sentry

`npm run debug -- <command>` runs the command under [Sentry Local](https://local.sentry.dev/) (`sentry local run`). It sets `SENTRY_SPOTLIGHT` and `SENTRY_TRACES_SAMPLE_RATE=1`; spans and logs land in the session `app`, readable after the process exits. Add `--open` to the script for the web viewer.

## Caveats

- `@sentry/effect` is alpha. `Sentry.layer` does not flush on shutdown; `src/telemetry.ts` adds the flush.
- `runMain` calls `process.exit` on failure, before sends to Sentry Local finish. `teardown` in `src/telemetry.ts` lets them finish (at most 2 s).
- `@cloudflare/oxlint-config` is 0.x (0.2.0, first published 2026-11-20); `^0.2.0` will not pick up 0.3. Review its changelog before bumping.
- `tsrs` is a pre-release (7.1.0-rc). Pin exactly if a new rc breaks lint.
- Adopting the preset in an existing project: follow its migration skill, `node_modules/@cloudflare/oxlint-config/skills/migrate-oxlint-config/SKILL.md` (turn failing rules off, then enable one per commit).
- `@effect/tsgo` and `typescript` are pinned exactly: each tsgo release lists the TypeScript versions it supports. Upgrade them together, checking the table at the top of `node_modules/@effect/tsgo/README.md`.
- TypeScript 5 projects: use [`@effect/language-service`](https://github.com/Effect-TS/language-service) instead; tsgo needs TypeScript 7.
