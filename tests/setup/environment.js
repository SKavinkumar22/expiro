import dotenv from "dotenv";
import fs from "node:fs";

if (!fs.existsSync(".env.test")) {
    throw new Error(
        "Missing .env.test configuration"
    );
}

const testConfig = dotenv.parse(
    fs.readFileSync(".env.test")
);

if (testConfig.NODE_ENV !== "test") {
    throw new Error(
        "Testing requires NODE_ENV=test"
    );
}

if (!testConfig.DATABASE_URL) {
    throw new Error(
        "Test DATABASE_URL is missing"
    );
}

const testUrl = new URL(
    testConfig.DATABASE_URL
);

if (
    !["postgresql:", "postgres:"].includes(testUrl.protocol) ||
    testUrl.pathname !== "/expiro_test_db" ||
    !["localhost", "127.0.0.1"].includes(testUrl.hostname) ||
    (testUrl.port || "5432") !== "5432"
) {
    throw new Error(
        "Unsafe database: automated tests blocked"
    );
}

if (fs.existsSync(".env")) {
    const developmentConfig = dotenv.parse(
        fs.readFileSync(".env")
    );

    if (developmentConfig.DATABASE_URL) {
        const developmentUrl = new URL(
            developmentConfig.DATABASE_URL
        );

        if (
            developmentUrl.pathname === testUrl.pathname
        ) {
            throw new Error(
                "Test and development databases must differ"
            );
        }
    }
}

for (const [key, value] of Object.entries(testConfig)) {
    process.env[key] = value;
}

process.env.NODE_ENV = "test";