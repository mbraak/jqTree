import fs from "fs";
import process from "process";
import serve from "rollup-plugin-serve";

// Without this check, the server would use the tree.jquery.js in the project
// root, which has no coverage and can be older than the source.
if (!fs.existsSync("coverage-build/tree.jquery.js")) {
    console.error(
        "coverage-build/tree.jquery.js is missing: run `pnpm build-with-coverage` first",
    );
    process.exit(1);
}

// Serves the test pages for Playwright. Creating the plugin starts the server.
// The bundle is built before the tests, so rollup doesn't run here: with
// rollup, the server already listens while tree.jquery.js is rewritten, so
// the first tests can load a partial file.
serve({
    contentBase: ["./coverage-build", "./devserver", "./docs/static", "./"],
    port: 8080,
});
