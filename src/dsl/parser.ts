import { Effect, Schema, SchemaGetter } from "effect";
import { Line } from "./grammar.ts";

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

export const parse = Effect.fn("Dsl.parse")(function* (input: string) {
    const lines = yield* decodeLines(input);
    yield* Effect.log(lines);
    return lines;
});
