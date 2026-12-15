import { Effect, Result, Schema } from "effect";
import { Instruction, Instructions, ParseError, type Line } from "./grammar.ts";
import * as P from "./combinators.ts";

const project = P.gen(function* () {
    const command = yield* P.literal(Instructions.Project.fields.command.literal);
    yield* P.whitespace;
    const key = yield* P.rest;
    return { command, arguments: { key: key.trim() } };
});

const status = P.gen(function* () {
    const command = yield* P.literal(Instructions.Status.fields.command.literal);
    yield* P.whitespace;
    const key = yield* P.rest;
    return { command, arguments: { key: key.trim() } };
});

const expectedStatus = P.takeWhile1((char) => char !== ",", "expected status");
const separator = P.sequence(P.literal(","), P.spaces);

const expect = P.gen(function* () {
    const command = yield* P.literal(Instructions.Expect.fields.command.literal);
    yield* P.whitespace;
    const source = yield* P.takeWhile1((char) => !/\s/.test(char) && char !== "-", "source status");
    yield* P.spaces;
    yield* P.literal("->");
    yield* P.spaces;
    const expected = yield* P.sepBy1(
        P.map((value: string) => value.trim())(expectedStatus),
        separator,
    );
    return { command, arguments: { source, expected } };
});

const instruction = P.choice(project, status, expect);
const decodeInstruction = Schema.decodeUnknownEffect(Instruction);

export const parseLocatedLine = Effect.fn("dsl.parseLocatedLine")(function* (line: Line) {
    const parsed = P.run(instruction, line.text);
    if (Result.isFailure(parsed)) {
        return yield* new ParseError({
            line: line.number,
            message: `Expected ${parsed.failure.expected} at column ${parsed.failure.offset + 1}`,
            cause: parsed.failure,
        });
    }
    const value = yield* decodeInstruction(parsed.success).pipe(
        Effect.mapError((cause) => new ParseError({
            line: line.number,
            message: `Invalid instruction on line ${line.number}`,
            cause,
        })),
    );
    return { line: line.number, instruction: value };
});

export const parseLocatedDSL = Effect.fn("dsl.parseLocatedDSL")(function* (input: string) {
    const lines = input.split(/\r?\n/).map((text, index) => ({
        number: index + 1,
        text: text.trim(),
    })).filter((line) => line.text !== "");
    return yield* Effect.forEach(lines, parseLocatedLine);
});
