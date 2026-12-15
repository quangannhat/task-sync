import { createCloudClient } from "jira.js";
import type { CloudClient } from "jira.js";
import * as Arr from "effect/Array";
import { Context, Effect, Layer, Redacted, Schema } from "effect";
import { JiraConfig } from "../config.ts";

export const JiraTask = Schema.Struct({
    key: Schema.NonEmptyString,
    id: Schema.NonEmptyString,
    status: Schema.NonEmptyString,
});
export type JiraTask = typeof JiraTask.Type;

export const groupTasksByStatus = (tasks: ReadonlyArray<JiraTask>) =>
    Arr.groupBy(tasks, (task) => task.status);

export class JiraClientError extends Schema.TaggedError<JiraClientError>()(
    "JiraClientError",
    { cause: Schema.Defect() },
) {}

export class JiraDecodeError extends Schema.TaggedError<JiraDecodeError>()(
    "JiraDecodeError",
    { cause: Schema.Defect() },
) {}

export interface JiraClientService {
    readonly client: CloudClient;
    readonly use: <A>(
        run: (client: CloudClient) => Promise<A>,
    ) => Effect.Effect<A, JiraClientError>;
    readonly apis: {
        readonly tasks: () => Effect.Effect<
            Array<JiraTask>,
            JiraClientError | JiraDecodeError
        >;
    };
}

export const createJiraClient = Effect.fn("JiraClient.create")(function* () {
    const config = yield* JiraConfig;
    const client = yield* Effect.try({
        try: () =>
            createCloudClient({
                host: config.url.toString(),
                auth: {
                    type: "basic",
                    email: config.email,
                    apiToken: Redacted.value(config.apiToken),
                },
            }),
        catch: (cause) => new JiraClientError({ cause }),
    });
    const use = Effect.fn("JiraClient.use")(
        <A>(run: (client: CloudClient) => Promise<A>) =>
            Effect.tryPromise({
                try: () => run(client),
                catch: (cause) => new JiraClientError({ cause }),
            }),
    );

    const tasks = Effect.fn("JiraClient.tasks")(function* () {
        const decodeTasks = Schema.decodeUnknownEffect(Schema.Array(JiraTask));
        yield* Effect.annotateCurrentSpan({ projectKey: config.projectKey });
        const jql = `project = ${JSON.stringify(config.projectKey)} AND issuetype = Task ORDER BY key ASC`;
        const pageSize = 100;
        let results = Arr.empty<JiraTask>();
        let nextPageToken: string | undefined;

        for (;;) {
            const page = yield* use((sdk) =>
                sdk.issueSearch.searchIssues({
                    jql,
                    fields: ["status"],
                    maxResults: pageSize,
                    nextPageToken,
                }),
            );
            const decoded = yield* decodeTasks(
                (page.issues ?? []).map((issue) => ({
                    key: issue.key,
                    id: issue.id,
                    status: issue.fields?.status?.name,
                })),
            ).pipe(Effect.mapError((cause) => new JiraDecodeError({ cause })));
            results = Arr.appendAll(results, decoded);
            if (page.isLast || !page.nextPageToken) {
                return results;
            }
            nextPageToken = page.nextPageToken;
        }
    });

    return { client, use, apis: { tasks } };
});

export class JiraClient extends Context.Service<
    JiraClient,
    JiraClientService
>()("task-sync-engine/JiraClient") {
    static readonly layer = Layer.effect(JiraClient, createJiraClient());
}
