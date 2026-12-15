import * as AzureDevOps from "azure-devops-node-api";
import type { IGitApi } from "azure-devops-node-api/GitApi";
import { PullRequestStatus } from "azure-devops-node-api/interfaces/GitInterfaces";
import * as Arr from "effect/Array";
import { Context, Effect, Layer, Schema } from "effect";
import { AzureConfig } from "../config";

export const AzurePullRequest = Schema.Struct({
    id: Schema.Int,
    title: Schema.String,
    status: Schema.Int,
});
export type AzurePullRequest = typeof AzurePullRequest.Type;

export const groupPRsByStatus = (prs: ReadonlyArray<AzurePullRequest>) =>
    Arr.groupBy(
        prs,
        (pr): string => PullRequestStatus[pr.status] ?? String(pr.status),
    );

export class AzureClientError extends Schema.TaggedError<AzureClientError>()(
    "AzureClientError",
    { cause: Schema.Defect() },
) {}

export class AzureDecodeError extends Schema.TaggedError<AzureDecodeError>()(
    "AzureDecodeError",
    { cause: Schema.Defect() },
) {}

export interface AzureClientService {
    readonly client: AzureDevOps.WebApi;
    readonly use: <A>(
        run: (client: AzureDevOps.WebApi) => Promise<A>,
    ) => Effect.Effect<A, AzureClientError>;
    readonly apis: {
        readonly prs: () => Effect.Effect<
            Array<AzurePullRequest>,
            AzureClientError | AzureDecodeError
        >;
    };
}

export const createAzureClient = Effect.fn("AzureClient.create")(function* () {
    const config = yield* AzureConfig;

    const client = new AzureDevOps.WebApi(
        config.orgUrl,
        AzureDevOps.getBearerHandler(config.accessToken),
    );
    const runWithClient = Effect.fn("AzureClient.use")(
        <A>(run: (client: AzureDevOps.WebApi) => Promise<A>) =>
            Effect.tryPromise({
                try: () => run(client),
                catch: (cause) => new AzureClientError({ cause }),
            }),
    );

    const getRepo = Effect.fn("AzureClient.getRepo")((git: IGitApi) =>
        Effect.tryPromise({
            try: () => git.getRepository(config.repoName, config.projectName),
            catch: (cause) => new AzureClientError({ cause }),
        }),
    );

    const prs = Effect.fn("AzureClient.prs")(function* () {
        const decodePRs = Schema.decodeUnknownEffect(
            Schema.Array(AzurePullRequest),
        );
        const git = yield* runWithClient((client) => client.getGitApi());
        const [repo, connection] = yield* Effect.all(
            [getRepo(git), runWithClient((client) => client.connect())],
            { concurrency: 2 },
        );
        const repoId = repo.id;
        if (!repoId) {
            return yield* new AzureClientError({
                cause: new Error(`Repository ${config.repoName} has no ID`),
            });
        }

        const creatorId = connection.authenticatedUser?.id;
        if (!creatorId) {
            return yield* new AzureClientError({
                cause: new Error("Connection has no authenticated user ID"),
            });
        }

        const pageSize = 100;
        let results = Arr.empty<AzurePullRequest>();
        for (let skip = 0; ; skip += pageSize) {
            const page = yield* runWithClient(() =>
                git.getPullRequests(
                    repoId,
                    { status: PullRequestStatus.All, creatorId },
                    config.projectName,
                    undefined,
                    skip,
                    pageSize,
                ),
            );
            const decoded = yield* decodePRs(
                page.map((pr) => ({
                    id: pr.pullRequestId,
                    title: pr.title,
                    status: pr.status,
                })),
            ).pipe(Effect.mapError((cause) => new AzureDecodeError({ cause })));
            results = Arr.appendAll(results, decoded);
            if (page.length < pageSize) {
                return results;
            }
        }
    });

    const apis = {
        prs,
    };

    return {
        client,
        use: runWithClient,
        apis,
    };
});

export class AzureClient extends Context.Service<
    AzureClient,
    AzureClientService
>()("task-sync-engine/AzureClient") {
    static readonly layer = Layer.effect(AzureClient, createAzureClient());
}
