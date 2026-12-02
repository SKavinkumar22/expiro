import {
    expiredBatchQuerySchema,
    nearExpiryQuerySchema,
    dateRangeQuerySchema,
    dashboardQuerySchema,
    productAnalyticsQuerySchema,
    categoryAnalyticsQuerySchema,
    stockSummaryQuerySchema,
    fefoQuerySchema,
    expiryAlertsQuerySchema
} from "../validators/expiry.validator.js";

import {
    getExpiredBatches,
    getNearExpiryBatches,
    getDateRangeBatches,
    getDashboardSummary,
    getProductExpiryAnalytics,
    getCategoryExpiryAnalytics,
    getExpiringStockSummary,
    getFefoRecommendations,
    getExpiryAlerts
} from "../services/expiry.service.js";

// Shared validation error response

const validationError = (res, error) =>
    res.status(400).json({
        success: false,
        message: "Validation failed",

        errors: error.issues.map(issue => ({
            field: issue.path.join("."),
            message: issue.message
        }))
    });

// Reusable controller factory

const createExpiryController = (
    schema,
    service,
    message
) => {
    return async (req, res, next) => {
        try {
            const validation =
                schema.safeParse(req.query);

            if (!validation.success) {
                return validationError(
                    res,
                    validation.error
                );
            }

            const result = await service(
                req.user.id,
                validation.data
            );

            return res.status(200).json({
                success: true,
                message,
                ...result
            });

        } catch (error) {
            next(error);
        }
    };
};

// Existing controllers

export const getExpiredInventory =
    createExpiryController(
        expiredBatchQuerySchema,
        getExpiredBatches,
        "Expired inventory retrieved successfully"
    );

export const getNearExpiryInventory =
    createExpiryController(
        nearExpiryQuerySchema,
        getNearExpiryBatches,
        "Near-expiry inventory retrieved successfully"
    );

export const getDateRangeInventory =
    createExpiryController(
        dateRangeQuerySchema,
        getDateRangeBatches,
        "Date-range inventory retrieved successfully"
    );

// Dashboard

export const getDashboard =
    createExpiryController(
        dashboardQuerySchema,
        getDashboardSummary,
        "Dashboard summary retrieved successfully"
    );

// Product analytics

export const getProductAnalytics =
    createExpiryController(
        productAnalyticsQuerySchema,
        getProductExpiryAnalytics,
        "Product expiry analytics retrieved successfully"
    );

// Category analytics

export const getCategoryAnalytics =
    createExpiryController(
        categoryAnalyticsQuerySchema,
        getCategoryExpiryAnalytics,
        "Category expiry analytics retrieved successfully"
    );

// Stock summary

export const getStockSummary =
    createExpiryController(
        stockSummaryQuerySchema,
        getExpiringStockSummary,
        "Expiring stock summary retrieved successfully"
    );

// FEFO recommendations

export const getFefo =
    createExpiryController(
        fefoQuerySchema,
        getFefoRecommendations,
        "FEFO recommendations retrieved successfully"
    );

// Expiry alerts

export const getAlerts =
    createExpiryController(
        expiryAlertsQuerySchema,
        getExpiryAlerts,
        "Expiry alerts retrieved successfully"
    );