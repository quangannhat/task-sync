import { Effect } from "effect";
import { createAzureClient, groupPRsByStatus } from "./clients/azure.ts";
import { createJiraClient, groupTasksByStatus } from "./clients/jira.ts";
import { parse } from "./dsl/parser.ts";

const program = Effect.gen(function* () {
    // const [azure, jira] = yield* Effect.all(
    //     [createAzureClient(), createJiraClient()],
    //     { concurrency: 2 },
    // );
    //
    // const [prs, tasks] = yield* Effect.all(
    //     [azure.apis.prs(), jira.apis.tasks()],
    //     { concurrency: 2 },
    // );
    const lines = yield* parse(`
project mits11

status To Do, In Progress, In Review, Done
    match s1 merged
match s2 active


match s3 abandoned
`);
    yield* Effect.log("Parsed lines", lines);
}).pipe(
    Effect.catchTags({
        // ConfigError: () => Effect.fail("Config Error"),
        // AzureClientError: (cause) => Effect.fail(cause),
        // AzureDecodeError: (cause) => Effect.fail(cause),
        // JiraClientError: (cause) => Effect.fail(cause),
        // JiraDecodeError: (cause) => Effect.fail(cause),
    }),
);

await Effect.runPromise(program);
