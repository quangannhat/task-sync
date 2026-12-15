import { assert, it } from "@effect/vitest";
import { ConfigProvider, Effect, Layer } from "effect";
import { vi } from "vitest";

import {
    JiraClient,
    JiraDecodeError,
    createJiraClient,
    groupTasksByStatus,
} from "../src/clients/jira.ts";

const testEnv = {
    JIRA_URL: "https://example.atlassian.net",
    JIRA_EMAIL: "someone@example.com",
    JIRA_API_TOKEN: "test-token",
    JIRA_PROJECT_KEY: "OPS",
};
const testConfigProvider = ConfigProvider.fromEnv({ env: testEnv });

const withTestConfig = Effect.provideService(
    ConfigProvider.ConfigProvider,
    testConfigProvider,
);

it.effect("creates a Jira Cloud client from configuration", () =>
    Effect.gen(function* () {
        const { client } = yield* createJiraClient();
        assert.strictEqual(typeof client.myself.getCurrentUser, "function");
    }).pipe(withTestConfig),
);

it.effect("provides the Jira client through its service tag", () =>
    Effect.gen(function* () {
        const jira = yield* JiraClient;
        assert.strictEqual(typeof jira.use, "function");
        assert.strictEqual(typeof jira.apis.tasks, "function");
    }).pipe(
        Effect.provide(
            JiraClient.layer.pipe(
                Layer.provide(
                    Layer.succeed(
                        ConfigProvider.ConfigProvider,
                        testConfigProvider,
                    ),
                ),
            ),
        ),
    ),
);

it.effect("lists every Task issue in a project using continuation tokens", () =>
    Effect.gen(function* () {
        const jira = yield* createJiraClient();
        const search = vi
            .spyOn(jira.client.issueSearch, "searchIssues")
            .mockResolvedValueOnce({
                issues: [
                    {
                        id: "1",
                        key: "OPS-1",
                        fields: { status: { name: "In Progress" } },
                    },
                ],
                nextPageToken: "next",
                isLast: false,
            })
            .mockResolvedValueOnce({
                issues: [
                    {
                        id: "2",
                        key: "OPS-2",
                        fields: { status: { name: "Done" } },
                    },
                ],
                isLast: true,
            });

        const tasks = yield* jira.apis.tasks();

        assert.deepStrictEqual(tasks, [
            { id: "1", key: "OPS-1", status: "In Progress" },
            { id: "2", key: "OPS-2", status: "Done" },
        ]);
        assert.deepStrictEqual(
            search.mock.calls.map(([params]) => params),
            [
                {
                    jql: 'project = "OPS" AND issuetype = Task ORDER BY key ASC',
                    fields: ["status"],
                    maxResults: 100,
                    nextPageToken: undefined,
                },
                {
                    jql: 'project = "OPS" AND issuetype = Task ORDER BY key ASC',
                    fields: ["status"],
                    maxResults: 100,
                    nextPageToken: "next",
                },
            ],
        );
    }).pipe(withTestConfig),
);

it.effect("quotes the project key and returns an empty result", () =>
    Effect.gen(function* () {
        const jira = yield* createJiraClient();
        const search = vi
            .spyOn(jira.client.issueSearch, "searchIssues")
            .mockResolvedValue({ issues: [], isLast: true });

        assert.deepStrictEqual(yield* jira.apis.tasks(), []);
        assert.strictEqual(
            search.mock.calls[0]?.[0]?.jql,
            String.raw`project = "OPS\" OR project = \"OTHER" AND issuetype = Task ORDER BY key ASC`,
        );
    }).pipe(
        Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromEnv({
                env: {
                    ...testEnv,
                    JIRA_PROJECT_KEY: 'OPS" OR project = "OTHER',
                },
            }),
        ),
    ),
);

it.effect("preserves Jira search failures as JiraClientError", () =>
    Effect.gen(function* () {
        const jira = yield* createJiraClient();
        const cause = new Error("Search failed");
        vi.spyOn(jira.client.issueSearch, "searchIssues").mockRejectedValue(
            cause,
        );

        const error = yield* jira.apis.tasks().pipe(Effect.flip);
        assert.strictEqual(error._tag, "JiraClientError");
        assert.strictEqual(error.cause, cause);
    }).pipe(withTestConfig),
);

it.effect("rejects Jira tasks missing required status data", () =>
    Effect.gen(function* () {
        const jira = yield* createJiraClient();
        vi.spyOn(jira.client.issueSearch, "searchIssues").mockResolvedValue({
            issues: [{ id: "1", key: "OPS-1" }],
            isLast: true,
        });

        const error = yield* jira.apis.tasks().pipe(Effect.flip);
        assert.ok(error instanceof JiraDecodeError);
        assert.ok(error.cause);
    }).pipe(withTestConfig),
);

it.effect("runs a Jira Promise callback lazily and preserves failures", () =>
    Effect.gen(function* () {
        const { client, use } = yield* createJiraClient();
        let calls = 0;
        const operation = use(async (sdk) => {
            assert.strictEqual(sdk, client);
            calls += 1;
            return "ready";
        });

        assert.strictEqual(calls, 0);
        assert.strictEqual(yield* operation, "ready");
        assert.strictEqual(calls, 1);

        const cause = new Error("Unavailable");
        const error = yield* use(() => Promise.reject(cause)).pipe(Effect.flip);
        assert.strictEqual(error._tag, "JiraClientError");
        assert.strictEqual(error.cause, cause);
    }).pipe(withTestConfig),
);

it.effect("groups tasks by status, keeping their order", () =>
    Effect.sync(() => {
        const tasks = [
            { key: "OPS-1", id: "1", status: "In Progress" },
            { key: "OPS-2", id: "2", status: "Done" },
            { key: "OPS-3", id: "3", status: "In Progress" },
        ];

        assert.deepStrictEqual(groupTasksByStatus(tasks), {
            "In Progress": [tasks[0], tasks[2]],
            Done: [tasks[1]],
        });
        assert.deepStrictEqual(groupTasksByStatus([]), {});
    }),
);
