import { assert, it } from "@effect/vitest";
import { Effect } from "effect";

import { TelemetryLive } from "../src/telemetry.ts";

it.effect("runs traced code without a Sentry destination configured", () =>
    Effect.gen(function* () {
        const result = yield* Effect.succeed(1).pipe(
            Effect.withSpan("Telemetry.test"),
        );

        assert.strictEqual(result, 1);
    }).pipe(Effect.provide(TelemetryLive)),
);
