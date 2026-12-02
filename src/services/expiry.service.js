import prisma from "../config/database.js";

import {
    startOfUtcDay,
    addUtcDays,
    getExpiryDetails
} from "../utils/expiry.js";

// ============================================
// SHARED CONFIGURATION
// ============================================

const expiryBatchInclude = {
    product: {
        select: {
            id: true,
            name: true,
            sku: true,

            category: {
                select: {
                    id: true,
                    name: true
                }
            }
        }
    }
};

const expiryOrder = [
    { expiryDate: "asc" },
    { id: "asc" }
];

const transactionOptions = {
    isolationLevel: "RepeatableRead"
};

const STATUS_KEYS = [
    "EXPIRED",
    "EXPIRING_TODAY",
    "CRITICAL",
    "NEAR_EXPIRY",
    "SAFE"
];

// ============================================
// SHARED HELPERS
// ============================================

const formatDate = date =>
    date.toISOString().slice(0, 10);

const percentage = (value, total) =>
    total === 0
        ? 0
        : Number(((value / total) * 100).toFixed(2));

const pagination = (page, limit, total) => ({
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit)
});

const createEmptyBreakdown = () =>
    Object.fromEntries(
        STATUS_KEYS.map(status => [
            status,
            {
                batches: 0,
                quantity: 0
            }
        ])
    );

const getOwnedBatchWhere = (userId, filters = {}) => {
    if (typeof userId !== "string" || !userId) {
        throw new TypeError("User ID is required");
    }

    const {
        productId,
        categoryId,
        search
    } = filters;

    return {
        product: {
            userId,

            ...(categoryId && {
                categoryId
            })
        },

        ...(productId && {
            productId
        }),

        ...(search && {
            OR: [
                {
                    batchNumber: {
                        contains: search,
                        mode: "insensitive"
                    }
                },
                {
                    product: {
                        name: {
                            contains: search,
                            mode: "insensitive"
                        }
                    }
                },
                {
                    product: {
                        sku: {
                            contains: search,
                            mode: "insensitive"
                        }
                    }
                }
            ]
        })
    };
};

const getStatusRanges = today => ({
    EXPIRED: {
        lt: today
    },

    EXPIRING_TODAY: {
        gte: today,
        lt: addUtcDays(today, 1)
    },

    CRITICAL: {
        gte: addUtcDays(today, 1),
        lt: addUtcDays(today, 8)
    },

    NEAR_EXPIRY: {
        gte: addUtcDays(today, 8),
        lt: addUtcDays(today, 31)
    },

    SAFE: {
        gte: addUtcDays(today, 31)
    }
});

const decorateBatch = (batch, today) => ({
    ...batch,
    ...getExpiryDetails(batch.expiryDate, today)
});

const summarizeBreakdown = breakdown => {
    const totalBatches = STATUS_KEYS.reduce(
        (sum, status) =>
            sum + breakdown[status].batches,
        0
    );

    const totalQuantity = STATUS_KEYS.reduce(
        (sum, status) =>
            sum + breakdown[status].quantity,
        0
    );

    const atRiskQuantity =
        totalQuantity - breakdown.SAFE.quantity;

    return {
        totalBatches,
        totalQuantity,
        atRiskQuantity,

        atRiskPercentage: percentage(
            atRiskQuantity,
            totalQuantity
        ),

        breakdown
    };
};

const aggregateBreakdown = async (
    tx,
    where,
    today
) => {
    const ranges = getStatusRanges(today);

    const results = await Promise.all(
        STATUS_KEYS.map(status =>
            tx.batch.aggregate({
                where: {
                    ...where,
                    expiryDate: ranges[status]
                },

                _count: {
                    _all: true
                },

                _sum: {
                    quantity: true
                }
            })
        )
    );

    const breakdown = createEmptyBreakdown();

    STATUS_KEYS.forEach((status, index) => {
        breakdown[status] = {
            batches: results[index]._count._all,
            quantity: results[index]._sum.quantity ?? 0
        };
    });

    return breakdown;
};

// Shared paginated batch query

