import { assert, it } from "@effect/vitest";
import { ConfigProvider, Effect } from "effect";

import { AzureConfig, JiraConfig } from "../src/config.ts";

it.effect("reads the repository and project names from configuration", () =>
    Effect.gen(function* () {
        const config = yield* AzureConfig;
        assert.strictEqual(config.repoName, "example-repo");
        assert.strictEqual(config.projectName, "example-project");
    }).pipe(
        Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromEnv({
                env: {
                    ORG_URL: "https://dev.azure.com/example/",
                    ACCESS_TOKEN: "test-token",
                    REPO_NAME: "example-repo",
                    PROJECT_NAME: "example-project",
                },
            }),
        ),
    ),
);

it.effect("reads the Jira project key from configuration", () =>
    Effect.gen(function* () {
        const config = yield* JiraConfig;
        assert.strictEqual(config.projectKey, "OPS");
    }).pipe(
        Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromEnv({
                env: {
                    JIRA_URL: "https://example.atlassian.net",
                    JIRA_EMAIL: "someone@example.com",
                    JIRA_API_TOKEN: "test-token",
                    JIRA_PROJECT_KEY: "OPS",
                },
            }),
        ),
    ),
);
