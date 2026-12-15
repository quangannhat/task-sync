import { Commands, type Command } from "./grammar.ts";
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
