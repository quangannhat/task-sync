import * as Sentry from "@sentry/effect/server";
import { Effect, Layer, Runtime } from "effect";

// Sentry.layer only calls init; without a flush, a short-lived process exits with spans still buffered.
const flushOnClose = Layer.effectDiscard(
    Effect.addFinalizer(() => Effect.promise(() => Sentry.flush(2000))),
);

// Options come from the environment (SENTRY_DSN, SENTRY_SPOTLIGHT, SENTRY_TRACES_SAMPLE_RATE),
// so `sentry local run` can point it at the local server. With none set, nothing is sent.
// layerExternalSpan continues a trace started in another process (e.g. a traceparent header),
// so a client call and the server's handling of it land in one trace.
export const TelemetryLive = Layer.mergeAll(
    Sentry.layer({}),
    Sentry.layerTracer,
    Sentry.layerExternalSpan,
    Sentry.layerLogger,
    flushOnClose,
);

// runMain calls process.exit on a non-zero code, which cuts off Spotlight sends that
// Sentry.flush does not wait for: a failing run would record nothing. Set the exit code and
// let Node exit once pending sends finish; the unref'd timer only forces it if something
// else keeps the process alive. Use as `NodeRuntime.runMain(program, { teardown })`.
export const teardown: Runtime.Teardown = (exit, onExit) =>
    Runtime.defaultTeardown(exit, (code) => {
        process.exitCode = code;
        setTimeout(() => onExit(code), 2000).unref();
    });
