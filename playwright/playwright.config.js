//const { devices } = require("@playwright/test");
import { devices } from "@playwright/test";

const config = {
    globalSetup: "./globalSetup.ts",
    projects: [
        {
            name: "Chromium",
            use: { ...devices["Desktop Chrome"] },
        },
    ],
    testDir: "./",
    webServer: {
        // Only serves the files; run `pnpm build-with-coverage` first. Run
        // node directly instead of through pnpm, so that Playwright can stop
        // the server.
        command: "node config/playwrightServer.mjs",
        cwd: "..",
        port: 8080,
    },
};

export default config;
