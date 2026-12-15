import { assert, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { ParseError } from "../src/dsl/grammar.ts";
import { parseDSL, parseLine } from "../src/dsl/parser.ts";

it.effect("parses each line into an instruction in order", () =>
    Effect.gen(function* () {
        const instructions = yield* parseDSL("project mits11\nstatus todo");
        assert.deepStrictEqual(instructions, [
            { command: "project", arguments: { key: "mits11" } },
            { command: "status", arguments: { key: "todo" } },
        ]);
    }),
);

it.effect("drops blank lines but reports the original line on failure", () =>
    Effect.gen(function* () {
        const error = yield* parseDSL(
            "project mits11\n\n   \nunknown x\n",
        ).pipe(Effect.flip);
        assert.ok(error instanceof ParseError);
        assert.strictEqual(error.line, 4);
        assert.ok(error.cause);
    }),
);

it.effect("preserves schema errors for invalid arguments on later lines", () =>
    Effect.gen(function* () {
        const error = yield* parseDSL(
            "project mits11\n\nexpect active -> done,\nstatus todo",
        ).pipe(Effect.flip);
        assert.ok(error instanceof ParseError);
        assert.strictEqual(error.line, 3);
        assert.ok(Schema.isSchemaError(error.cause));
    }),
);

it.effect("trims lines and handles Windows line endings", () =>
    Effect.gen(function* () {
        const instructions = yield* parseDSL(
            "  project mits11  \r\n  status todo  \r\n",
        );
        assert.deepStrictEqual(instructions, [
            { command: "project", arguments: { key: "mits11" } },
            { command: "status", arguments: { key: "todo" } },
        ]);
    }),
);

it.effect("returns no instructions for empty input", () =>
    Effect.gen(function* () {
        assert.deepStrictEqual(yield* parseDSL(""), []);
    }),
);

it.effect("parses the expectation example", () =>
    Effect.gen(function* () {
        const instructions = yield* parseDSL(`
project mits11
expect completed -> done
expect * -> todo
`);
        assert.deepStrictEqual(instructions, [
            { command: "project", arguments: { key: "mits11" } },
            {
                command: "expect",
                arguments: { source: "completed", expected: ["done"] },
            },
            {
                command: "expect",
                arguments: { source: "*", expected: ["todo"] },
            },
        ]);
    }),
);

it.effect("parses project and status lines", () =>
    Effect.gen(function* () {
        assert.deepStrictEqual(
            yield* parseLine({ number: 1, text: "project mits11" }),
            { command: "project", arguments: { key: "mits11" } },
        );
        assert.deepStrictEqual(
            yield* parseLine({ number: 2, text: "status todo" }),
            { command: "status", arguments: { key: "todo" } },
        );
    }),
);

it.effect("parses an expectation and its comma-separated values", () =>
    Effect.gen(function* () {
        assert.deepStrictEqual(
            yield* parseLine({
                number: 3,
                text: "expect completed -> done, in review, todo",
            }),
            {
                command: "expect",
                arguments: {
                    source: "completed",
                    expected: ["done", "in review", "todo"],
                },
            },
        );
        assert.deepStrictEqual(
            yield* parseLine({ number: 4, text: "expect * -> todo" }),
            {
                command: "expect",
                arguments: { source: "*", expected: ["todo"] },
            },
        );
    }),
);

it.effect("reports the original line for invalid instructions", () =>
    Effect.gen(function* () {
        for (const text of [
            "project",
            "project ",
            "status ",
            "expect active done",
            "expect unknown -> done",
            "expect active -> ",
            "expect active -> done,",
            "unknown x",
        ]) {
            const error = yield* parseLine({ number: 7, text }).pipe(
                Effect.flip,
            );
            assert.ok(error instanceof ParseError);
            assert.strictEqual(error.line, 7);
            if (text !== "project") {
                assert.ok(error.cause);
            }
        }
    }),
);
