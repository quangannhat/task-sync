import { Effect } from "effect";
import { createAzureClient, groupPRsByStatus } from "./clients/azure.ts";
import { createJiraClient, groupTasksByStatus } from "./clients/jira.ts";
import { parseDSL } from "./dsl/parser.ts";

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
    const instructions = yield* parseDSL(`
project mits11
expect completed -> done
expect * -> todo
`);
    yield* Effect.log("Parsed instructions", instructions);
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
