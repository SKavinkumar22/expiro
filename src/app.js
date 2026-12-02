import express from "express";

import { env } from "./config/env.js";

import {
    securityHeaders,
    corsMiddleware
} from "./config/security.js";

import {
    configureSwagger
} from "./config/swagger.js";

import {
    apiLimiter
} from "./middleware/rateLimit.middleware.js";

import {
    requestLogger
} from "./middleware/requestLogger.middleware.js";

import {
    validateRequest
} from "./middleware/requestValidation.middleware.js";

import {
    notFound,
    errorHandler
} from "./middleware/error.middleware.js";

import authRoutes from "./routes/auth.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import productRoutes from "./routes/product.routes.js";
import batchRoutes from "./routes/batch.routes.js";
import expiryRoutes from "./routes/expiry.routes.js";

const app = express();

// Application configuration

app.disable("x-powered-by");

app.set(
    "trust proxy",
    env.TRUST_PROXY_HOPS === 0
        ? false
        : env.TRUST_PROXY_HOPS
);

app.set("query parser", "simple");

// Request tracking and security

app.use(requestLogger);

app.use(securityHeaders);

app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
});

app.use(corsMiddleware);

app.use("/api", apiLimiter);

// Request parsing and validation

app.use(express.json({
    limit: env.REQUEST_BODY_LIMIT,
    strict: true,
    inflate: false
}));

app.use(validateRequest);

// Swagger documentation

configureSwagger(app);

// System endpoints

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to Expiro API"
    });
});

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        status: "healthy",
        timestamp: new Date().toISOString()
    });
});

// Application routes

app.use("/api/auth", authRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/products", productRoutes);
app.use("/api/batches", batchRoutes);
app.use("/api/expiry", expiryRoutes);

// Centralized error handling

app.use(notFound);

app.use(errorHandler);

export default app;