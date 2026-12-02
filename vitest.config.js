import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",

        include: [
            "tests/**/*.test.js"
        ],

        setupFiles: [
            "./tests/setup/environment.js"
        ],

        fileParallelism: false,

        testTimeout: 30000,

        hookTimeout: 30000,

        clearMocks: true,

        restoreMocks: true,

        coverage: {
            provider: "v8",

            reporter: [
                "text",
                "html",
                "json-summary"
            ],

            reportsDirectory: "./coverage",

            include: [
                "src/**/*.js"
            ],

            exclude: [
                "src/server.js"
            ]
        }
    }
});