import { Effect, Schema } from "effect";
import { Command, Commands, Instruction } from "./grammar.ts";
import { Parser } from "./index.ts";

const instruction = <T>(command: Command, next: Parser.Parser<T>) =>
    Parser.gen(function* () {
        yield* Parser.literal(Commands[command]);
        yield* Parser.whiteSpace;

        const args = yield* next;

        return { command, args };
    });

const expectArgs = Parser.gen(function* () {
    const source = yield* Parser.untilWhiteSpace;

    yield* Parser.whiteSpace;
    yield* Parser.literal("->");
    yield* Parser.whiteSpace;

    const raw = yield* Parser.untilNewLine;

    const expected = raw.split(",").map((s) => s.trim());

    return { source, expected };
});

const project = instruction("project", Parser.untilNewLine);
const status = instruction("status", Parser.untilNewLine);
const expect = instruction("expect", expectArgs);

const parsers = {
    project: (input: string) => Parser.run(project, input),
    status: (input: string) => Parser.run(status, input),
    expect: (input: string) => Parser.run(expect, input),
};

const decodeCommand = Schema.decodeUnknownEffect(Command);
const decodeInstruction = Schema.decodeUnknownEffect(Instruction);

const parseLine = (input: string) =>
    Effect.gen(function* () {
        const keyword = yield* Parser.run(Parser.untilWhiteSpace, input);
        const command = yield* decodeCommand(keyword);
        const parsed = yield* parsers[command](input);

        return yield* decodeInstruction(parsed);
    });

export const parse = (input: string) =>
    Effect.forEach(
        input
            .split("\n")
            .map((line) => line.trim())
            .filter((line) => line.length > 0),
        parseLine,
    );
