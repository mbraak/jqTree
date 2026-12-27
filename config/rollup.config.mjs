import fs from "fs";
import jsonfile from "jsonfile";
import template from "lodash/template.js";
import { babel } from "@rollup/plugin-babel";
import resolve from "@rollup/plugin-node-resolve";
import tsConfigPaths from "rollup-plugin-tsconfig-paths";
import serve from "rollup-plugin-serve";
import terser from "@rollup/plugin-terser";

const getBanner = () => {
    const headerTemplate = fs.readFileSync("./src/header.txt", "utf8");
    const { version } = jsonfile.readFileSync("package.json");

    const data = {
        version,
        year: new Date().getFullYear(),
    };

    const banner = template(headerTemplate)(data);
    return `/*\n${banner}\n*/`;
};

const debugBuild = Boolean(process.env.DEBUG_BUILD);
const devServer = Boolean(process.env.SERVE);
const includeCoverage = Boolean(process.env.COVERAGE);

// The coverage build has its own directory, so it doesn't overwrite the bundle
// that is checked in.
const coverageDirectory = "coverage-build";

const getOutputFile = () => {
    if (debugBuild) {
        return "tree.jquery.debug.js";
    }

    return includeCoverage
        ? `${coverageDirectory}/tree.jquery.js`
        : "tree.jquery.js";
};

const resolvePlugin = resolve({ extensions: [".ts"] });

const babelConfigFile = includeCoverage
    ? "babel.coverage.config.json"
    : "babel.config.json";

const babelPlugin = babel({
    babelHelpers: "bundled",
    configFile: `./config/${babelConfigFile}`,
    extensions: [".ts"],
});

const plugins = [tsConfigPaths(), resolvePlugin, babelPlugin];

if (!debugBuild) {
    const terserPlugin = terser({
        mangle: {
            properties: {
                regex: /^_/,
            },
        },
        output: {
            comments: /@license/,
        },
    });
    plugins.push(terserPlugin);
}

if (devServer) {
    const servePlugin = serve({
        // The first directory that has the file is used
        contentBase: [
            ...(includeCoverage ? [`./${coverageDirectory}`] : []),
            "./devserver",
            "./docs/static",
            "./",
        ],
        port: 8080,
    });
    plugins.push(servePlugin);
}

export default {
    input: "src/tree.jquery.ts",
    output: {
        banner: getBanner(),
        file: getOutputFile(),
        format: "iife",
        globals: {
            jquery: "jQuery",
        },
        name: "jqtree",
        sourcemap: true,
    },
    external: ["jquery"],
    plugins,
};
