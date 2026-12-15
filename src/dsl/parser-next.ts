import { Effect, Result, Schema } from "effect";
import { Command, Instruction, ParseError, type Line } from "./grammar.ts";
import * as P from "./combinators.ts";

// Keep the grammar schemas as the authoritative validation boundary.
const parts = P.flatMap((command: string) =>
    P.flatMap(() =>
        P.map((args: string) => ({ command, args: args.trim() }))(
            P.takeWhile(() => true, "arguments"),
        ),
    )(P.literal(" ")),
)(P.takeWhile((char) => char !== " ", "command"));

const decodeCommand = Schema.decodeUnknownEffect(Command);
const decodeInstruction = Schema.decodeUnknownEffect(Instruction);

export const parseLocatedLine = Effect.fn("dsl.parseLocatedLine")(function* (line: Line) {
    const parsed = P.run(parts, line.text);
    const invalid = (cause?: unknown) =>
        new ParseError({
            line: line.number,
            message: `Invalid arguments on line ${line.number}, "${line.text}"`,
            cause,
        });
    if (Result.isFailure(parsed)) return yield* invalid(parsed.failure);
    const { command: text, args } = parsed.success;
    const command = yield* decodeCommand(text).pipe(
        Effect.mapError((cause) => new ParseError({
            line: line.number,
            message: `Unknown command "${text}" on line ${line.number}`,
            cause,
        })),
    );
    const arrow = args.indexOf("->");
    const candidate = command === "expect"
        ? {
            command,
            arguments: {
                source: arrow === -1 ? args : args.slice(0, arrow).trim(),
                expected: arrow === -1 ? [] : args.slice(arrow + 2).split(",").map((value) => value.trim()),
            },
        }
        : { command, arguments: { key: args } };
    const instruction = yield* decodeInstruction(candidate).pipe(Effect.mapError(invalid));
    return { line: line.number, instruction };
});

export const parseLocatedDSL = Effect.fn("dsl.parseLocatedDSL")(function* (input: string) {
    const lines = input.split(/\r?\n/).map((text, index) => ({
        number: index + 1,
        text: text.trim(),
    })).filter((line) => line.text !== "");
    return yield* Effect.forEach(lines, parseLocatedLine);
});
