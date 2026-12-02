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
    createTestProduct,
    createTestBatch
} from "../helpers/fixtures.js";

describe("Product management API", () => {

    let account;
    let otherAccount;
    let category;
    let secondCategory;
    let otherCategory;
    let product;
    let otherProduct;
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
            { name: "Groceries" }
        );

        secondCategory = await createTestCategory(
            account.token,
            { name: "Beverages" }
        );

        otherCategory = await createTestCategory(
            otherAccount.token
        );

        product = await createTestProduct(
            account.token,
            category.id,
            {
                name: "Premium Rice 1kg",
                sku: "RICE-001"
            }
        );

        otherProduct = await createTestProduct(
            otherAccount.token,
            otherCategory.id,
            {
                name: "Private Product",
                sku: "PRIVATE-001"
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
    it("creates a product successfully", async () => {
        const response = await api
            .post("/api/products")
            .set(account.headers)
            .send({
                name: "Wheat Flour",
                sku: uniqueValue("WHEAT"),
                categoryId: category.id
            });

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.data.id).toBeTruthy();
        expect(response.body.data.userId)
            .toBe(account.user.id);
        expect(response.body.data.categoryId)
            .toBe(category.id);
    });

    // TEST 2
    it("normalizes product SKU to uppercase", async () => {
        const target = await createTestProduct(
            account.token,
            category.id,
            { sku: uniqueValue("lowercase").toLowerCase() }
        );

        expect(target.sku)
            .toBe(target.sku.toUpperCase());
    });

    // TEST 3
    it("rejects duplicate SKUs for the same user", async () => {
        const response = await api
            .post("/api/products")
            .set(account.headers)
            .send({
                name: "Duplicate Rice",
                sku: product.sku,
                categoryId: category.id
            });

        expect(response.status).toBe(409);
    });

    // TEST 4
    it("rejects case-insensitive duplicate SKUs", async () => {
        const response = await api
            .post("/api/products")
            .set(account.headers)
            .send({
                name: "Duplicate Rice",
                sku: product.sku.toLowerCase(),
                categoryId: category.id
            });

        expect(response.status).toBe(409);
    });

    // TEST 5
    it("allows different users to share the same SKU", async () => {
        const response = await api
            .post("/api/products")
            .set(otherAccount.headers)
            .send({
                name: "Another Rice Product",
                sku: product.sku,
                categoryId: otherCategory.id
            });

        expect(response.status).toBe(201);
        expect(response.body.data.userId)
            .toBe(otherAccount.user.id);
    });

    // TEST 6
    it("rejects invalid product names", async () => {
        const response = await api
            .post("/api/products")
            .set(account.headers)
            .send({
                name: "A",
                sku: uniqueValue("SKU"),
                categoryId: category.id
            });

        expect(response.status).toBe(400);
    });

    // TEST 7
    it("rejects invalid SKU characters", async () => {
        const response = await api
            .post("/api/products")
            .set(account.headers)
            .send({
                name: "Invalid SKU Product",
                sku: "INVALID SKU!",
                categoryId: category.id
            });

        expect(response.status).toBe(400);
    });

    // TEST 8
    it("rejects missing required fields", async () => {
        const response = await api
            .post("/api/products")
            .set(account.headers)
            .send({});

        expect(response.status).toBe(400);
    });

    // TEST 9
    it("rejects nonexistent category relationships", async () => {
        const response = await api
            .post("/api/products")
            .set(account.headers)
            .send({
                name: "Invalid Category Product",
                sku: uniqueValue("SKU"),
                categoryId: randomUUID()
            });

        expect(response.status).toBe(404);
    });

    // TEST 10
    it("prevents creation under another user's category", async () => {
        const response = await api
            .post("/api/products")
            .set(account.headers)
            .send({
                name: "Unauthorized Product",
                sku: uniqueValue("SKU"),
                categoryId: otherCategory.id
            });

        expect(response.status).toBe(404);
    });

    // TEST 11
    it("returns only the authenticated user's products", async () => {
        const response = await api
            .get("/api/products")
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.data)
            .toBeInstanceOf(Array);

        expect(
            response.body.data.some(
                item => item.id === product.id
            )
        ).toBe(true);

        expect(
            response.body.data.every(
                item => item.userId === account.user.id
            )
        ).toBe(true);
    });

    // TEST 12
    it("returns a product by ID", async () => {
        const response = await api
            .get(`/api/products/${product.id}`)
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.data.id)
            .toBe(product.id);
        expect(response.body.data.sku)
            .toBe(product.sku);
    });

    // TEST 13
    it("returns 404 for nonexistent products", async () => {
        const response = await api
            .get(`/api/products/${randomUUID()}`)
            .set(account.headers);

        expect(response.status).toBe(404);
    });

    // TEST 14
    it("rejects invalid product IDs", async () => {
        const response = await api
            .get("/api/products/invalid-id")
            .set(account.headers);

        expect(response.status).toBe(400);
    });

    // TEST 15
    it("supports case-insensitive product search", async () => {
        const response = await api
            .get("/api/products")
            .query({ search: "pReMiUm RiCe" })
            .set(account.headers);

        expect(response.status).toBe(200);

        expect(
            response.body.data.some(
                item => item.id === product.id
            )
        ).toBe(true);
    });

    // TEST 16
    it("supports filtering products by category", async () => {
        const target = await createTestProduct(
            account.token,
            secondCategory.id
        );

        const response = await api
            .get("/api/products")
            .query({
                categoryId: secondCategory.id
            })
            .set(account.headers);

        expect(response.status).toBe(200);

        expect(
            response.body.data.some(
                item => item.id === target.id
            )
        ).toBe(true);

        expect(
            response.body.data.every(
                item => item.categoryId === secondCategory.id
            )
        ).toBe(true);
    });

    // TEST 17
    it("supports product pagination", async () => {
        const response = await api
            .get("/api/products")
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

    // TEST 18
    it("rejects invalid pagination parameters", async () => {
        const response = await api
            .get("/api/products")
            .query({
                page: 0,
                limit: 101
            })
            .set(account.headers);

        expect(response.status).toBe(400);
    });

    // TEST 19
    it("updates product information and category", async () => {
        const target = await createTestProduct(
            account.token,
            category.id
        );

        const response = await api
            .patch(`/api/products/${target.id}`)
            .set(account.headers)
            .send({
                name: "Updated Product",
                description: "Updated description",
                categoryId: secondCategory.id
            });

        expect(response.status).toBe(200);
        expect(response.body.data.name)
            .toBe("Updated Product");
        expect(response.body.data.description)
            .toBe("Updated description");
        expect(response.body.data.categoryId)
            .toBe(secondCategory.id);
    });

    // TEST 20
    it("prevents reassignment to another user's category", async () => {
        const response = await api
            .patch(`/api/products/${product.id}`)
            .set(account.headers)
            .send({
                categoryId: otherCategory.id
            });

        expect(response.status).toBe(404);

        const stored = await prisma.product.findUnique({
            where: { id: product.id }
        });

        expect(stored.categoryId).toBe(category.id);
    });

    // TEST 21
    it("deletes products without inventory batches", async () => {
        const target = await createTestProduct(
            account.token,
            category.id
        );

        const response = await api
            .delete(`/api/products/${target.id}`)
            .set(account.headers);

        expect(response.status).toBe(200);

        const stored = await prisma.product.findUnique({
            where: { id: target.id }
        });

        expect(stored).toBeNull();
    });

    // TEST 22
    it("prevents deletion of products containing batches", async () => {
        const target = await createTestProduct(
            account.token,
            category.id
        );

        await createTestBatch(
            account.token,
            target.id,
            { quantity: 0 }
        );

        const response = await api
            .delete(`/api/products/${target.id}`)
            .set(account.headers);

        expect(response.status).toBe(409);

        const stored = await prisma.product.findUnique({
            where: { id: target.id }
        });

        expect(stored).not.toBeNull();
    });

    // TEST 23
    it("prevents reading, updating and deleting another user's product", async () => {
        const path = `/api/products/${otherProduct.id}`;

        const read = await api
            .get(path)
            .set(account.headers);

        const update = await api
            .patch(path)
            .set(account.headers)
            .send({ name: "Unauthorized Update" });

        const remove = await api
            .delete(path)
            .set(account.headers);

        expect(read.status).toBe(404);
        expect(update.status).toBe(404);
        expect(remove.status).toBe(404);

        const stored = await prisma.product.findUnique({
            where: { id: otherProduct.id }
        });

        expect(stored).not.toBeNull();
        expect(stored.name).toBe(otherProduct.name);
    });

    // TEST 24
    it("returns accurate product inventory totals", async () => {
        const target = await createTestProduct(
            account.token,
            category.id
        );

        await createTestBatch(
            account.token,
            target.id,
            { quantity: 100 }
        );

        await createTestBatch(
            account.token,
            target.id,
            { quantity: 150 }
        );

        await createTestBatch(
            account.token,
            target.id,
            { quantity: 0 }
        );

        const response = await api
            .get(`/api/products/${target.id}/inventory`)
            .set(account.headers);

        expect(response.status).toBe(200);

        expect(response.body.data.inventory.totalBatches)
            .toBe(3);

        expect(response.body.data.inventory.totalQuantity)
            .toBe(250);
    });

    // TEST 25
    it("prevents access to another user's inventory summary", async () => {
        const response = await api
            .get(`/api/products/${otherProduct.id}/inventory`)
            .set(account.headers);

        expect(response.status).toBe(404);
    });
});