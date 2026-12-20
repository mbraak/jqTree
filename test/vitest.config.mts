import path from "path";
import { defineConfig } from "vitest/config";

const __dirname = import.meta.dirname;

export default defineConfig({
    resolve: {
        alias: {
            app: path.resolve(__dirname, "../src"),
        },
    },
    test: {
        coverage: {
            // test/types is only type-checked, see test/types/tsconfig.json
            exclude: ["test/types/**"],
            include: ["src/**", "test/**"],
            provider: "istanbul",
            reporter: ["json"],
            reportsDirectory: "js-coverage",
        },
        environment: "jsdom",
        globals: true,
        include: ["test/**/*.{test,spec}.?(c|m)[jt]s?(x)"],

        setupFiles: ["./test/support/setupTests.ts"],
    },
});
