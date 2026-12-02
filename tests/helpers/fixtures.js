import "../setup/environment.js";

import request from "supertest";
import { randomUUID } from "node:crypto";

import app from "../../src/app.js";
import { assertTestDatabase } from "./database.js";

export const api = request(app);

// Generate unique test values
export function uniqueValue(prefix = "TEST") {
    return `${prefix}-${randomUUID().slice(0, 8)}`;
}

// Generate JWT authorization header
export function authHeader(token) {
    return {
        Authorization: `Bearer ${token}`
    };
}

// Generate UTC dates for expiry testing
export function utcDateOffset(days = 0) {
    const date = new Date();

    date.setUTCHours(0, 0, 0, 0);

    date.setUTCDate(
        date.getUTCDate() + days
    );

    return date.toISOString().slice(0, 10);
}

// Create a temporary test user
export async function createTestUser(
    overrides = {}
) {
    await assertTestDatabase();

    const credentials = {
        name: "Expiro Test User",
        email: `${uniqueValue("user")}@example.com`,
        password: "ExpiroTest@123",
        ...overrides
    };

    const response = await api
        .post("/api/auth/register")
        .send(credentials);

    if (
        response.status !== 201 ||
        !response.body.data?.token
    ) {
        throw new Error(
            `Test user creation failed: HTTP ${response.status}`
        );
    }

    return {
        credentials,
        user: response.body.data.user,
        token: response.body.data.token,
        headers: authHeader(
            response.body.data.token
        )
    };
}

// Create a temporary category
export async function createTestCategory(
    token,
    overrides = {}
) {
    await assertTestDatabase();

    const response = await api
        .post("/api/categories")
        .set(authHeader(token))
        .send({
            name: uniqueValue("Category"),
            description: "Automated test category",
            ...overrides
        });

    if (response.status !== 201) {
        throw new Error(
            `Test category creation failed: HTTP ${response.status}`
        );
    }

    return response.body.data;
}

// Create a temporary product
export async function createTestProduct(
    token,
    categoryId,
    overrides = {}
) {
    await assertTestDatabase();

    const response = await api
        .post("/api/products")
        .set(authHeader(token))
        .send({
            name: "Automated Test Product",
            sku: uniqueValue("SKU"),
            description: "Automated test product",
            categoryId,
            ...overrides
        });

    if (response.status !== 201) {
        throw new Error(
            `Test product creation failed: HTTP ${response.status}`
        );
    }

    return response.body.data;
}

// Create a temporary inventory batch
export async function createTestBatch(
    token,
    productId,
    overrides = {}
) {
    await assertTestDatabase();

    const response = await api
        .post("/api/batches")
        .set(authHeader(token))
        .send({
            batchNumber: uniqueValue("BATCH"),
            quantity: 100,
            manufactureDate: utcDateOffset(-30),
            expiryDate: utcDateOffset(30),
            productId,
            ...overrides
        });

    if (response.status !== 201) {
        throw new Error(
            `Test batch creation failed: HTTP ${response.status}`
        );
    }

    return response.body.data;
}