const queryBatches = async (
    where,
    filters,
    today
) => {
    const { page, limit } = filters;

    const [batches, total, stock] =
        await prisma.$transaction([
            prisma.batch.findMany({
                where,
                skip: (page - 1) * limit,
                take: limit,
                orderBy: expiryOrder,
                include: expiryBatchInclude
            }),

            prisma.batch.count({
                where
            }),

            prisma.batch.aggregate({
                where,

                _sum: {
                    quantity: true
                }
            })
        ], transactionOptions);

    return {
        data: batches.map(
            batch => decorateBatch(batch, today)
        ),

        total,
        quantity: stock._sum.quantity ?? 0,

        pagination: pagination(
            page,
            limit,
            total
        )
    };
};

// ============================================
// EXISTING API 1 - EXPIRED BATCHES
// ============================================

export const getExpiredBatches = async (
    userId,
    filters,
    referenceDate = new Date()
) => {
    const today = startOfUtcDay(referenceDate);

    const where = {
        ...getOwnedBatchWhere(userId, filters),

        expiryDate: {
            lt: today
        },

        ...(!filters.includeZeroStock && {
            quantity: { gt: 0 }
        })
    };

    const result = await queryBatches(
        where,
        filters,
        today
    );

    return {
        referenceDate: formatDate(today),

        data: result.data,

        summary: {
            totalExpiredBatches: result.total,
            totalExpiredQuantity: result.quantity
        },

        pagination: result.pagination
    };
};

// ============================================
// EXISTING API 2 - NEAR-EXPIRY BATCHES
// ============================================

export const getNearExpiryBatches = async (
    userId,
    filters,
    referenceDate = new Date()
) => {
    const today = startOfUtcDay(referenceDate);

    const endDate = addUtcDays(
        today,
        filters.days
    );

    const where = {
        ...getOwnedBatchWhere(userId, filters),

        expiryDate: {
            gte: today,
            lt: addUtcDays(endDate, 1)
        },

        ...(!filters.includeZeroStock && {
            quantity: { gt: 0 }
        })
    };

    const result = await queryBatches(
        where,
        filters,
        today
    );

    return {
        referenceDate: formatDate(today),

        expiryWindow: {
            days: filters.days,
            startDate: formatDate(today),
            endDate: formatDate(endDate)
        },

        data: result.data,

        summary: {
            totalNearExpiryBatches: result.total,
            totalNearExpiryQuantity: result.quantity
        },

        pagination: result.pagination
    };
};

// ============================================
// EXISTING API 3 - DATE-RANGE FILTERING
// ============================================

export const getDateRangeBatches = async (
    userId,
    filters,
    referenceDate = new Date()
) => {
    const today = startOfUtcDay(referenceDate);

    const where = {
        ...getOwnedBatchWhere(userId, filters),

        expiryDate: {
            gte: startOfUtcDay(filters.startDate),

            lt: addUtcDays(
                startOfUtcDay(filters.endDate),
                1
            )
        },

        ...(!filters.includeZeroStock && {
            quantity: { gt: 0 }
        })
    };

    const result = await queryBatches(
        where,
        filters,
        today
    );

    return {
        referenceDate: formatDate(today),

        dateRange: {
            startDate: filters.startDate,
            endDate: filters.endDate
        },

        data: result.data,

        summary: {
            totalMatchingBatches: result.total,
            totalMatchingQuantity: result.quantity
        },

        pagination: result.pagination
    };
};

// ============================================
// STEP 7.6 - DASHBOARD SUMMARY
// ============================================

export const getDashboardSummary = async (
    userId,
    filters,
    referenceDate = new Date()
) => {
    const today = startOfUtcDay(referenceDate);

    const where = getOwnedBatchWhere(userId);

    return prisma.$transaction(async tx => {
        const [
            totalCategories,
            totalProducts,
            zeroStockBatches,
            productsWithoutStock,
            breakdown,
            upcoming
        ] = await Promise.all([
            tx.category.count({
                where: { userId }
            }),

            tx.product.count({
                where: { userId }
            }),

            tx.batch.count({
                where: {
                    ...where,
                    quantity: 0
                }
            }),

            tx.product.count({
                where: {
                    userId,

                    batches: {
                        none: {
                            quantity: { gt: 0 }
                        }
                    }
                }
            }),

            aggregateBreakdown(
                tx,
                where,
                today
            ),

            tx.batch.findMany({
                where: {
                    ...where,

                    quantity: { gt: 0 },

                    expiryDate: {
                        gte: today
                    }
                },

                orderBy: expiryOrder,
                take: filters.upcomingLimit,
                include: expiryBatchInclude
            })
        ]);

        const summary = summarizeBreakdown(
            breakdown
        );

        return {
            referenceDate: formatDate(today),

            data: {
                overview: {
                    totalCategories,
                    totalProducts,

                    totalBatches:
                        summary.totalBatches,

                    totalQuantity:
                        summary.totalQuantity,

                    activeBatches:
                        summary.totalBatches -
                        zeroStockBatches,

                    zeroStockBatches,
                    productsWithoutStock
                },

                expiryBreakdown: breakdown,

                risk: {
                    atRiskQuantity:
                        summary.atRiskQuantity,

                    atRiskPercentage:
                        summary.atRiskPercentage
                },

                upcomingExpiries: upcoming.map(
                    batch => decorateBatch(batch, today)
                )
            }
        };
    }, transactionOptions);
};

