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

export const parseDSL = Effect.fn("parser.parseDSL")(function* (input: string) {
    const lines = yield* decodeLines(input);
    yield* Effect.log(lines);
    yield* Effect.annotateCurrentSpan({ lineCount: lines.length });
    return yield* decodeInstructions(lines).pipe(
        Effect.mapError((cause) => {
            const issue = cause.issue;
            const first = issue._tag === "Composite" ? issue.issues[0] : issue;
            const index = first._tag === "Pointer" ? first.path[0] : undefined;
            const line =
                typeof index === "number"
                    ? (lines[index]?.number ?? 1)
                    : (lines[0]?.number ?? 1);
            return new ParseError({
                line,
                message: cause.message,
                cause,
            });
        }),
    );
});
