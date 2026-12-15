import { Result } from "effect";

interface Cursor {
    readonly input: string;
    offset: number;
}

interface Failure {
    readonly offset: number;
    readonly expected: string;
}

export type Parser<A> = (cursor: Cursor) => Result.Result<A, Failure>;

export const literal = (value: string): Parser<string> => (cursor) => {
    if (!cursor.input.startsWith(value, cursor.offset)) {
        return Result.fail({ offset: cursor.offset, expected: value });
    }
    cursor.offset += value.length;
    return Result.succeed(value);
};

export const takeWhile = (
    predicate: (char: string) => boolean,
    expected: string,
): Parser<string> => (cursor) => {
    const start = cursor.offset;
    while (
        cursor.offset < cursor.input.length &&
        predicate(cursor.input.charAt(cursor.offset))
    ) {
        cursor.offset++;
    }
    return cursor.offset === start
        ? Result.fail({ offset: start, expected })
        : Result.succeed(cursor.input.slice(start, cursor.offset));
};

export const map = <A, B>(f: (value: A) => B) =>
    (parser: Parser<A>): Parser<B> =>
    (cursor) => Result.map(parser(cursor), f);

export const flatMap = <A, B>(f: (value: A) => Parser<B>) =>
    (parser: Parser<A>): Parser<B> =>
    (cursor) => {
        const result = parser(cursor);
        return Result.isFailure(result) ? Result.fail(result.failure) : f(result.success)(cursor);
    };

export const run = <A>(parser: Parser<A>, input: string): Result.Result<A, Failure> => {
    const cursor: Cursor = { input, offset: 0 };
    const result = parser(cursor);
    if (Result.isFailure(result)) return result;
    return cursor.offset === input.length
        ? result
        : Result.fail({ offset: cursor.offset, expected: "end of input" });
};
