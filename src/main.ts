import { Effect } from "effect";
import { createAzureClient } from "./clients/azure";
import { createJiraClient } from "./clients/jira";

const program = Effect.gen(function* () {
    const [azure, jira] = yield* Effect.all(
        [createAzureClient(), createJiraClient()],
        { concurrency: 2 },
    );

    const [prs, tasks] = yield* Effect.all(
        [azure.apis.activePRs(), jira.apis.tasks()],
        { concurrency: 2 },
    );
    yield* Effect.log("Azure PRs", prs);
    yield* Effect.log("Jira tasks", tasks);
}).pipe(
    Effect.catchTags({
        ConfigError: () => Effect.fail("Config Error"),
        AzureClientError: (cause) => Effect.fail(cause),
        AzureDecodeError: (cause) => Effect.fail(cause),
        JiraClientError: (cause) => Effect.fail(cause),
        JiraDecodeError: (cause) => Effect.fail(cause),
    }),
);

await Effect.runPromise(program);
