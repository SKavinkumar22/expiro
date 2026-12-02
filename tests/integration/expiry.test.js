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
    utcDateOffset,
    createTestUser,
    createTestCategory,
    createTestProduct,
    createTestBatch
} from "../helpers/fixtures.js";

describe("Expiry analytics and FEFO API", () => {

    let account;
    let otherAccount;
    let category;
    let product;
    let emptyProduct;
    let otherProduct;
    let otherBatch;
    let cleanupAllowed = false;

    const batches = {};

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
            { name: "Expiry Test Category" }
        );

        product = await createTestProduct(
            account.token,
            category.id,
            { name: "Expiry Test Product" }
        );

        emptyProduct = await createTestProduct(
            account.token,
            category.id,
            { name: "Empty Product" }
        );

        const otherCategory = await createTestCategory(
            otherAccount.token
        );

        otherProduct = await createTestProduct(
            otherAccount.token,
            otherCategory.id
        );

        const fixtures = [
            ["expired", "TEST-EXPIRED", -1, 10],
            ["today", "TEST-TODAY", 0, 20],
            ["critical1", "TEST-CRITICAL-1", 1, 30],
            ["critical7", "TEST-CRITICAL-7", 7, 40],
            ["near8", "TEST-NEAR-8", 8, 50],
            ["near30", "TEST-NEAR-30", 30, 60],
            ["safe", "TEST-SAFE", 31, 70],
            ["zero", "TEST-ZERO", 2, 0]
        ];

        for (const [
            key,
            batchNumber,
            days,
            quantity
        ] of fixtures) {

            batches[key] = await createTestBatch(
                account.token,
                product.id,
                {
                    batchNumber,
                    quantity,
                    manufactureDate: utcDateOffset(-90),
                    expiryDate: utcDateOffset(days)
                }
            );
        }

        otherBatch = await createTestBatch(
            otherAccount.token,
            otherProduct.id,
            {
                batchNumber: "PRIVATE-EXPIRED",
                quantity: 999,
                manufactureDate: utcDateOffset(-90),
                expiryDate: utcDateOffset(-5)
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

    function getExpiry(path, query = {}) {
        return api
            .get(`/api/expiry/${path}`)
            .query(query)
            .set(account.headers);
    }

    // TEST 1
    it("returns expired inventory correctly", async () => {
        const response = await getExpiry("expired");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.length).toBe(1);
        expect(response.body.data[0].id)
            .toBe(batches.expired.id);
        expect(response.body.data[0].expiryStatus)
            .toBe("EXPIRED");
    });

    // TEST 2
    it("calculates expired inventory totals", async () => {
        const response = await getExpiry("expired");

        expect(response.status).toBe(200);
        expect(response.body.summary.totalExpiredBatches)
            .toBe(1);
        expect(response.body.summary.totalExpiredQuantity)
            .toBe(10);
    });

    // TEST 3
    it("returns inventory expiring within thirty days", async () => {
        const response = await getExpiry("near-expiry");

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(5);

        expect(
            response.body.data.every(
                item => item.daysRemaining >= 0 &&
                        item.daysRemaining <= 30
            )
        ).toBe(true);
    });

    // TEST 4
    it("calculates near-expiry inventory totals", async () => {
        const response = await getExpiry("near-expiry");

        expect(response.status).toBe(200);

        expect(response.body.summary.totalNearExpiryBatches)
            .toBe(5);

        expect(response.body.summary.totalNearExpiryQuantity)
            .toBe(200);
    });

    // TEST 5
    it("supports custom seven-day expiry windows", async () => {
        const response = await getExpiry(
            "near-expiry",
            { days: 7 }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(3);

        expect(response.body.summary.totalNearExpiryQuantity)
            .toBe(90);
    });

    // TEST 6
    it("supports today's expiry window", async () => {
        const response = await getExpiry(
            "near-expiry",
            { days: 0 }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(1);
        expect(response.body.data[0].id)
            .toBe(batches.today.id);
    });

    // TEST 7
    it("optionally includes zero-stock batches", async () => {
        const response = await getExpiry(
            "near-expiry",
            { includeZeroStock: "true" }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(6);

        expect(
            response.body.data.some(
                item => item.id === batches.zero.id
            )
        ).toBe(true);

        expect(response.body.summary.totalNearExpiryQuantity)
            .toBe(200);
    });

    // TEST 8
    it("supports inclusive expiry date range filtering", async () => {
        const response = await getExpiry(
            "date-range",
            {
                startDate: utcDateOffset(0),
                endDate: utcDateOffset(7)
            }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(3);

        expect(response.body.summary.totalMatchingQuantity)
            .toBe(90);
    });

    // TEST 9
    it("rejects reversed date ranges", async () => {
        const response = await getExpiry(
            "date-range",
            {
                startDate: utcDateOffset(10),
                endDate: utcDateOffset(1)
            }
        );

        expect(response.status).toBe(400);
    });

    // TEST 10
    it("rejects invalid expiry window parameters", async () => {
        for (const days of [-1, 366, 1.5]) {
            const response = await getExpiry(
                "near-expiry",
                { days }
            );

            expect(response.status).toBe(400);
        }
    });

    // TEST 11
    it("returns accurate dashboard inventory totals", async () => {
        const response = await getExpiry("dashboard");

        expect(response.status).toBe(200);

        const overview = response.body.data.overview;

        expect(overview.totalCategories).toBe(1);
        expect(overview.totalProducts).toBe(2);
        expect(overview.totalBatches).toBe(8);
        expect(overview.totalQuantity).toBe(280);
        expect(overview.activeBatches).toBe(7);
        expect(overview.zeroStockBatches).toBe(1);
        expect(overview.productsWithoutStock).toBe(1);
    });

    // TEST 12
    it("returns accurate dashboard expiry breakdown", async () => {
        const response = await getExpiry("dashboard");

        expect(response.status).toBe(200);

        const breakdown =
            response.body.data.expiryBreakdown;

        expect(breakdown.EXPIRED.quantity).toBe(10);
        expect(breakdown.EXPIRING_TODAY.quantity).toBe(20);
        expect(breakdown.CRITICAL.quantity).toBe(70);
        expect(breakdown.NEAR_EXPIRY.quantity).toBe(110);
        expect(breakdown.SAFE.quantity).toBe(70);
    });

    // TEST 13
    it("calculates dashboard inventory risk accurately", async () => {
        const response = await getExpiry("dashboard");

        expect(response.status).toBe(200);

        expect(response.body.data.risk.atRiskQuantity)
            .toBe(210);

        expect(response.body.data.risk.atRiskPercentage)
            .toBe(75);
    });

    // TEST 14
    it("supports upcoming expiry limits", async () => {
        const response = await getExpiry(
            "dashboard",
            { upcomingLimit: 2 }
        );

        expect(response.status).toBe(200);

        expect(response.body.data.upcomingExpiries.length)
            .toBe(2);
    });

    // TEST 15
    it("returns accurate product expiry analytics", async () => {
        const response = await getExpiry(
            "products",
            { productId: product.id }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(1);

        const result = response.body.data[0];

        expect(result.product.id).toBe(product.id);
        expect(result.inventory.totalBatches).toBe(8);
        expect(result.inventory.totalQuantity).toBe(280);
        expect(result.inventory.atRiskQuantity).toBe(210);
    });

    // TEST 16
    it("includes products without inventory", async () => {
        const response = await getExpiry(
            "products",
            { productId: emptyProduct.id }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(1);

        const inventory =
            response.body.data[0].inventory;

        expect(inventory.totalBatches).toBe(0);
        expect(inventory.totalQuantity).toBe(0);
        expect(inventory.atRiskPercentage).toBe(0);
    });

    // TEST 17
    it("returns accurate category expiry analytics", async () => {
        const response = await getExpiry(
            "categories",
            { categoryId: category.id }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(1);

        const result = response.body.data[0];

        expect(result.category.id).toBe(category.id);
        expect(result.totalProducts).toBe(2);
        expect(result.inventory.totalQuantity).toBe(280);
        expect(result.inventory.totalBatches).toBe(8);
        expect(result.inventory.atRiskPercentage).toBe(75);
    });

    // TEST 18
    it("returns accurate stock summary totals", async () => {
        const response = await getExpiry("stock-summary");

        expect(response.status).toBe(200);

        const summary = response.body.data;

        expect(summary.totalQuantity).toBe(280);
        expect(summary.expiredQuantity).toBe(10);
        expect(summary.nonExpiredQuantity).toBe(270);

        expect(summary.expiringWithinWindow.quantity)
            .toBe(200);
    });

    // TEST 19
    it("supports custom stock summary expiry windows", async () => {
        const response = await getExpiry(
            "stock-summary",
            { days: 7 }
        );

        expect(response.status).toBe(200);

        expect(response.body.data.expiringWithinWindow.quantity)
            .toBe(90);
    });

    // TEST 20
    it("returns eligible FEFO inventory only", async () => {
        const response = await getExpiry(
            "fefo",
            { productId: product.id }
        );

        expect(response.status).toBe(200);
        expect(response.body.strategy).toBe("FEFO");
        expect(response.body.data.length).toBe(6);

        expect(response.body.summary.availableQuantity)
            .toBe(270);

        expect(
            response.body.data.every(
                item => item.quantity > 0 &&
                        item.daysRemaining >= 0
            )
        ).toBe(true);
    });

    // TEST 21
    it("sorts FEFO recommendations by earliest expiry", async () => {
        const response = await getExpiry(
            "fefo",
            { productId: product.id }
        );

        expect(response.status).toBe(200);

        expect(response.body.data.map(
            item => item.id
        )).toEqual([
            batches.today.id,
            batches.critical1.id,
            batches.critical7.id,
            batches.near8.id,
            batches.near30.id,
            batches.safe.id
        ]);
    });

    // TEST 22
    it("calculates FEFO allocation across multiple batches", async () => {
        const response = await getExpiry(
            "fefo",
            {
                productId: product.id,
                requiredQuantity: 75
            }
        );

        expect(response.status).toBe(200);

        const allocation = response.body.allocation;

        expect(allocation.requiredQuantity).toBe(75);
        expect(allocation.recommendedQuantity).toBe(75);
        expect(allocation.shortageQuantity).toBe(0);
        expect(allocation.fullyAvailable).toBe(true);

        expect(allocation.recommendations.map(
            item => item.recommendedQuantity
        )).toEqual([20, 30, 25]);
    });

    // TEST 23
    it("reports insufficient FEFO inventory", async () => {
        const response = await getExpiry(
            "fefo",
            {
                productId: product.id,
                requiredQuantity: 300
            }
        );

        expect(response.status).toBe(200);

        const allocation = response.body.allocation;

        expect(allocation.recommendedQuantity).toBe(270);
        expect(allocation.shortageQuantity).toBe(30);
        expect(allocation.fullyAvailable).toBe(false);
    });

    // TEST 24
    it("requires a product for FEFO quantity allocation", async () => {
        const response = await getExpiry(
            "fefo",
            { requiredQuantity: 50 }
        );

        expect(response.status).toBe(400);
    });

    // TEST 25
    it("returns all actionable expiry alerts", async () => {
        const response = await getExpiry("alerts");

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(6);
        expect(response.body.summary.totalAlerts).toBe(6);
        expect(response.body.summary.affectedQuantity)
            .toBe(210);
    });

    // TEST 26
    it("filters high severity alerts", async () => {
        const response = await getExpiry(
            "alerts",
            { severity: "HIGH" }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(2);
        expect(response.body.summary.affectedQuantity)
            .toBe(30);

        expect(response.body.data.every(
            item => item.severity === "HIGH"
        )).toBe(true);
    });

    // TEST 27
    it("filters medium severity alerts", async () => {
        const response = await getExpiry(
            "alerts",
            { severity: "MEDIUM" }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(2);
        expect(response.body.summary.affectedQuantity)
            .toBe(70);
    });

    // TEST 28
    it("filters low severity alerts", async () => {
        const response = await getExpiry(
            "alerts",
            { severity: "LOW" }
        );

        expect(response.status).toBe(200);
        expect(response.body.data.length).toBe(2);
        expect(response.body.summary.affectedQuantity)
            .toBe(110);
    });

    // TEST 29
    it("isolates expiry analytics between users", async () => {
        const response = await getExpiry("expired");

        expect(response.status).toBe(200);

        expect(response.body.data.some(
            item => item.id === otherBatch.id
        )).toBe(false);

        const foreignProduct = await getExpiry(
            "products",
            { productId: otherProduct.id }
        );

        expect(foreignProduct.status).toBe(200);
        expect(foreignProduct.body.data).toEqual([]);

        const foreignFefo = await getExpiry(
            "fefo",
            { productId: otherProduct.id }
        );

        expect(foreignFefo.status).toBe(200);
        expect(foreignFefo.body.data).toEqual([]);
        expect(foreignFefo.body.summary.availableQuantity)
            .toBe(0);

        const otherDashboard = await api
            .get("/api/expiry/dashboard")
            .set(otherAccount.headers);

        expect(otherDashboard.status).toBe(200);

        expect(
            otherDashboard.body.data.overview.totalQuantity
        ).toBe(999);
    });

    // TEST 30
    it("does not modify inventory during analytics or FEFO", async () => {
        const response = await getExpiry(
            "fefo",
            {
                productId: product.id,
                requiredQuantity: 75
            }
        );

        expect(response.status).toBe(200);

        const inventory = await prisma.batch.aggregate({
            where: {
                productId: product.id
            },
            _sum: {
                quantity: true
            },
            _count: {
                _all: true
            }
        });

        expect(inventory._sum.quantity).toBe(280);
        expect(inventory._count._all).toBe(8);

        const todayBatch = await prisma.batch.findUnique({
            where: {
                id: batches.today.id
            }
        });

        expect(todayBatch.quantity).toBe(20);
    });
});