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
    cleanupDatabase,
    disconnectDatabase
} from "../helpers/database.js";

import {
    api,
    uniqueValue,
    createTestUser,
    createTestCategory,
    createTestProduct,
    createTestBatch
} from "../helpers/fixtures.js";

describe("API security and ownership isolation", () => {

    let account;
    let otherAccount;
    let otherCategory;
    let otherProduct;
    let otherBatch;
    let cleanupAllowed = false;

    beforeAll(async () => {
        await assertTestDatabase();

        const counts = await Promise.all([
            prisma.user.count(),
            prisma.category.count(),
            prisma.product.count(),
            prisma.batch.count()
        ]);

        if (counts.some(count => count !== 0)) {
            throw new Error(
                "Test database must be empty before testing"
            );
        }

        cleanupAllowed = true;

        account = await createTestUser();
        otherAccount = await createTestUser();

        otherCategory = await createTestCategory(
            otherAccount.token
        );

        otherProduct = await createTestProduct(
            otherAccount.token,
            otherCategory.id
        );

        otherBatch = await createTestBatch(
            otherAccount.token,
            otherProduct.id,
            { quantity: 100 }
        );
    });

    afterAll(async () => {
        try {
            if (cleanupAllowed) {
                await cleanupDatabase();
            }
        } finally {
            await disconnectDatabase();
        }
    });

    // TEST 1
    it("generates a request tracking ID", async () => {
        const response = await api.get("/api/health");

        expect(response.status).toBe(200);
        expect(response.headers["x-request-id"])
            .toMatch(/^[a-f0-9-]{36}$/i);
    });

    // TEST 2
    it("generates unique request IDs", async () => {
        const first = await api.get("/api/health");
        const second = await api.get("/api/health");

        expect(first.headers["x-request-id"])
            .not.toBe(second.headers["x-request-id"]);
    });

    // TEST 3
    it("prevents MIME type sniffing", async () => {
        const response = await api.get("/api/health");

        expect(response.headers["x-content-type-options"])
            .toBe("nosniff");
    });

    // TEST 4
    it("includes clickjacking protection headers", async () => {
        const response = await api.get("/api/health");

        expect(response.headers["x-frame-options"])
            .toBe("SAMEORIGIN");
    });

    // TEST 5
    it("includes a restrictive content security policy", async () => {
        const response = await api.get("/api/health");

        expect(response.headers["content-security-policy"])
            .toContain("default-src 'none'");
    });

    // TEST 6
    it("hides the Express technology header", async () => {
        const response = await api.get("/api/health");

        expect(response.headers["x-powered-by"])
            .toBeUndefined();
    });

    // TEST 7
    it("prevents caching of API responses", async () => {
        const response = await api.get("/api/health");

        expect(response.headers["cache-control"])
            .toContain("no-store");
    });

    // TEST 8
    it("includes API rate limit headers", async () => {
        const response = await api.get("/api/health");

        expect(response.headers["ratelimit"])
            .toBeTruthy();

        expect(response.headers["ratelimit-policy"])
            .toBeTruthy();
    });

    // TEST 9
    it("allows trusted CORS origins", async () => {
        const response = await api
            .get("/api/health")
            .set("Origin", "http://localhost:3000");

        expect(response.status).toBe(200);

        expect(
            response.headers["access-control-allow-origin"]
        ).toBe("http://localhost:3000");
    });

    // TEST 10
    it("rejects unauthorized CORS origins", async () => {
        const response = await api
            .get("/api/health")
            .set("Origin", "https://untrusted.example");

        expect(response.status).toBe(403);

        expect(
            response.headers["access-control-allow-origin"]
        ).toBeUndefined();
    });

    // TEST 11
    it("supports authorized CORS preflight requests", async () => {
        const response = await api
            .options("/api/products")
            .set("Origin", "http://localhost:3000")
            .set("Access-Control-Request-Method", "POST")
            .set(
                "Access-Control-Request-Headers",
                "authorization,content-type"
            );

        expect(response.status).toBe(204);
    });

    // TEST 12
    it("rejects malformed JSON request bodies", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .set("Content-Type", "application/json")
            .send('{"name":');

        expect(response.status).toBe(400);
    });

    // TEST 13
    it("rejects unsupported content types", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .set("Content-Type", "text/plain")
            .send("Invalid request");

        expect(response.status).toBe(415);
    });

    // TEST 14
    it("rejects array request bodies", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .send([{ name: "Invalid Category" }]);

        expect(response.status).toBe(400);
    });

    // TEST 15
    it("rejects oversized request bodies", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .send({
                name: "Large Request",
                description: "A".repeat(120000)
            });

        expect(response.status).toBe(413);
    });

    // TEST 16
    it("rejects prototype pollution properties", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .set("Content-Type", "application/json")
            .send(
                '{"name":"Test","__proto__":{"polluted":true}}'
            );

        expect(response.status).toBe(400);
        expect({}.polluted).toBeUndefined();
    });

    // TEST 17
    it("rejects excessively nested request bodies", async () => {
        let nested = { value: true };

        for (let index = 0; index < 12; index++) {
            nested = { child: nested };
        }

        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .send({
                name: "Nested Request",
                nested
            });

        expect(response.status).toBe(400);
    });

    // TEST 18
    it("rejects duplicate query parameters", async () => {
        const response = await api
            .get("/api/products?page=1&page=2")
            .set(account.headers);

        expect(response.status).toBe(400);
    });

    // TEST 19
    it("rejects bracket-style query parameters", async () => {
        const response = await api
            .get("/api/products?page%5B%5D=1")
            .set(account.headers);

        expect(response.status).toBe(400);
    });

    // TEST 20
    it("rejects invalid numeric query formats", async () => {
        for (const page of ["1.5", "1e2", "-1", ""]) {
            const response = await api
                .get("/api/products")
                .query({ page })
                .set(account.headers);

            expect(response.status).toBe(400);
        }
    });

    // TEST 21
    it("rejects unknown query parameters", async () => {
        const response = await api
            .get("/api/products")
            .query({ unauthorizedField: "test" })
            .set(account.headers);

        expect(response.status).toBe(400);
    });

    // TEST 22
    it("treats SQL-like search input as ordinary text", async () => {
        const response = await api
            .get("/api/products")
            .query({
                search: "' OR 1=1 --"
            })
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
    });

    // TEST 23
    it("returns sanitized responses for unknown routes", async () => {
        const response = await api
            .get("/api/nonexistent-route");

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);
        expect(response.body.requestId).toBeTruthy();
        expect(response.body.stack).toBeUndefined();
    });

    // TEST 24
    it("protects all private API modules", async () => {
        const paths = [
            "/api/auth/me",
            "/api/categories",
            "/api/products",
            "/api/batches",
            "/api/expiry/expired",
            "/api/expiry/near-expiry",
            "/api/expiry/date-range",
            "/api/expiry/dashboard",
            "/api/expiry/products",
            "/api/expiry/categories",
            "/api/expiry/stock-summary",
            "/api/expiry/fefo",
            "/api/expiry/alerts"
        ];

        for (const path of paths) {
            const response = await api.get(path);

            expect(response.status).toBe(401);
        }
    });

    // TEST 25
    it("prevents user ownership field injection", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .send({
                name: uniqueValue("Category"),
                userId: otherAccount.user.id
            });

        expect(response.status).toBe(400);
    });

    // TEST 26
    it("prevents access to another user's category", async () => {
        const response = await api
            .get(`/api/categories/${otherCategory.id}`)
            .set(account.headers);

        expect(response.status).toBe(404);
    });

    // TEST 27
    it("prevents access to another user's product", async () => {
        const response = await api
            .get(`/api/products/${otherProduct.id}`)
            .set(account.headers);

        expect(response.status).toBe(404);
    });

    // TEST 28
    it("prevents access to another user's batch", async () => {
        const response = await api
            .get(`/api/batches/${otherBatch.id}`)
            .set(account.headers);

        expect(response.status).toBe(404);
    });

    // TEST 29
    it("prevents unauthorized inventory modifications", async () => {
        const response = await api
            .patch(`/api/batches/${otherBatch.id}/stock`)
            .set(account.headers)
            .send({
                operation: "DECREASE",
                quantity: 50
            });

        expect(response.status).toBe(404);

        const stored = await prisma.batch.findUnique({
            where: { id: otherBatch.id }
        });

        expect(stored.quantity).toBe(100);
    });

    // TEST 30
    it("prevents cross-user dashboard data leakage", async () => {
        const response = await api
            .get("/api/expiry/dashboard")
            .set(account.headers);

        expect(response.status).toBe(200);

        const overview = response.body.data.overview;

        expect(overview.totalCategories).toBe(0);
        expect(overview.totalProducts).toBe(0);
        expect(overview.totalBatches).toBe(0);
        expect(overview.totalQuantity).toBe(0);

        const otherResponse = await api
            .get("/api/expiry/dashboard")
            .set(otherAccount.headers);

        expect(otherResponse.status).toBe(200);

        expect(
            otherResponse.body.data.overview.totalQuantity
        ).toBe(100);
    });
});