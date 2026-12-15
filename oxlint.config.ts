import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: cloudflare.ignorePatterns,
    rules: {
        // Effect modules are imported as namespaces: `import * as Option from "effect/Option"`.
        "import/no-namespace": "off",
    },
});
