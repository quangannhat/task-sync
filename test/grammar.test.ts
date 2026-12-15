import { assert, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { Command, Dsl, Instruction, Instructions } from "../src/dsl/grammar.ts";

it.effect("accepts only the supported commands", () =>
    Effect.gen(function* () {
        const decode = Schema.decodeUnknownEffect(Command);
        for (const command of [
            Instructions.Project.fields.command.literal,
            Instructions.Status.fields.command.literal,
            Instructions.Expect.fields.command.literal,
        ]) {
            assert.strictEqual(yield* decode(command), command);
        }
        yield* decode("other").pipe(Effect.flip);
    }),
);

it.effect("decodes instructions by literal command and dynamic arguments", () =>
    Effect.gen(function* () {
        const decode = Schema.decodeUnknownEffect(Instruction);

        assert.deepStrictEqual(
            yield* decode(
                Instructions.Project.make({
                    command: "project",
                    arguments: { key: "mits11" },
                }),
            ),
            { command: "project", arguments: { key: "mits11" } },
        );
        assert.deepStrictEqual(
            yield* decode(
                Instructions.Status.make({
                    command: "status",
                    arguments: { key: "todo" },
                }),
            ),
            { command: "status", arguments: { key: "todo" } },
        );
        assert.deepStrictEqual(
            yield* decode(
                Instructions.Expect.make({
                    command: "expect",
                    arguments: { source: "*", expected: ["todo"] },
                }),
            ),
            {
                command: "expect",
                arguments: { source: "*", expected: ["todo"] },
            },
        );
    }),
);

it.effect("rejects an unknown instruction command", () =>
    Effect.gen(function* () {
        const error = yield* Schema.decodeUnknownEffect(Instruction)({
            command: "other",
            arguments: { key: "mits11" },
        }).pipe(Effect.flip);

        assert.ok(error);
    }),
);

it.effect("decodes a single-project DSL with selected expectations", () =>
    Effect.gen(function* () {
        const input: Dsl = {
            project: "mits11",
            status: ["todo", "done"],
            expect: {
                completed: ["done"],
                "*": ["todo"],
            },
        };
        assert.deepStrictEqual(yield* Schema.decodeEffect(Dsl)(input), input);
        assert.deepStrictEqual(
            yield* Schema.decodeEffect(Dsl)({
                project: "mits11",
                status: [],
                expect: {},
            }),
            { project: "mits11", status: [], expect: {} },
        );
    }),
);

it.effect("rejects invalid DSL fields", () =>
    Effect.gen(function* () {
        const decode = Schema.decodeUnknownEffect(Dsl);
        for (const input of [
            { project: "", status: [], expect: {} },
            { project: "mits11", status: ["todo", ""], expect: {} },
            { project: "mits11", status: [], expect: { completed: [] } },
            { project: "mits11", status: [], expect: { completed: undefined } },
        ]) {
            yield* decode(input).pipe(Effect.flip);
        }
    }),
);
