import { assert, it } from "@effect/vitest";
import { Effect, Logger, Schema } from "effect";

import { ParseError } from "../src/dsl/grammar.ts";
import { parseDSL, parseLine } from "../src/dsl/parser.ts";

it.effect("preserves the specific unknown-command message", () =>
    Effect.gen(function* () {
        const error = yield* parseDSL("project mits11\n\nunknown x").pipe(
            Effect.flip,
        );
        assert.ok(error instanceof ParseError);
        assert.strictEqual(error.line, 3);
        assert.ok(
            error.message.includes('Unknown command "unknown" on line 3'),
        );
        assert.ok(Schema.isSchemaError(error.cause));
    }),
);

it.effect("preserves the specific invalid-arguments message", () =>
    Effect.gen(function* () {
        const error = yield* parseDSL(
            "project mits11\nexpect active -> done,",
        ).pipe(Effect.flip);
        assert.ok(error instanceof ParseError);
        assert.strictEqual(error.line, 2);
        assert.ok(error.message.includes("Invalid arguments on line 2"));
        assert.ok(Schema.isSchemaError(error.cause));
    }),
);

it.effect("locates the first failure through nested schema issues", () =>
    Effect.gen(function* () {
        const error = yield* parseDSL(
            "project mits11\n\nunknown x\nexpect active -> done,",
        ).pipe(Effect.flip);
        assert.ok(error instanceof ParseError);
        assert.strictEqual(error.line, 3);
        assert.ok(error.message.includes('Unknown command "unknown"'));
        assert.ok(Schema.isSchemaError(error.cause));
    }),
);

it.effect("rejects a second expectation arrow", () =>
    Effect.gen(function* () {
        for (const text of [
            "expect active -> done -> x",
            "expect active -> done, in review -> x",
        ]) {
            const error = yield* parseLine({ number: 7, text }).pipe(
                Effect.flip,
            );
            assert.ok(error instanceof ParseError);
            assert.strictEqual(error.line, 7);
            assert.ok(Schema.isSchemaError(error.cause));
        }

        const error = yield* parseDSL(
            "project mits11\nexpect active -> done -> x",
        ).pipe(Effect.flip);
        assert.ok(error instanceof ParseError);
        assert.strictEqual(error.line, 2);
        assert.ok(Schema.isSchemaError(error.cause));
    }),
);

it.effect("does not log parsed lines", () =>
    Effect.gen(function* () {
        let logCount = 0;
        const logger = Logger.make<unknown, void>(() => {
            logCount += 1;
        });

        yield* parseDSL("project mits11").pipe(Effect.withLogger(logger));
        assert.strictEqual(logCount, 0);
    }),
);
