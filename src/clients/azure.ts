import * as AzureDevOps from "azure-devops-node-api";
import type { IGitApi } from "azure-devops-node-api/GitApi";
import { PullRequestStatus } from "azure-devops-node-api/interfaces/GitInterfaces.js";
import * as Arr from "effect/Array";
import { Context, Effect, Layer, Option, Schema, SchemaGetter } from "effect";
import { AzureConfig } from "../config.ts";

export const AzurePullRequestStatus = Schema.Literals([
    PullRequestStatus.Active,
    PullRequestStatus.Abandoned,
    PullRequestStatus.Completed,
]).transform(["active", "abandoned", "completed"]);
export type AzurePullRequestStatus = typeof AzurePullRequestStatus.Type;

const ticketKeyPattern = /\(([A-Z][A-Z0-9]*-\d+)\)\s*$/;

export const ticketKeyFromTitle = (title: string) =>
    Option.fromUndefinedOr(ticketKeyPattern.exec(title)?.[1]);

export const AzurePullRequest = Schema.Struct({
    id: Schema.Int,
    title: Schema.String,
    status: AzurePullRequestStatus,
}).pipe(
    Schema.decodeTo(
        Schema.Struct({
            id: Schema.Int,
            title: Schema.String,
            ticketKey: Schema.Option(Schema.String),
            status: Schema.toType(AzurePullRequestStatus),
        }),
        {
            decode: SchemaGetter.transform((pr) => ({
                ...pr,
                ticketKey: ticketKeyFromTitle(pr.title),
            })),
            encode: SchemaGetter.transform(({ ticketKey: _, ...pr }) => pr),
        },
    ),
);
export type AzurePullRequest = typeof AzurePullRequest.Type;

export const groupPRsByStatus = (prs: ReadonlyArray<AzurePullRequest>) =>
    Arr.groupBy(prs, (pr) => pr.status);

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
