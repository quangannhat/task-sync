import { Schema } from "effect";

export class ParseError extends Schema.TaggedError<ParseError>()("ParseError", {
    line: Schema.Int,
    message: Schema.String,
    cause: Schema.optional(Schema.Defect()),
}) {}

// One non-blank line of the input, numbered from 1 as an editor shows it.
export const Line = Schema.Struct({
    number: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
    text: Schema.String,
});
export type Line = typeof Line.Type;
