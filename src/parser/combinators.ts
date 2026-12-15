import { Data, Effect, Result } from "effect";

export class ParseError extends Data.TaggedError("ParseError")<{
    readonly offset: number;
    readonly message: string;
}> {}

type ParserState = {
    readonly input: string;
    offset: number;
};

export interface Parser<T> {
    run(state: ParserState): Result.Result<T, ParseError>;

    [Symbol.iterator](): Generator<Parser<T>, T, T>;
}

type Step<T> = (state: ParserState) => Result.Result<T, ParseError>;

const makeParser = <T>(step: Step<T>): Parser<T> => {
    const parser: Parser<T> = {
        run: step,

        *[Symbol.iterator]() {
            return yield parser;
        },
    };

    return parser;
};

export const literal = (keyword: string): Parser<string> =>
    makeParser((state) => {
        if (state.input.startsWith(keyword, state.offset)) {
            state.offset += keyword.length;
            return Result.succeed(keyword);
        }

        return Result.fail(
            new ParseError({
                offset: state.offset,
                message: `Expected keyword ${keyword}`,
            }),
        );
    });

export const takeWhile = (
    predicate: (char: string) => boolean,
): Parser<string> =>
    makeParser((state) => {
        const start = state.offset;
        let end = state.offset;
        while (end < state.input.length && predicate(state.input[end]))
            end += 1;

        state.offset = end;

        return Result.succeed(state.input.slice(start, end));
    });

export const takeUntil = (
    predicate: (char: string) => boolean,
): Parser<string> => takeWhile((char) => !predicate(char));

const isWhitespace = (char: string): boolean => char === " ";

const isNewLine = (char: string): boolean => char === "\n";

export const untilWhiteSpace = takeUntil(isWhitespace);
export const whiteSpace = takeWhile(isWhitespace);

export const untilNewLine = takeUntil(isNewLine);
export const newLine = takeWhile(isNewLine);

export const gen = <T>(body: () => Generator<Parser<any>, T, any>): Parser<T> =>
    makeParser((state) => {
        const iterator = body();
        let next = iterator.next();

        while (!next.done) {
            const parser = next.value;
            const result = parser.run(state);

            if (Result.isFailure(result)) {
                return Result.fail(result.failure);
            }

            next = iterator.next(result.success);
        }

        return Result.succeed(next.value);
    });

export const run = <T>(
    parser: Parser<T>,
    input: string,
): Effect.Effect<T, ParseError> =>
    Effect.suspend(() =>
        Effect.fromResult(parser.run({ input, offset: 0 })),
    );
