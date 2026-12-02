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
    utcDateOffset,
    createTestUser,
    createTestCategory,
    createTestProduct,
    createTestBatch
} from "../helpers/fixtures.js";

describe("Batch management and stock adjustment API", () => {

    let account;
    let otherAccount;
    let product;
    let secondProduct;
    let otherProduct;
    let batch;
    let otherBatch;
    let cleanupAllowed = false;

    const MAX_QUANTITY = 2147483647;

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

        const category = await createTestCategory(
            account.token
        );

        const otherCategory = await createTestCategory(
            otherAccount.token
        );

        product = await createTestProduct(
            account.token,
            category.id,
            { name: "Premium Rice" }
        );

        secondProduct = await createTestProduct(
            account.token,
            category.id,
            { name: "Wheat Flour" }
        );

        otherProduct = await createTestProduct(
            otherAccount.token,
            otherCategory.id
        );

        batch = await createTestBatch(
            account.token,
            product.id,
            {
                batchNumber: "RICE-B001",
                quantity: 100
            }
        );

        otherBatch = await createTestBatch(
            otherAccount.token,
            otherProduct.id,
            {
                batchNumber: "PRIVATE-B001",
                quantity: 50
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

    function batchPayload(overrides = {}) {
        return {
            batchNumber: uniqueValue("BATCH"),
            quantity: 100,
            manufactureDate: utcDateOffset(-30),
            expiryDate: utcDateOffset(30),
            productId: product.id,
            ...overrides
        };
    }

    function adjustStock(id, operation, quantity) {
        return api
            .patch(`/api/batches/${id}/stock`)
            .set(account.headers)
            .send({ operation, quantity });
    }

    // TEST 1
    it("creates an inventory batch successfully", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload());

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.data.id).toBeTruthy();
        expect(response.body.data.quantity).toBe(100);
        expect(response.body.data.productId)
            .toBe(product.id);
    });

    // TEST 2
    it("normalizes batch numbers to uppercase", async () => {
        const target = await createTestBatch(
            account.token,
            product.id,
            {
                batchNumber: uniqueValue("lowercase")
                    .toLowerCase()
            }
        );

        expect(target.batchNumber)
            .toBe(target.batchNumber.toUpperCase());
    });

    // TEST 3
    it("rejects duplicate batch numbers for the same product", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                batchNumber: batch.batchNumber
            }));

        expect(response.status).toBe(409);
    });

    // TEST 4
    it("rejects lowercase duplicate batch numbers", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                batchNumber: batch.batchNumber.toLowerCase()
            }));

        expect(response.status).toBe(409);
    });

    // TEST 5
    it("allows the same batch number for different products", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                batchNumber: batch.batchNumber,
                productId: secondProduct.id
            }));

        expect(response.status).toBe(201);
    });

    // TEST 6
    it("rejects negative batch quantities", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                quantity: -10
            }));

        expect(response.status).toBe(400);
    });

    // TEST 7
    it("rejects fractional batch quantities", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                quantity: 10.5
            }));

        expect(response.status).toBe(400);
    });

    // TEST 8
    it("allows zero-stock batches", async () => {
        const target = await createTestBatch(
            account.token,
            product.id,
            { quantity: 0 }
        );

        expect(target.quantity).toBe(0);
    });

    // TEST 9
    it("rejects invalid calendar dates", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                expiryDate: "2026-02-30"
            }));

        expect(response.status).toBe(400);
    });

    // TEST 10
    it("rejects expiry dates before manufacture dates", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                manufactureDate: utcDateOffset(10),
                expiryDate: utcDateOffset(5)
            }));

        expect(response.status).toBe(400);
    });

    // TEST 11
    it("rejects identical manufacture and expiry dates", async () => {
        const date = utcDateOffset(0);

        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                manufactureDate: date,
                expiryDate: date
            }));

        expect(response.status).toBe(400);
    });

    // TEST 12
    it("allows recording already expired inventory", async () => {
        const target = await createTestBatch(
            account.token,
            product.id,
            {
                manufactureDate: utcDateOffset(-60),
                expiryDate: utcDateOffset(-1)
            }
        );

        expect(target.id).toBeTruthy();
    });

    // TEST 13
    it("returns 404 for nonexistent products", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                productId: randomUUID()
            }));

        expect(response.status).toBe(404);
    });

    // TEST 14
    it("prevents batch creation under another user's product", async () => {
        const response = await api
            .post("/api/batches")
            .set(account.headers)
            .send(batchPayload({
                productId: otherProduct.id
            }));

        expect(response.status).toBe(404);
    });

    // TEST 15
    it("lists only the authenticated user's batches", async () => {
        const response = await api
            .get("/api/batches")
            .query({ limit: 100 })
            .set(account.headers);

        expect(response.status).toBe(200);

        expect(
            response.body.data.some(
                item => item.id === batch.id
            )
        ).toBe(true);

        expect(
            response.body.data.every(
                item => item.id !== otherBatch.id
            )
        ).toBe(true);
    });

    // TEST 16
    it("returns batch details by ID", async () => {
        const response = await api
            .get(`/api/batches/${batch.id}`)
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.data.id).toBe(batch.id);
        expect(response.body.data.batchNumber)
            .toBe(batch.batchNumber);
    });

    // TEST 17
    it("rejects invalid batch IDs", async () => {
        const response = await api
            .get("/api/batches/invalid-id")
            .set(account.headers);

        expect(response.status).toBe(400);
    });

    // TEST 18
    it("supports batch number search", async () => {
        const response = await api
            .get("/api/batches")
            .query({ search: "rice-b001" })
            .set(account.headers);

        expect(response.status).toBe(200);

        expect(
            response.body.data.some(
                item => item.id === batch.id
            )
        ).toBe(true);
    });

    // TEST 19
    it("supports product filtering", async () => {
        const response = await api
            .get("/api/batches")
            .query({
                productId: product.id,
                limit: 100
            })
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.data.length)
            .toBeGreaterThan(0);

        expect(
            response.body.data.every(
                item => item.productId === product.id
            )
        ).toBe(true);
    });

    // TEST 20
    it("supports batch pagination", async () => {
        const response = await api
            .get("/api/batches")
            .query({ page: 1, limit: 1 })
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(1);
        expect(response.body.pagination.page).toBe(1);
        expect(response.body.pagination.limit).toBe(1);
    });

    // TEST 21
    it("returns batches in earliest-expiry-first order", async () => {
        const response = await api
            .get("/api/batches")
            .query({ limit: 100 })
            .set(account.headers);

        expect(response.status).toBe(200);

        const dates = response.body.data.map(
            item => new Date(item.expiryDate).getTime()
        );

        expect(dates.length).toBeGreaterThan(1);

        expect(dates).toEqual(
            [...dates].sort((a, b) => a - b)
        );
    });

    // TEST 22
    it("updates batch information successfully", async () => {
        const target = await createTestBatch(
            account.token,
            product.id
        );

        const newNumber = uniqueValue("UPDATED")
            .toUpperCase();

        const response = await api
            .patch(`/api/batches/${target.id}`)
            .set(account.headers)
            .send({
                batchNumber: newNumber,
                expiryDate: utcDateOffset(60)
            });

        expect(response.status).toBe(200);
        expect(response.body.data.batchNumber)
            .toBe(newNumber);

        expect(
            response.body.data.expiryDate.slice(0, 10)
        ).toBe(utcDateOffset(60));
    });

    // TEST 23
    it("rejects direct quantity updates", async () => {
        const response = await api
            .patch(`/api/batches/${batch.id}`)
            .set(account.headers)
            .send({ quantity: 500 });

        expect(response.status).toBe(400);
    });

    // TEST 24
    it("rejects batch reassignment to another product", async () => {
        const response = await api
            .patch(`/api/batches/${batch.id}`)
            .set(account.headers)
            .send({
                productId: secondProduct.id
            });

        expect(response.status).toBe(400);
    });

    // TEST 25
    it("rejects date updates that conflict with stored dates", async () => {
        const response = await api
            .patch(`/api/batches/${batch.id}`)
            .set(account.headers)
            .send({
                expiryDate: utcDateOffset(-60)
            });

        expect(response.status).toBe(400);
    });

    // TEST 26
    it("increases stock accurately", async () => {
        const target = await createTestBatch(
            account.token,
            product.id,
            { quantity: 100 }
        );

        const response = await adjustStock(
            target.id,
            "INCREASE",
            50
        );

        expect(response.status).toBe(200);
        expect(response.body.data.quantity).toBe(150);

        const stored = await prisma.batch.findUnique({
            where: { id: target.id }
        });

        expect(stored.quantity).toBe(150);
    });

    // TEST 27
    it("decreases stock accurately", async () => {
        const target = await createTestBatch(
            account.token,
            product.id,
            { quantity: 100 }
        );

        const response = await adjustStock(
            target.id,
            "DECREASE",
            30
        );

        expect(response.status).toBe(200);
        expect(response.body.data.quantity).toBe(70);
    });

    // TEST 28
    it("prevents stock from becoming negative", async () => {
        const target = await createTestBatch(
            account.token,
            product.id,
            { quantity: 10 }
        );

        const response = await adjustStock(
            target.id,
            "DECREASE",
            20
        );

        expect(response.status).toBe(409);

        const stored = await prisma.batch.findUnique({
            where: { id: target.id }
        });

        expect(stored.quantity).toBe(10);
    });

    // TEST 29
    it("prevents PostgreSQL integer overflow", async () => {
        const target = await createTestBatch(
            account.token,
            product.id,
            { quantity: MAX_QUANTITY }
        );

        const response = await adjustStock(
            target.id,
            "INCREASE",
            1
        );

        expect(response.status).toBe(409);

        const stored = await prisma.batch.findUnique({
            where: { id: target.id }
        });

        expect(stored.quantity).toBe(MAX_QUANTITY);
    });

    // TEST 30
    it("rejects invalid stock adjustment quantities", async () => {
        for (const quantity of [0, -1, 1.5]) {
            const response = await adjustStock(
                batch.id,
                "INCREASE",
                quantity
            );

            expect(response.status).toBe(400);
        }
    });

    // TEST 31
    it("rejects unsupported stock operations", async () => {
        const response = await adjustStock(
            batch.id,
            "REPLACE",
            10
        );

        expect(response.status).toBe(400);
    });

    // TEST 32
    it("prevents deletion of batches containing stock", async () => {
        const response = await api
            .delete(`/api/batches/${batch.id}`)
            .set(account.headers);

        expect(response.status).toBe(409);

        const stored = await prisma.batch.findUnique({
            where: { id: batch.id }
        });

        expect(stored).not.toBeNull();
    });

    // TEST 33
    it("allows deletion of zero-stock batches", async () => {
        const target = await createTestBatch(
            account.token,
            product.id,
            { quantity: 0 }
        );

        const response = await api
            .delete(`/api/batches/${target.id}`)
            .set(account.headers);

        expect(response.status).toBe(200);

        const stored = await prisma.batch.findUnique({
            where: { id: target.id }
        });

        expect(stored).toBeNull();

        const read = await api
            .get(`/api/batches/${target.id}`)
            .set(account.headers);

        expect(read.status).toBe(404);
    });

    // TEST 34
    it("prevents cross-user batch access and modification", async () => {
        const path = `/api/batches/${otherBatch.id}`;

        const read = await api
            .get(path)
            .set(account.headers);

        const update = await api
            .patch(path)
            .set(account.headers)
            .send({
                batchNumber: "UNAUTHORIZED"
            });

        const remove = await api
            .delete(path)
            .set(account.headers);

        expect(read.status).toBe(404);
        expect(update.status).toBe(404);
        expect(remove.status).toBe(404);

        const stored = await prisma.batch.findUnique({
            where: { id: otherBatch.id }
        });

        expect(stored).not.toBeNull();
        expect(stored.batchNumber)
            .toBe(otherBatch.batchNumber);
    });

    // TEST 35
    it("prevents cross-user stock adjustments", async () => {
        const response = await adjustStock(
            otherBatch.id,
            "DECREASE",
            10
        );

        expect(response.status).toBe(404);

        const stored = await prisma.batch.findUnique({
            where: { id: otherBatch.id }
        });

        expect(stored.quantity).toBe(50);
    });
});