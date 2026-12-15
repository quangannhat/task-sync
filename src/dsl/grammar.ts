import { Schema } from "effect";
import { AzurePullRequestStatus } from "../clients/azure.ts";

export class ParseError extends Schema.TaggedError<ParseError>()("ParseError", {
    line: Schema.Int,
    message: Schema.String,
    cause: Schema.optional(Schema.Defect()),
}) {}

export const Line = Schema.Struct({
    number: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
    text: Schema.String,
});
export type Line = typeof Line.Type;

export const Command = Schema.Literals(["project", "status", "expect"]);
export type Command = typeof Command.Type;

export const Instructions = {
    Project: Schema.Struct({
        command: Schema.Literal("project"),
        arguments: Schema.Struct({
            key: Schema.NonEmptyString,
        }),
    }),
    Status: Schema.Struct({
        command: Schema.Literal("status"),
        arguments: Schema.Struct({
            key: Schema.NonEmptyString,
        }),
    }),
    Expect: Schema.Struct({
        command: Schema.Literal("expect"),
        arguments: Schema.Struct({
            source: Schema.Union([
                Schema.toType(AzurePullRequestStatus),
                Schema.Literal("*"),
            ]),
            expected: Schema.NonEmptyArray(Schema.NonEmptyString),
        }),
    }),
};

export const Instruction = Schema.Union([
    Instructions.Project,
    Instructions.Status,
    Instructions.Expect,
]);

export type Instruction = typeof Instruction.Type;
