import { assert, it } from "@effect/vitest";
import { GitApi } from "azure-devops-node-api/GitApi";
import { PullRequestStatus } from "azure-devops-node-api/interfaces/GitInterfaces";
import { ConfigProvider, Effect, Fiber, Layer } from "effect";
import { vi } from "vitest";

import {
    AzureClient,
    AzureDecodeError,
    createAzureClient,
    groupPRsByStatus,
} from "../src/clients/azure.ts";

const testConfigProvider = ConfigProvider.fromEnv({
    env: {
        ORG_URL: "https://dev.azure.com/example/",
        ACCESS_TOKEN: "test-token",
        REPO_NAME: "example-repo",
        PROJECT_NAME: "example-project",
    },
});

const withTestConfig = Effect.provideService(
    ConfigProvider.ConfigProvider,
    testConfigProvider,
);

it.effect("creates an Azure DevOps client from configuration", () =>
    Effect.gen(function* () {
        const { client } = yield* createAzureClient();

        assert.strictEqual(client.serverUrl, "https://dev.azure.com/example/");
        assert.strictEqual(
            client.authHandler.constructor.name,
            "BearerCredentialHandler",
        );
    }).pipe(withTestConfig),
);

it.effect("provides the Azure client through its service tag", () =>
    Effect.gen(function* () {
        const azure = yield* AzureClient;

        assert.strictEqual(
            azure.client.serverUrl,
            "https://dev.azure.com/example/",
        );
        assert.strictEqual(typeof azure.use, "function");
        assert.strictEqual(typeof azure.apis.prs, "function");
    }).pipe(
        Effect.provide(
            AzureClient.layer.pipe(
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

it.effect(
    "runs a Promise callback with the client when the Effect executes",
    () =>
        Effect.gen(function* () {
            const { client, use } = yield* createAzureClient();
            const connection = { instanceId: "instance-123" };
            const connect = vi
                .spyOn(client, "connect")
                .mockResolvedValue(connection);

            const operation = use((sdk) => {
                assert.strictEqual(sdk, client);
                return sdk.connect();
            });
            assert.strictEqual(connect.mock.calls.length, 0);

            const result = yield* operation;

            assert.strictEqual(result, connection);
            assert.strictEqual(connect.mock.calls.length, 1);
        }).pipe(withTestConfig),
);

it.effect("can list repositories through the Git API in one callback", () =>
    Effect.gen(function* () {
        const { client, use } = yield* createAzureClient();
        const gitApi = new GitApi(client.serverUrl, [client.authHandler]);
        const repositories = [{ id: "repo-123", name: "example" }];
        const getRepositories = vi
            .spyOn(gitApi, "getRepositories")
            .mockResolvedValue(repositories);
        vi.spyOn(client, "getGitApi").mockResolvedValue(gitApi);

        const result = yield* use(async (sdk) => {
            const git = await sdk.getGitApi();
            return git.getRepositories("my-project");
        });

        assert.strictEqual(result, repositories);
        assert.deepStrictEqual(getRepositories.mock.calls, [["my-project"]]);
    }).pipe(withTestConfig),
);

it.effect("lists PRs of every status authored by the current user", () =>
    Effect.gen(function* () {
        const { client, apis } = yield* createAzureClient();
        const gitApi = new GitApi(client.serverUrl, [client.authHandler]);
        const repo = { id: "repo-123", name: "example-repo" };
        const getRepository = vi
            .spyOn(gitApi, "getRepository")
            .mockResolvedValue(repo);
        const statuses = [
            PullRequestStatus.Active,
            PullRequestStatus.Completed,
            PullRequestStatus.Abandoned,
        ];
        const firstPage = Array.from({ length: 100 }, (_, index) => ({
            pullRequestId: index + 1,
            title: `PR ${index + 1}`,
            status: statuses[index % statuses.length],
        }));
        const secondPage = [
            {
                pullRequestId: 101,
                title: "PR 101",
                status: PullRequestStatus.Completed,
            },
        ];
        const getPullRequests = vi
            .spyOn(gitApi, "getPullRequests")
            .mockResolvedValueOnce(firstPage)
            .mockResolvedValueOnce(secondPage);
        const getGitApi = vi
            .spyOn(client, "getGitApi")
            .mockResolvedValue(gitApi);
        vi.spyOn(client, "connect").mockResolvedValue({
            authenticatedUser: { id: "user-123" },
        });

        const result = yield* apis.prs();

        assert.deepStrictEqual(
            result,
            [...firstPage, ...secondPage].map((pr) => ({
                id: pr.pullRequestId,
                title: pr.title,
                status: pr.status,
            })),
        );
        assert.deepStrictEqual(getRepository.mock.calls, [
            ["example-repo", "example-project"],
        ]);
        assert.strictEqual(getGitApi.mock.calls.length, 1);
        assert.deepStrictEqual(getPullRequests.mock.calls, [
            [
                "repo-123",
                { status: PullRequestStatus.All, creatorId: "user-123" },
                "example-project",
                undefined,
                0,
                100,
            ],
            [
                "repo-123",
                { status: PullRequestStatus.All, creatorId: "user-123" },
                "example-project",
                undefined,
                100,
                100,
            ],
        ]);
    }).pipe(withTestConfig),
);

it.effect("rejects an Azure PR missing required fields", () =>
    Effect.gen(function* () {
        const { client, apis } = yield* createAzureClient();
        const gitApi = new GitApi(client.serverUrl, [client.authHandler]);
        vi.spyOn(client, "getGitApi").mockResolvedValue(gitApi);
        vi.spyOn(client, "connect").mockResolvedValue({
            authenticatedUser: { id: "user-123" },
        });
        vi.spyOn(gitApi, "getRepository").mockResolvedValue({
            id: "repo-123",
        });
        vi.spyOn(gitApi, "getPullRequests").mockResolvedValue([
            { pullRequestId: 1, status: PullRequestStatus.Active },
        ]);

        const error = yield* apis.prs().pipe(Effect.flip);
        assert.ok(error instanceof AzureDecodeError);
        assert.ok(error.cause);
    }).pipe(withTestConfig),
);

it.effect("starts repository and identity lookups concurrently", () =>
    Effect.gen(function* () {
        const { client, apis } = yield* createAzureClient();
        const gitApi = new GitApi(client.serverUrl, [client.authHandler]);
        const repoStarted = Promise.withResolvers<void>();
        const connectionStarted = Promise.withResolvers<void>();
        const repoResponse =
            Promise.withResolvers<
                Awaited<ReturnType<typeof gitApi.getRepository>>
            >();
        const connectionResponse =
            Promise.withResolvers<Awaited<ReturnType<typeof client.connect>>>();

        vi.spyOn(client, "getGitApi").mockResolvedValue(gitApi);
        vi.spyOn(gitApi, "getRepository").mockImplementation(() => {
            repoStarted.resolve();
            return repoResponse.promise;
        });
        vi.spyOn(client, "connect").mockImplementation(() => {
            connectionStarted.resolve();
            return connectionResponse.promise;
        });
        vi.spyOn(gitApi, "getPullRequests").mockResolvedValue([]);

        const fiber = yield* Effect.forkChild(apis.prs());
        yield* Effect.promise(() =>
            Promise.all([repoStarted.promise, connectionStarted.promise]),
        );

        repoResponse.resolve({ id: "repo-123" });
        connectionResponse.resolve({
            authenticatedUser: { id: "user-123" },
        });
        assert.deepStrictEqual(yield* Fiber.join(fiber), []);
    }).pipe(withTestConfig),
);

it.effect("does not query PRs when the authenticated user ID is absent", () =>
    Effect.gen(function* () {
        const { client, apis } = yield* createAzureClient();
        const gitApi = new GitApi(client.serverUrl, [client.authHandler]);
        vi.spyOn(gitApi, "getRepository").mockResolvedValue({
            id: "repo-123",
        });
        const getPullRequests = vi.spyOn(gitApi, "getPullRequests");
        vi.spyOn(client, "getGitApi").mockResolvedValue(gitApi);
        vi.spyOn(client, "connect").mockResolvedValue({});

        const error = yield* apis.prs().pipe(Effect.flip);

        assert.strictEqual(error._tag, "AzureClientError");
        assert.strictEqual(getPullRequests.mock.calls.length, 0);
    }).pipe(withTestConfig),
);

it.effect("does not query PRs when the repository ID is absent", () =>
    Effect.gen(function* () {
        const { client, apis } = yield* createAzureClient();
        const gitApi = new GitApi(client.serverUrl, [client.authHandler]);
        vi.spyOn(gitApi, "getRepository").mockResolvedValue({});
        const getPullRequests = vi.spyOn(gitApi, "getPullRequests");
        vi.spyOn(client, "getGitApi").mockResolvedValue(gitApi);
        vi.spyOn(client, "connect").mockResolvedValue({
            authenticatedUser: { id: "user-123" },
        });

        const error = yield* apis.prs().pipe(Effect.flip);

        assert.strictEqual(error._tag, "AzureClientError");
        assert.strictEqual(getPullRequests.mock.calls.length, 0);
    }).pipe(withTestConfig),
);

it.effect("preserves a rejected callback's cause", () =>
    Effect.gen(function* () {
        const { client, use } = yield* createAzureClient();
        const cause = new Error("Unavailable");
        vi.spyOn(client, "connect").mockRejectedValue(cause);

        const error = yield* use((sdk) => sdk.connect()).pipe(Effect.flip);

        assert.strictEqual(error._tag, "AzureClientError");
        assert.strictEqual(error.cause, cause);
    }).pipe(withTestConfig),
);

it.effect("groups PRs by status name, keeping their order", () =>
    Effect.sync(() => {
        const prs = [
            { id: 1, title: "PR 1", status: PullRequestStatus.Active },
            { id: 2, title: "PR 2", status: PullRequestStatus.Completed },
            { id: 3, title: "PR 3", status: PullRequestStatus.Active },
            { id: 4, title: "PR 4", status: 99 },
        ];

        assert.deepStrictEqual(groupPRsByStatus(prs), {
            Active: [prs[0], prs[2]],
            Completed: [prs[1]],
            "99": [prs[3]],
        });
        assert.deepStrictEqual(groupPRsByStatus([]), {});
    }),
);
