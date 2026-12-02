import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll
} from "vitest";

import request from "supertest";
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

import app from "../../src/app.js";

describe("Concurrency and database integrity", () => {

    let account;
    let otherAccount;
    let category;
    let otherCategory;
    let product;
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

        category = await createTestCategory(
            account.token
        );

        otherCategory = await createTestCategory(
            otherAccount.token
        );

        product = await createTestProduct(
            account.token,
            category.id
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

    function adjustStock(id, operation, quantity) {
        return request(app)
            .patch(`/api/batches/${id}/stock`)
            .set(account.headers)
            .send({ operation, quantity });
    }

    async function storedQuantity(id) {
        const batch = await prisma.batch.findUnique({
            where: { id }
        });

        return batch.quantity;
    }

    // TEST 1
    it("prevents simultaneous deductions from overselling stock", async () => {
        const batch = await createTestBatch(
            account.token,
            product.id,
            { quantity: 10 }
        );

        const responses = await Promise.all([
            adjustStock(batch.id, "DECREASE", 7),
            adjustStock(batch.id, "DECREASE", 7)
        ]);

        expect(
            responses.map(item => item.status)
                .sort((a, b) => a - b)
        ).toEqual([200, 409]);

        expect(await storedQuantity(batch.id))
            .toBe(3);
    });

    // TEST 2
    it("preserves simultaneous stock increases", async () => {
        const batch = await createTestBatch(
            account.token,
            product.id,
            { quantity: 100 }
        );

        const responses = await Promise.all([
            adjustStock(batch.id, "INCREASE", 20),
            adjustStock(batch.id, "INCREASE", 30),
            adjustStock(batch.id, "INCREASE", 50)
        ]);

        expect(
            responses.every(item => item.status === 200)
        ).toBe(true);

        expect(await storedQuantity(batch.id))
            .toBe(200);
    });

    // TEST 3
    it("preserves valid simultaneous stock deductions", async () => {
        const batch = await createTestBatch(
            account.token,
            product.id,
            { quantity: 100 }
        );

        const responses = await Promise.all([
            adjustStock(batch.id, "DECREASE", 20),
            adjustStock(batch.id, "DECREASE", 30),
            adjustStock(batch.id, "DECREASE", 50)
        ]);

        expect(
            responses.every(item => item.status === 200)
        ).toBe(true);

        expect(await storedQuantity(batch.id))
            .toBe(0);
    });

    // TEST 4
    it("handles simultaneous increases and decreases", async () => {
        const batch = await createTestBatch(
            account.token,
            product.id,
            { quantity: 100 }
        );

        const responses = await Promise.all([
            adjustStock(batch.id, "INCREASE", 50),
            adjustStock(batch.id, "DECREASE", 30)
        ]);

        expect(
            responses.every(item => item.status === 200)
        ).toBe(true);

        expect(await storedQuantity(batch.id))
            .toBe(120);
    });

    // TEST 5
    it("prevents concurrent integer overflow", async () => {
        const batch = await createTestBatch(
            account.token,
            product.id,
            { quantity: MAX_QUANTITY - 5 }
        );

        const responses = await Promise.all([
            adjustStock(batch.id, "INCREASE", 5),
            adjustStock(batch.id, "INCREASE", 5)
        ]);

        expect(
            responses.map(item => item.status)
                .sort((a, b) => a - b)
        ).toEqual([200, 409]);

        expect(await storedQuantity(batch.id))
            .toBe(MAX_QUANTITY);
    });

    // TEST 6
    it("handles ten simultaneous stock deductions", async () => {
        const batch = await createTestBatch(
            account.token,
            product.id,
            { quantity: 50 }
        );

        const responses = await Promise.all(
            Array.from(
                { length: 10 },
                () => adjustStock(
                    batch.id,
                    "DECREASE",
                    10
                )
            )
        );

        expect(
            responses.filter(item => item.status === 200)
                .length
        ).toBe(5);

        expect(
            responses.filter(item => item.status === 409)
                .length
        ).toBe(5);

        expect(await storedQuantity(batch.id))
            .toBe(0);
    });

    // TEST 7
    it("prevents concurrent duplicate category creation", async () => {
        const name = uniqueValue("ConcurrentCategory");

        const responses = await Promise.all([
            request(app)
                .post("/api/categories")
                .set(account.headers)
                .send({ name }),

            request(app)
                .post("/api/categories")
                .set(account.headers)
                .send({ name })
        ]);

        expect(
            responses.map(item => item.status)
                .sort((a, b) => a - b)
        ).toEqual([201, 409]);

        expect(await prisma.category.count({
            where: {
                name,
                userId: account.user.id
            }
        })).toBe(1);
    });

    // TEST 8
    it("prevents concurrent duplicate product creation", async () => {
        const sku = uniqueValue("CONCURRENT")
            .toUpperCase();

        const payload = {
            name: "Concurrent Product",
            sku,
            categoryId: category.id
        };

        const responses = await Promise.all([
            request(app)
                .post("/api/products")
                .set(account.headers)
                .send(payload),

            request(app)
                .post("/api/products")
                .set(account.headers)
                .send(payload)
        ]);

        expect(
            responses.map(item => item.status)
                .sort((a, b) => a - b)
        ).toEqual([201, 409]);

        expect(await prisma.product.count({
            where: {
                sku,
                userId: account.user.id
            }
        })).toBe(1);
    });

    // TEST 9
    it("prevents concurrent duplicate batch creation", async () => {
        const batchNumber = uniqueValue("CONCURRENT")
            .toUpperCase();

        const payload = {
            batchNumber,
            quantity: 100,
            manufactureDate: utcDateOffset(-30),
            expiryDate: utcDateOffset(30),
            productId: product.id
        };

        const responses = await Promise.all([
            request(app)
                .post("/api/batches")
                .set(account.headers)
                .send(payload),

            request(app)
                .post("/api/batches")
                .set(account.headers)
                .send(payload)
        ]);

        expect(
            responses.map(item => item.status)
                .sort((a, b) => a - b)
        ).toEqual([201, 409]);

        expect(await prisma.batch.count({
            where: {
                batchNumber,
                productId: product.id
            }
        })).toBe(1);
    });

    // TEST 10
    it("enforces nonnegative stock at database level", async () => {
        const batch = await createTestBatch(
            account.token,
            product.id,
            { quantity: 100 }
        );

        await expect(
            prisma.batch.update({
                where: { id: batch.id },
                data: { quantity: -1 }
            })
        ).rejects.toThrow();

        expect(await storedQuantity(batch.id))
            .toBe(100);
    });

    // TEST 11
    it("enforces expiry date order at database level", async () => {
        const batch = await createTestBatch(
            account.token,
            product.id
        );

        await expect(
            prisma.batch.update({
                where: { id: batch.id },
                data: {
                    manufactureDate: new Date(
                        "2027-06-01T00:00:00Z"
                    ),
                    expiryDate: new Date(
                        "2027-05-01T00:00:00Z"
                    )
                }
            })
        ).rejects.toThrow();

        const stored = await prisma.batch.findUnique({
            where: { id: batch.id }
        });

        expect(stored.expiryDate.getTime())
            .toBeGreaterThan(
                stored.manufactureDate.getTime()
            );
    });

    // TEST 12
    it("prevents orphan inventory batches", async () => {
        const batchNumber = uniqueValue("ORPHAN");

        await expect(
            prisma.batch.create({
                data: {
                    batchNumber,
                    quantity: 10,
                    expiryDate: new Date(
                        "2027-12-01T00:00:00Z"
                    ),
                    productId: randomUUID()
                }
            })
        ).rejects.toThrow();

        expect(await prisma.batch.count({
            where: { batchNumber }
        })).toBe(0);
    });

    // TEST 13
    it("enforces category ownership at database level", async () => {
        const sku = uniqueValue("INVALID-OWNER");

        await expect(
            prisma.product.create({
                data: {
                    name: "Invalid Ownership Product",
                    sku,
                    userId: account.user.id,
                    categoryId: otherCategory.id
                }
            })
        ).rejects.toThrow();

        expect(await prisma.product.count({
            where: {
                sku,
                userId: account.user.id
            }
        })).toBe(0);
    });

    // TEST 14
    it("prevents direct deletion of products containing batches", async () => {
        const target = await createTestProduct(
            account.token,
            category.id
        );

        const batch = await createTestBatch(
            account.token,
            target.id,
            { quantity: 0 }
        );

        await expect(
            prisma.product.delete({
                where: { id: target.id }
            })
        ).rejects.toThrow();

        expect(await prisma.product.findUnique({
            where: { id: target.id }
        })).not.toBeNull();

        expect(await prisma.batch.findUnique({
            where: { id: batch.id }
        })).not.toBeNull();
    });

    // TEST 15
    it("calculates inventory totals beyond integer limits", async () => {
        const target = await createTestProduct(
            account.token,
            category.id
        );

        await createTestBatch(
            account.token,
            target.id,
            { quantity: MAX_QUANTITY }
        );

        await createTestBatch(
            account.token,
            target.id,
            { quantity: MAX_QUANTITY }
        );

        const response = await api
            .get(`/api/products/${target.id}/inventory`)
            .set(account.headers);

        expect(response.status).toBe(200);

        expect(response.body.data.inventory.totalBatches)
            .toBe(2);

        expect(response.body.data.inventory.totalQuantity)
            .toBe(4294967294);
    });
});
