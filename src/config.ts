import { Config } from "effect";

export const AzureConfig = Config.all({
    orgUrl: Config.String("ORG_URL"),
    accessToken: Config.String("ACCESS_TOKEN"),
    repoName: Config.String("REPO_NAME"),
    projectName: Config.String("PROJECT_NAME"),
});

export const JiraConfig = Config.all({
    url: Config.URL("JIRA_URL"),
    email: Config.String("JIRA_EMAIL"),
    apiToken: Config.Redacted("JIRA_API_TOKEN"),
    projectKey: Config.String("JIRA_PROJECT_KEY"),
});
