import express from "express";

import {
    getExpiredInventory,
    getNearExpiryInventory,
    getDateRangeInventory,
    getDashboard,
    getProductAnalytics,
    getCategoryAnalytics,
    getStockSummary,
    getFefo,
    getAlerts
} from "../controllers/expiry.controller.js";

import {
    authenticate
} from "../middleware/auth.middleware.js";

const router = express.Router();

// Protect all expiry endpoints

router.use(authenticate);

// Existing endpoints

router.get(
    "/expired",
    getExpiredInventory
);

router.get(
    "/near-expiry",
    getNearExpiryInventory
);

router.get(
    "/date-range",
    getDateRangeInventory
);

// Dashboard

router.get(
    "/dashboard",
    getDashboard
);

// Product-wise analytics

router.get(
    "/products",
    getProductAnalytics
);

// Category-wise analytics

router.get(
    "/categories",
    getCategoryAnalytics
);

// Stock summary

router.get(
    "/stock-summary",
    getStockSummary
);

// FEFO recommendations

router.get(
    "/fefo",
    getFefo
);

// Expiry alerts

router.get(
    "/alerts",
    getAlerts
);

export default router;