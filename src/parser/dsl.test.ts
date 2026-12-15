import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { parse } from "./dsl.ts";

describe("DSL parser", () => {
    it("parses a complete document", async () => {
        const input = [
            "project mits11",
            "status todo",
            "expect completed -> done",
            "expect active -> in progress, in review",
            "expect * -> todo",
        ].join("\n");

        expect(await Effect.runPromise(parse(input))).toEqual([
            { command: "project", args: "mits11" },
            { command: "status", args: "todo" },
            {
                command: "expect",
                args: { source: "completed", expected: ["done"] },
            },
            {
                command: "expect",
                args: {
                    source: "active",
                    expected: ["in progress", "in review"],
                },
            },
            {
                command: "expect",
                args: { source: "*", expected: ["todo"] },
            },
        ]);
    });

    it("ignores blank lines and surrounding whitespace", async () => {
        expect(
            await Effect.runPromise(parse("\n  project mits11  \r\n\n")),
        ).toEqual([{ command: "project", args: "mits11" }]);
    });

    it("parses an empty document", async () => {
        expect(await Effect.runPromise(parse("  \n"))).toEqual([]);
    });

    it.each([
        "unknown value",
        "project",
        "status ",
        "expect unknown -> done",
        "expect active ->",
        "expect active -> done,",
        "expect active -> ,done",
        "projectmits11",
    ])("rejects invalid input: %s", async (input) => {
        await expect(Effect.runPromise(parse(input))).rejects.toBeDefined();
    });

    it("preserves the tagged parser error for a missing arrow", async () => {
        const error = await Effect.runPromise(
            Effect.flip(parse("expect active done")),
        );

        expect(error).toMatchObject({
            _tag: "ParseError",
            offset: 14,
            message: "Expected keyword ->",
        });
    });
});
