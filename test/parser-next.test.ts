import { assert, it } from "@effect/vitest";
import { Effect, Result } from "effect";
import * as P from "../src/dsl/combinators.ts";
import { parseLocatedDSL } from "../src/dsl/parser-next.ts";

it("composes parsers with generators", () => {
    const parser = P.gen(function* () {
        yield* P.literal("project");
        yield* P.whitespace;
        return yield* P.word;
    });
    assert.deepStrictEqual(P.run(parser, "project mits11"), Result.succeed("mits11"));
    assert.ok(Result.isFailure(P.run(parser, "project")));
});

it("restores the cursor between alternatives", () => {
    const parser = P.choice(
        P.sequence(P.literal("a"), P.literal("b")),
        P.sequence(P.literal("a"), P.literal("c")),
    );
    assert.deepStrictEqual(P.run(parser, "ac"), Result.succeed(["a", "c"]));
});

it.effect("parses instructions with source locations", () =>
    Effect.gen(function* () {
        const result = yield* parseLocatedDSL("project mits11\n\nexpect completed -> done, in review");
        assert.deepStrictEqual(result, [
            { line: 1, instruction: { command: "project", arguments: { key: "mits11" } } },
            { line: 3, instruction: { command: "expect", arguments: { source: "completed", expected: ["done", "in review"] } } },
        ]);
    }),
);

it.effect("rejects malformed expectations", () =>
    Effect.gen(function* () {
        for (const input of ["expect completed ->", "expect completed -> done,", "expect invalid -> done", "expect completed -> done -> todo"]) {
            yield* parseLocatedDSL(input).pipe(Effect.flip);
        }
    }),
);
