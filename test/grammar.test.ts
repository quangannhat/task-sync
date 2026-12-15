import { assert, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { Command, Instruction, Instructions } from "../src/dsl/grammar.ts";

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
