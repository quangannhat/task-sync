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

const ExpectedStatus = Schema.NonEmptyString.check(
    Schema.makeFilter((status) => !status.includes("->"), {
        message: "Expected status cannot contain another ->",
    }),
);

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
            expected: Schema.NonEmptyArray(ExpectedStatus),
        }),
    }),
};

export const Command = Schema.Literals([
    Instructions.Project.fields.command.literal,
    Instructions.Status.fields.command.literal,
    Instructions.Expect.fields.command.literal,
]);
export type Command = typeof Command.Type;

export const Instruction = Schema.Union([
    Instructions.Project,
    Instructions.Status,
    Instructions.Expect,
]);

export type Instruction = typeof Instruction.Type;

export const Dsl = Schema.Struct({
    project: Schema.NonEmptyString,
    status: Schema.Array(Schema.NonEmptyString),
    expect: Schema.Record(
        Schema.Union([
            Schema.toType(AzurePullRequestStatus),
            Schema.Literal("*"),
        ]),
        Schema.optionalKey(Schema.NonEmptyArray(Schema.NonEmptyString)),
    ),
});
export type Dsl = typeof Dsl.Type;