// ============================================
// STEP 7.7 - PRODUCT-WISE ANALYTICS
// ============================================

export const getProductExpiryAnalytics = async (
    userId,
    filters,
    referenceDate = new Date()
) => {
    const today = startOfUtcDay(referenceDate);

    const {
        page,
        limit,
        search,
        categoryId,
        productId
    } = filters;

    getOwnedBatchWhere(userId);

    const where = {
        userId,

        ...(productId && {
            id: productId
        }),

        ...(categoryId && {
            categoryId
        }),

        ...(search && {
            OR: [
                {
                    name: {
                        contains: search,
                        mode: "insensitive"
                    }
                },
                {
                    sku: {
                        contains: search,
                        mode: "insensitive"
                    }
                }
            ]
        })
    };

    return prisma.$transaction(async tx => {
        const [products, total] =
            await Promise.all([
                tx.product.findMany({
                    where,

                    skip: (page - 1) * limit,
                    take: limit,

                    orderBy: [
                        { name: "asc" },
                        { id: "asc" }
                    ],

                    select: {
                        id: true,
                        name: true,
                        sku: true,

                        category: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                }),

                tx.product.count({ where })
            ]);

        const productIds = products.map(
            product => product.id
        );

        const ranges = getStatusRanges(today);

        const groupedResults = await Promise.all(
            STATUS_KEYS.map(status =>
                tx.batch.groupBy({
                    by: ["productId"],

                    where: {
                        product: { userId },

                        productId: {
                            in: productIds
                        },

                        expiryDate: ranges[status]
                    },

                    _count: {
                        _all: true
                    },

                    _sum: {
                        quantity: true
                    }
                })
            )
        );

        const breakdowns = new Map(
            productIds.map(id => [
                id,
                createEmptyBreakdown()
            ])
        );

        STATUS_KEYS.forEach((status, index) => {
            for (const row of groupedResults[index]) {
                breakdowns.get(row.productId)[status] = {
                    batches: row._count._all,
                    quantity: row._sum.quantity ?? 0
                };
            }
        });

        const data = products.map(product => ({
            product,

            inventory: summarizeBreakdown(
                breakdowns.get(product.id)
            )
        }));

        return {
            referenceDate: formatDate(today),
            data,

            pagination: pagination(
                page,
                limit,
                total
            )
        };
    }, transactionOptions);
};

// ============================================
// STEP 7.8 - CATEGORY-WISE ANALYTICS
// ============================================

export const getCategoryExpiryAnalytics = async (
    userId,
    filters,
    referenceDate = new Date()
) => {
    const today = startOfUtcDay(referenceDate);

    const {
        page,
        limit,
        search,
        categoryId
    } = filters;

    getOwnedBatchWhere(userId);

    const where = {
        userId,

        ...(categoryId && {
            id: categoryId
        }),

        ...(search && {
            name: {
                contains: search,
                mode: "insensitive"
            }
        })
    };

    return prisma.$transaction(async tx => {
        const [categories, total] =
            await Promise.all([
                tx.category.findMany({
                    where,

                    skip: (page - 1) * limit,
                    take: limit,

                    orderBy: [
                        { name: "asc" },
                        { id: "asc" }
                    ],

                    select: {
                        id: true,
                        name: true,

                        _count: {
                            select: {
                                products: true
                            }
                        }
                    }
                }),

                tx.category.count({ where })
            ]);

        const categoryIds = categories.map(
            category => category.id
        );

        // Aggregate in PostgreSQL instead of loading
        // every batch into JavaScript memory.

        const rows = categoryIds.length === 0
            ? []
            : await tx.$queryRaw`
                SELECT
                    p."categoryId" AS "categoryId",

                    CASE
                        WHEN b."expiryDate" < ${today}
                            THEN 'EXPIRED'

                        WHEN b."expiryDate" < ${addUtcDays(today, 1)}
                            THEN 'EXPIRING_TODAY'

                        WHEN b."expiryDate" < ${addUtcDays(today, 8)}
                            THEN 'CRITICAL'

                        WHEN b."expiryDate" < ${addUtcDays(today, 31)}
                            THEN 'NEAR_EXPIRY'

                        ELSE 'SAFE'
                    END AS "status",

                    COUNT(*) AS "batchCount",

                    COALESCE(
                        SUM(b."quantity"),
                        0
                    ) AS "quantity"

                FROM "Batch" b

                INNER JOIN "Product" p
                    ON p."id" = b."productId"

                WHERE p."userId" = ${userId}

                AND p."categoryId" = ANY(${categoryIds}::text[])

                GROUP BY 1, 2
            `;

        const breakdowns = new Map(
            categoryIds.map(id => [
                id,
                createEmptyBreakdown()
            ])
        );

        for (const row of rows) {
            const batches = Number(row.batchCount);
            const quantity = Number(row.quantity);

            if (
                !Number.isSafeInteger(batches) ||
                !Number.isSafeInteger(quantity)
            ) {
                throw new RangeError(
                    "Category aggregate exceeds supported numeric range"
                );
            }

            breakdowns.get(row.categoryId)[row.status] = {
                batches,
                quantity
            };
        }

        const data = categories.map(category => ({
            category: {
                id: category.id,
                name: category.name
            },

            totalProducts:
                category._count.products,

            inventory: summarizeBreakdown(
                breakdowns.get(category.id)
            )
        }));

        return {
            referenceDate: formatDate(today),
            data,

            pagination: pagination(
                page,
                limit,
                total
            )
        };
    }, transactionOptions);
};

// ============================================
// STEP 7.9 - EXPIRING STOCK QUANTITY
// ============================================

export const getExpiringStockSummary = async (
    userId,
    filters,
    referenceDate = new Date()
) => {
    const today = startOfUtcDay(referenceDate);

    const where = getOwnedBatchWhere(
        userId,
        filters
    );

    const endDate = addUtcDays(
        today,
        filters.days
    );

    return prisma.$transaction(async tx => {
        const [breakdown, windowStock] =
            await Promise.all([
                aggregateBreakdown(
                    tx,
                    where,
                    today
                ),

                tx.batch.aggregate({
                    where: {
                        ...where,

                        quantity: { gt: 0 },

                        expiryDate: {
                            gte: today,

                            lt: addUtcDays(
                                endDate,
                                1
                            )
                        }
                    },

                    _count: {
                        _all: true
                    },

                    _sum: {
                        quantity: true
                    }
                })
            ]);

        const summary = summarizeBreakdown(
            breakdown
        );

        return {
            referenceDate: formatDate(today),

            expiryWindow: {
                days: filters.days,
                startDate: formatDate(today),
                endDate: formatDate(endDate)
            },

            data: {
                ...summary,

                expiringWithinWindow: {
                    batches:
                        windowStock._count._all,

                    quantity:
                        windowStock._sum.quantity ?? 0,

                    percentage: percentage(
                        windowStock._sum.quantity ?? 0,
                        summary.totalQuantity
                    )
                },

                expiredQuantity:
                    breakdown.EXPIRED.quantity,

                nonExpiredQuantity:
                    summary.totalQuantity -
                    breakdown.EXPIRED.quantity
            }
        };
    }, transactionOptions);
};

// ============================================
// STEP 7.10 - FEFO RECOMMENDATIONS
// ============================================

export const getFefoRecommendations = async (
    userId,
    filters,
    referenceDate = new Date()
) => {
    const today = startOfUtcDay(referenceDate);

    const where = {
        ...getOwnedBatchWhere(userId, filters),

        quantity: {
            gt: 0
        },

        expiryDate: {
            gte: today
        }
    };

    const {
        page,
        limit,
        requiredQuantity
    } = filters;

    return prisma.$transaction(async tx => {
        const [batches, total, stock] =
            await Promise.all([
                tx.batch.findMany({
                    where,
                    skip: (page - 1) * limit,
                    take: limit,
                    orderBy: expiryOrder,
                    include: expiryBatchInclude
                }),

                tx.batch.count({ where }),

                tx.batch.aggregate({
                    where,

                    _sum: {
                        quantity: true
                    }
                })
            ]);

        const availableQuantity =
            stock._sum.quantity ?? 0;

        let allocation = null;

        if (requiredQuantity !== undefined) {
            let remaining = requiredQuantity;
            let cursor;
            const recommendations = [];

            // Read candidates in chunks, independent
            // of the display pagination.

            while (remaining > 0) {
                const candidates =
                    await tx.batch.findMany({
                        where,
                        orderBy: expiryOrder,
                        take: 100,

                        ...(cursor && {
                            cursor: { id: cursor },
                            skip: 1
                        }),

                        select: {
                            id: true,
                            batchNumber: true,
                            quantity: true,
                            expiryDate: true
                        }
                    });

                if (candidates.length === 0) {
                    break;
                }

                for (const batch of candidates) {
                    const recommendedQuantity =
                        Math.min(
                            remaining,
                            batch.quantity
                        );

                    recommendations.push({
                        batchId: batch.id,
                        batchNumber: batch.batchNumber,

                        expiryDate:
                            formatDate(batch.expiryDate),

                        availableQuantity:
                            batch.quantity,

                        recommendedQuantity
                    });

                    remaining -= recommendedQuantity;

                    if (remaining === 0) {
                        break;
                    }
                }

                cursor =
                    candidates[candidates.length - 1].id;
            }

            allocation = {
                requiredQuantity,

                recommendedQuantity:
                    requiredQuantity - remaining,

                shortageQuantity: remaining,

                fullyAvailable:
                    remaining === 0,

                recommendations
            };
        }

        return {
            referenceDate: formatDate(today),

            strategy: "FEFO",

            data: batches.map((batch, index) => ({
                priority:
                    (page - 1) * limit + index + 1,

                ...decorateBatch(batch, today)
            })),

            summary: {
                eligibleBatches: total,
                availableQuantity
            },

            allocation,

            pagination: pagination(
                page,
                limit,
                total
            )
        };
    }, transactionOptions);
};

// ============================================
// STEP 7.11 - EXPIRY ALERTS
// ============================================

const getAlertDetails = batch => {
    switch (batch.expiryStatus) {
        case "EXPIRED":
            return {
                severity: "HIGH",
                type: "EXPIRED",

                message:
                    `${batch.batchNumber} has expired. ` +
                    "Review and isolate the remaining stock."
            };

        case "EXPIRING_TODAY":
            return {
                severity: "HIGH",
                type: "EXPIRING_TODAY",

                message:
                    `${batch.batchNumber} expires today.`
            };

        case "CRITICAL":
            return {
                severity: "MEDIUM",
                type: "CRITICAL",

                message:
                    `${batch.batchNumber} expires in ` +
                    `${batch.daysRemaining} day(s).`
            };

        default:
            return {
                severity: "LOW",
                type: "NEAR_EXPIRY",

                message:
                    `${batch.batchNumber} expires in ` +
                    `${batch.daysRemaining} days.`
            };
    }
};

export const getExpiryAlerts = async (
    userId,
    filters,
    referenceDate = new Date()
) => {
    const today = startOfUtcDay(referenceDate);

    const severityRanges = {
        ALL: {
            lt: addUtcDays(today, 31)
        },

        HIGH: {
            lt: addUtcDays(today, 1)
        },

        MEDIUM: {
            gte: addUtcDays(today, 1),
            lt: addUtcDays(today, 8)
        },

        LOW: {
            gte: addUtcDays(today, 8),
            lt: addUtcDays(today, 31)
        }
    };

    const where = {
        ...getOwnedBatchWhere(userId, filters),

        quantity: {
            gt: 0
        },

        expiryDate:
            severityRanges[filters.severity]
    };

    const result = await queryBatches(
        where,
        filters,
        today
    );

    return {
        referenceDate: formatDate(today),

        severityFilter: filters.severity,

        data: result.data.map(batch => ({
            alertId:
                `${batch.id}:${batch.expiryStatus}`,

            ...getAlertDetails(batch),

            batch
        })),

        summary: {
            totalAlerts: result.total,
            affectedQuantity: result.quantity
        },

        pagination: result.pagination
    };
};