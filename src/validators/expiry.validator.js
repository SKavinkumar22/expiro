import { z } from "zod";

// Shared query fields

const page = z.coerce.number()
    .int()
    .min(1)
    .max(100000)
    .default(1);

const limit = z.coerce.number()
    .int()
    .min(1)
    .max(100)
    .default(10);

const search = z.string()
    .trim()
    .max(150)
    .optional();

const productId = z.uuid("Invalid product ID")
    .optional();

const categoryId = z.uuid("Invalid category ID")
    .optional();

const includeZeroStock = z.enum(["true", "false"])
    .default("false")
    .transform(value => value === "true");

const days = z.coerce.number()
    .int()
    .min(0)
    .max(365)
    .default(30);

// Existing expired batch API

export const expiredBatchQuerySchema = z.strictObject({
    page,
    limit,
    search,
    productId,
    categoryId,
    includeZeroStock
});

// Existing near-expiry API

export const nearExpiryQuerySchema =
    expiredBatchQuerySchema.extend({
        days
    });

// Existing custom date-range API

export const dateRangeQuerySchema =
    expiredBatchQuerySchema.extend({
        startDate: z.iso.date(
            "Start date must be in YYYY-MM-DD format"
        ),

        endDate: z.iso.date(
            "End date must be in YYYY-MM-DD format"
        )
    }).refine(
        data => data.endDate >= data.startDate,
        {
            message: "End date must be on or after start date",
            path: ["endDate"]
        }
    );

// Dashboard API

export const dashboardQuerySchema = z.strictObject({
    upcomingLimit: z.coerce.number()
        .int()
        .min(1)
        .max(50)
        .default(5)
});

// Product-wise analytics

export const productAnalyticsQuerySchema = z.strictObject({
    page,
    limit,
    search,
    categoryId,
    productId
});

// Category-wise analytics

export const categoryAnalyticsQuerySchema = z.strictObject({
    page,
    limit,
    search,
    categoryId
});

// Stock summary API

export const stockSummaryQuerySchema = z.strictObject({
    days,
    productId,
    categoryId
});

// FEFO recommendation API

export const fefoQuerySchema = z.strictObject({
    page,
    limit,
    productId,
    categoryId,
    search,

    requiredQuantity: z.coerce.number()
        .int()
        .min(1)
        .max(2147483647)
        .optional()
}).refine(
    data => !data.requiredQuantity || !!data.productId,
    {
        message: "Product ID is required when requesting a quantity",
        path: ["productId"]
    }
);

// Expiry alerts API

export const expiryAlertsQuerySchema = z.strictObject({
    page,
    limit,
    search,
    productId,
    categoryId,

    severity: z.enum([
        "ALL",
        "HIGH",
        "MEDIUM",
        "LOW"
    ]).default("ALL")
});