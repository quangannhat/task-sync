import { assert, it } from "@effect/vitest";
import { Effect } from "effect";

import { parse } from "../src/dsl/parser.ts";

it.effect("splits input into numbered lines", () =>
    Effect.gen(function* () {
        const lines = yield* parse("project mits11\nmatch s1 merged");
        assert.deepStrictEqual(lines, [
            { number: 1, text: "project mits11" },
            { number: 2, text: "match s1 merged" },
        ]);
    }),
);

it.effect("drops blank lines but keeps the original numbers", () =>
    Effect.gen(function* () {
        const lines = yield* parse("project mits11\n\n   \nmatch s1 merged\n");
        assert.deepStrictEqual(lines, [
            { number: 1, text: "project mits11" },
            { number: 4, text: "match s1 merged" },
        ]);
    }),
);

it.effect("trims each line and handles Windows line endings", () =>
    Effect.gen(function* () {
        const lines = yield* parse("  status \r\nproject mits11\r\n");
        assert.deepStrictEqual(lines, [
            { number: 1, text: "status" },
            { number: 2, text: "project mits11" },
        ]);
    }),
);

it.effect("returns no lines for empty input", () =>
    Effect.gen(function* () {
        assert.deepStrictEqual(yield* parse(""), []);
    }),
);
