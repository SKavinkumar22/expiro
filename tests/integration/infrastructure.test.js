import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll
} from "vitest";

import {
    prisma,
    assertTestDatabase,
    disconnectDatabase
} from "../helpers/database.js";

import {
    api,
    uniqueValue,
    utcDateOffset
} from "../helpers/fixtures.js";

describe("Expiro testing infrastructure", () => {

    beforeAll(async () => {
        await assertTestDatabase();
    });

    afterAll(async () => {
        await disconnectDatabase();
    });

    // TEST 1
    it("runs in test environment", () => {
        expect(process.env.NODE_ENV)
            .toBe("test");
    });

    // TEST 2
    it("uses the isolated test database URL", () => {
        const url = new URL(
            process.env.DATABASE_URL
        );

        expect(url.pathname)
            .toBe("/expiro_test_db");
    });

    // TEST 3
    it("connects to the correct PostgreSQL database", async () => {
        const result = await prisma.$queryRaw`
            SELECT current_database() AS name
        `;

        expect(result[0].name)
            .toBe("expiro_test_db");
    });

    // TEST 4
    it("has a working user table", async () => {
        const count = await prisma.user.count();

        expect(count)
            .toBeGreaterThanOrEqual(0);
    });

    // TEST 5
    it("has a working category table", async () => {
        const count = await prisma.category.count();

        expect(count)
            .toBeGreaterThanOrEqual(0);
    });

    // TEST 6
    it("has a working product table", async () => {
        const count = await prisma.product.count();

        expect(count)
            .toBeGreaterThanOrEqual(0);
    });

    // TEST 7
    it("has a working batch table", async () => {
        const count = await prisma.batch.count();

        expect(count)
            .toBeGreaterThanOrEqual(0);
    });

    // TEST 8
    it("returns a healthy API response", async () => {
        const response = await api
            .get("/api/health");

        expect(response.status)
            .toBe(200);

        expect(response.body.success)
            .toBe(true);

        expect(response.body.status)
            .toBe("healthy");
    });

    // TEST 9
    it("returns the API welcome response", async () => {
        const response = await api.get("/");

        expect(response.status)
            .toBe(200);

        expect(response.body.success)
            .toBe(true);
    });

    // TEST 10
    it("rejects unauthenticated product requests", async () => {
        const response = await api
            .get("/api/products");

        expect(response.status)
            .toBe(401);
    });

    // TEST 11
    it("generates unique fixture values", () => {
        expect(uniqueValue())
            .not.toBe(uniqueValue());
    });

    // TEST 12
    it("generates valid UTC date strings", () => {
        expect(utcDateOffset(0))
            .toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
});