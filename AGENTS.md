# Agent notes

## Learning more about Effect

This repository uses the Effect Typescript library.

Before writing any Effect code, first read `node_modules/effect/AGENTS.md`
**completely**, and follow the links in the file when required.

If you need to learn more about particular Effect apis and concepts that the
guide doesn't cover, search through the source code in `node_modules/effect/src`.

Before hand-writing a common capability (CLI parsing, SQL, config, validation,
file or process I/O), search `node_modules/effect/src` for an existing module
and use it if it fits. Read configuration with `Config`, not `process.env`.
Decode external data with `Schema`. If you still write your own, say what you
searched and why it did not fit.

## Tracing

Spans are how you debug this code. Add them as you write it, not after a bug.

- Define every function that returns an `Effect` with `Effect.fn("Module.name")`; only hot paths use `Effect.fnUntraced`. Use `Effect.withSpan` for a pipeline that is not a function.
- Record the inputs you would want when it fails: `Effect.annotateCurrentSpan({ orderId, attempt })`. Never secrets.
- Log decisions with `Effect.log`; logs attach to the current span.
- When you map an error to a domain error, keep the original: a `cause: Schema.Defect()` field, or `Effect.logError` before mapping. Otherwise the trace shows only the new message.
- Provide `TelemetryLive` (`src/telemetry.ts`) at the program edge, and run with `NodeRuntime.runMain(program, { teardown })` so a failing run still sends its spans.

To debug, run the program under local Sentry, then read what it recorded:

| Step                          | Command                                                                |
| ----------------------------- | ---------------------------------------------------------------------- |
| Run                           | `npm run debug -- <command>`, e.g. `npm run debug -- node src/main.ts` |
| List traces and logs          | `npx sentry local event list app --json`                               |
| Span tree, attributes, status | `npx sentry local event view app <eventId> --json`                     |
| Clear before the next run     | `npx sentry local session reset app`                                   |

## Verify

Every change to behavior comes with a test: `it.effect` from `@effect/vitest`, in `test/`.

Run `npm run check` before calling a change done. It runs:

| Command                | Catches                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm run typecheck`    | TypeScript errors and Effect diagnostics: floating Effects, untagged errors, missing `return yield*` |
| `npm run lint`         | oxlint: floating Promises, unsafe `any`, unused code                                                 |
| `npm run format:check` | Prettier formatting; fix with `npm run format`                                                       |
| `npm run test`         | Behavior regressions: the `it.effect` tests in `test/`                                               |

- Fix the finding. Disable a rule only with a comment that says why.
