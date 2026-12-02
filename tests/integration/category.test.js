import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll
} from "vitest";

import { randomUUID } from "node:crypto";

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
    createTestProduct
} from "../helpers/fixtures.js";

describe("Category management API", () => {

    let account;
    let otherAccount;
    let category;
    let otherCategory;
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

        category = await createTestCategory(
            account.token,
            {
                name: "Groceries",
                description: "Grocery products"
            }
        );

        otherCategory = await createTestCategory(
            otherAccount.token,
            {
                name: "Private Category",
                description: "Another user's category"
            }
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
    it("creates a category successfully", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .send({
                name: uniqueValue("Category"),
                description: "New test category"
            });

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.data.id).toBeTruthy();

        expect(response.body.data.userId)
            .toBe(account.user.id);
    });

    // TEST 2
    it("rejects duplicate category names for the same user", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .send({
                name: category.name
            });

        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
    });

    // TEST 3
    it("allows different users to use the same category name", async () => {
        const response = await api
            .post("/api/categories")
            .set(otherAccount.headers)
            .send({
                name: category.name
            });

        expect(response.status).toBe(201);

        expect(response.body.data.userId)
            .toBe(otherAccount.user.id);
    });

    // TEST 4
    it("rejects category names that are too short", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .send({
                name: "A"
            });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
    });

    // TEST 5
    it("rejects missing category names", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .send({});

        expect(response.status).toBe(400);
    });

    // TEST 6
    it("rejects unauthorized ownership fields", async () => {
        const response = await api
            .post("/api/categories")
            .set(account.headers)
            .send({
                name: uniqueValue("Ownership"),
                userId: otherAccount.user.id
            });

        expect(response.status).toBe(400);
    });

    // TEST 7
    it("returns the authenticated user's categories", async () => {
        const response = await api
            .get("/api/categories")
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toBeInstanceOf(Array);

        expect(
            response.body.data.some(
                item => item.id === category.id
            )
        ).toBe(true);

        expect(
            response.body.data.some(
                item => item.id === otherCategory.id
            )
        ).toBe(false);
    });

    // TEST 8
    it("returns a category by ID", async () => {
        const response = await api
            .get(`/api/categories/${category.id}`)
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.data.id).toBe(category.id);
        expect(response.body.data.name).toBe(category.name);
    });

    // TEST 9
    it("returns 404 for nonexistent categories", async () => {
        const response = await api
            .get(`/api/categories/${randomUUID()}`)
            .set(account.headers);

        expect(response.status).toBe(404);
    });

    // TEST 10
    it("rejects invalid category IDs", async () => {
        const response = await api
            .get("/api/categories/invalid-id")
            .set(account.headers);

        expect(response.status).toBe(400);
    });

    // TEST 11
    it("supports case-insensitive category search", async () => {
        const response = await api
            .get("/api/categories")
            .query({
                search: "gRoCeRiEs"
            })
            .set(account.headers);

        expect(response.status).toBe(200);

        expect(
            response.body.data.some(
                item => item.id === category.id
            )
        ).toBe(true);
    });

    // TEST 12
    it("supports category pagination", async () => {
        const response = await api
            .get("/api/categories")
            .query({
                page: 1,
                limit: 1
            })
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(1);
        expect(response.body.pagination.page).toBe(1);
        expect(response.body.pagination.limit).toBe(1);

        expect(response.body.pagination.total)
            .toBeGreaterThanOrEqual(1);
    });

    // TEST 13
    it("rejects invalid pagination parameters", async () => {
        const response = await api
            .get("/api/categories")
            .query({
                page: 0,
                limit: 101
            })
            .set(account.headers);

        expect(response.status).toBe(400);
    });

    // TEST 14
    it("updates a category successfully", async () => {
        const target = await createTestCategory(
            account.token
        );

        const updatedName = uniqueValue("Updated");

        const response = await api
            .patch(`/api/categories/${target.id}`)
            .set(account.headers)
            .send({
                name: updatedName,
                description: "Updated description"
            });

        expect(response.status).toBe(200);

        expect(response.body.data.name)
            .toBe(updatedName);

        expect(response.body.data.description)
            .toBe("Updated description");
    });

    // TEST 15
    it("rejects empty category updates", async () => {
        const response = await api
            .patch(`/api/categories/${category.id}`)
            .set(account.headers)
            .send({});

        expect(response.status).toBe(400);
    });

    // TEST 16
    it("deletes a category without products", async () => {
        const target = await createTestCategory(
            account.token
        );

        const response = await api
            .delete(`/api/categories/${target.id}`)
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        const deleted = await prisma.category.findUnique({
            where: {
                id: target.id
            }
        });

        expect(deleted).toBeNull();
    });

    // TEST 17
    it("prevents deletion of categories containing products", async () => {
        const target = await createTestCategory(
            account.token
        );

        await createTestProduct(
            account.token,
            target.id
        );

        const response = await api
            .delete(`/api/categories/${target.id}`)
            .set(account.headers);

        expect(response.status).toBe(409);

        const existing = await prisma.category.findUnique({
            where: {
                id: target.id
            }
        });

        expect(existing).not.toBeNull();
    });

    // TEST 18
    it("prevents reading another user's category", async () => {
        const response = await api
            .get(`/api/categories/${otherCategory.id}`)
            .set(account.headers);

        expect(response.status).toBe(404);
    });

    // TEST 19
    it("prevents updating another user's category", async () => {
        const response = await api
            .patch(`/api/categories/${otherCategory.id}`)
            .set(account.headers)
            .send({
                name: "Unauthorized Update"
            });

        expect(response.status).toBe(404);

        const existing = await prisma.category.findUnique({
            where: {
                id: otherCategory.id
            }
        });

        expect(existing.name).toBe(otherCategory.name);
    });

    // TEST 20
    it("prevents deleting another user's category", async () => {
        const response = await api
            .delete(`/api/categories/${otherCategory.id}`)
            .set(account.headers);

        expect(response.status).toBe(404);

        const existing = await prisma.category.findUnique({
            where: {
                id: otherCategory.id
            }
        });

        expect(existing).not.toBeNull();
    });
});