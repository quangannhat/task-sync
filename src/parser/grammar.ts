import { Schema } from "effect";

export const Commands = {
    project: "project",
    status: "status",
    expect: "expect",
} as const;

export const Command = Schema.Literals(Object.values(Commands));

export type Command = typeof Command.Type;
