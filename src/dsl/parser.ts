import { Effect, Match, Schema, SchemaGetter, SchemaIssue } from "effect";
import { Command, Instruction, Line, ParseError } from "./grammar.ts";

const LinesFromString = Schema.String.pipe(
    Schema.decodeTo(Schema.Array(Line), {
        decode: SchemaGetter.transform((input) =>
            input
                .split(/\r?\n/)
                .map((text, index) => ({
                    number: index + 1,
                    text: text.trim(),
                }))
                .filter((line) => line.text !== ""),
        ),
        encode: SchemaGetter.transform((lines) =>
            lines.map((line) => line.text).join("\n"),
        ),
    }),
);

const decodeLines = Schema.decodeEffect(LinesFromString);

const instructionFromParts = Match.type<{
    readonly command: Command;
    readonly args: string;
}>().pipe(
    Match.when({ command: "project" }, ({ args }) => ({
        command: "project" as const,
        arguments: { key: args },
    })),
    Match.when({ command: "status" }, ({ args }) => ({
        command: "status" as const,
        arguments: { key: args },
    })),
    Match.when({ command: "expect" }, ({ args }) => {
        const arrow = args.indexOf("->");
        return {
            command: "expect" as const,
            arguments: {
                source: arrow === -1 ? args : args.slice(0, arrow).trim(),
                expected:
                    arrow === -1
                        ? []
                        : args
                              .slice(arrow + 2)
                              .split(",")
                              .map((value) => value.trim()),
            },
        };
    }),
    Match.exhaustive,
);

export const parseLine = Effect.fn("parser.parseLine")(function* (line: Line) {
    yield* Effect.annotateCurrentSpan({ line: line.number });
    const separator = line.text.indexOf(" ");
    if (separator === -1) {
        return yield* new ParseError({
            line: line.number,
            message: `Invalid arguments on line ${line.number}, "${line.text}"`,
        });
    }
    const commandText = line.text.slice(0, separator);
    const command = yield* Schema.decodeUnknownEffect(Command)(
        commandText,
    ).pipe(
        Effect.mapError(
            (cause) =>
                new ParseError({
                    line: line.number,
                    message: `Unknown command "${commandText}" on line ${line.number}`,
                    cause,
                }),
        ),
    );
    const args = line.text.slice(separator + 1).trim();
    yield* Effect.annotateCurrentSpan({ command });

    const candidate = instructionFromParts({ command, args });

    return yield* Schema.decodeUnknownEffect(Instruction)(candidate).pipe(
        Effect.mapError(
            (cause) =>
                new ParseError({
                    line: line.number,
                    message: `Invalid arguments on line ${line.number}, "${line.text}"`,
                    cause,
                }),
        ),
    );
});

const InstructionFromLine = Line.pipe(
    Schema.decodeTo(Instruction, {
        decode: SchemaGetter.transformEffect((line) =>
            parseLine(line).pipe(
                Effect.tapError(Effect.logError),
                Effect.mapError(
                    (error) =>
                        new SchemaIssue.InvalidValue({
                            message: error.message,
                        }),
                ),
            ),
        ),
        encode: SchemaGetter.forbiddenEncoding,
    }),
);

const decodeInstructions = Schema.decodeEffect(
    Schema.Array(InstructionFromLine),
);

const firstIssueIndex = (issue: SchemaIssue.Issue): number | undefined => {
    switch (issue._tag) {
        case "Pointer":
            return typeof issue.path[0] === "number"
                ? issue.path[0]
                : firstIssueIndex(issue.issue);
        case "Composite":
        case "AnyOf":
            for (const child of issue.issues) {
                const index = firstIssueIndex(child);
                if (index !== undefined) {
                    return index;
                }
            }
            return undefined;
        case "Encoding":
        case "Filter":
            return firstIssueIndex(issue.issue);
        default:
            return undefined;
    }
};

export const parseDSL = Effect.fn("parser.parseDSL")(function* (input: string) {
    const lines = yield* decodeLines(input);
    yield* Effect.log(lines);
    yield* Effect.annotateCurrentSpan({ lineCount: lines.length });
    return yield* decodeInstructions(lines).pipe(
        Effect.catch((error) => {
            const index = firstIssueIndex(error.issue);
            const line = index === undefined ? undefined : lines[index];
            if (line === undefined) {
                return Effect.die(error);
            }
            return Effect.fail(
                new ParseError({
                    line: line.number,
                    message: error.message,
                    cause: error,
                }),
            );
        }),
    );
});
