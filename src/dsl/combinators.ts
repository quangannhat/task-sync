import { Result } from "effect";

interface Cursor {
    readonly input: string;
    offset: number;
}

export interface Failure {
    readonly offset: number;
    readonly expected: string;
}

type Step<A> = (cursor: Cursor) => Result.Result<A, Failure>;

export interface Parser<A> {
    (cursor: Cursor): Result.Result<A, Failure>;
    [Symbol.iterator](): Generator<Parser<A>, A, A>;
}

const make = <A>(step: Step<A>): Parser<A> =>
    Object.assign(step, {
        *[Symbol.iterator](): Generator<Parser<A>, A, A> {
            return yield step as Parser<A>;
        },
    });

export const literal = (value: string): Parser<string> => make((cursor) => {
    if (!cursor.input.startsWith(value, cursor.offset)) {
        return Result.fail({ offset: cursor.offset, expected: value });
    }
    cursor.offset += value.length;
    return Result.succeed(value);
});

export const takeWhile = (predicate: (char: string) => boolean): Parser<string> =>
    make((cursor) => {
        const start = cursor.offset;
        while (cursor.offset < cursor.input.length &&
            predicate(cursor.input.charAt(cursor.offset))) cursor.offset++;
        return Result.succeed(cursor.input.slice(start, cursor.offset));
    });

export const takeWhile1 = (predicate: (char: string) => boolean, expected: string): Parser<string> =>
    make((cursor) => {
        const start = cursor.offset;
        const result = takeWhile(predicate)(cursor);
        return cursor.offset === start
            ? Result.fail({ offset: start, expected })
            : result;
    });

export const whitespace = takeWhile1((char) => /\s/.test(char), "whitespace");
export const spaces = takeWhile((char) => /\s/.test(char));
export const word = takeWhile1((char) => !/\s/.test(char), "word");
export const rest = takeWhile(() => true);

export const map = <A, B>(f: (value: A) => B) =>
    (parser: Parser<A>): Parser<B> =>
        make((cursor) => Result.map(parser(cursor), f));

export const flatMap = <A, B>(f: (value: A) => Parser<B>) =>
    (parser: Parser<A>): Parser<B> => make((cursor) => {
        const result = parser(cursor);
        return Result.isFailure(result) ? Result.fail(result.failure) : f(result.success)(cursor);
    });

// The heterogeneous generator boundary intentionally erases individual yield types.
// Each yield* still infers its own parser's output.
export const gen = <A>(body: () => Generator<Parser<any>, A, any>): Parser<A> =>
    make((cursor) => {
        const iterator = body();
        let next = iterator.next();
        while (!next.done) {
            const result = next.value(cursor);
            if (Result.isFailure(result)) {
                iterator.return(undefined as A);
                return Result.fail(result.failure);
            }
            next = iterator.next(result.success);
        }
        return Result.succeed(next.value);
    });

type Output<P> = P extends Parser<infer A> ? A : never;

export const sequence = <const P extends readonly Parser<unknown>[]>(...parsers: P):
    Parser<{ -readonly [K in keyof P]: Output<P[K]> }> =>
    make((cursor) => {
        const values: unknown[] = [];
        for (const parser of parsers) {
            const result = parser(cursor);
            if (Result.isFailure(result)) return Result.fail(result.failure);
            values.push(result.success);
        }
        return Result.succeed(values as { -readonly [K in keyof P]: Output<P[K]> });
    });

export const choice = <const P extends readonly [Parser<unknown>, ...Parser<unknown>[]]>(
    ...parsers: P
): Parser<Output<P[number]>> => make((cursor) => {
    const start = cursor.offset;
    let best: Failure = { offset: start, expected: "alternative" };
    for (const parser of parsers) {
        cursor.offset = start;
        const result = parser(cursor);
        if (!Result.isFailure(result)) return Result.succeed(result.success as Output<P[number]>);
        if (result.failure.offset >= best.offset) best = result.failure;
    }
    cursor.offset = start;
    return Result.fail(best);
});

// One or more items; a consumed separator must be followed by an item.
export const sepBy1 = <A>(item: Parser<A>, separator: Parser<unknown>): Parser<[A, ...A[]]> =>
    make((cursor) => {
        const first = item(cursor);
        if (Result.isFailure(first)) return Result.fail(first.failure);
        const values: [A, ...A[]] = [first.success];
        while (true) {
            const start = cursor.offset;
            const sep = separator(cursor);
            if (Result.isFailure(sep)) {
                cursor.offset = start;
                return Result.succeed(values);
            }
            const next = item(cursor);
            if (Result.isFailure(next)) return Result.fail(next.failure);
            if (cursor.offset === start) return Result.fail({ offset: start, expected: "parser progress" });
            values.push(next.success);
        }
    });

export const run = <A>(parser: Parser<A>, input: string): Result.Result<A, Failure> => {
    const cursor: Cursor = { input, offset: 0 };
    const result = parser(cursor);
    if (Result.isFailure(result)) return result;
    return cursor.offset === input.length
        ? result
        : Result.fail({ offset: cursor.offset, expected: "end of input" });
};
