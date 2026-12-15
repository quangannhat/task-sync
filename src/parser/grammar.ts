import { Schema } from "effect";

export const Commands = {
    project: "project",
    status: "status",
    expect: "expect",
} as const;

export const Command = Schema.Literals(Object.values(Commands));

export type Command = typeof Command.Type;

export const Project = Schema.Struct({
    command: Schema.Literal(Commands.project),
    args: Schema.NonEmptyString,
});

export const Status = Schema.Struct({
    command: Schema.Literal(Commands.status),
    args: Schema.NonEmptyString,
});

export const Expect = Schema.Struct({
    command: Schema.Literal(Commands.expect),
    args: Schema.Struct({
        source: Schema.Literals(["active", "abandoned", "completed", "*"]),
        expected: Schema.NonEmptyArray(Schema.NonEmptyString),
    }),
});

export const Instruction = Schema.Union([Project, Status, Expect]);

export type Instruction = typeof Instruction.Type;
