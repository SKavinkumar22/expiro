import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll
} from "vitest";

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import {
    prisma,
    assertTestDatabase,
    cleanupDatabase,
    disconnectDatabase
} from "../helpers/database.js";

import {
    api,
    uniqueValue,
    createTestUser
} from "../helpers/fixtures.js";

describe("Authentication and authorization", () => {

    let account;
    let adminAccount;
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
        adminAccount = await createTestUser();

        await prisma.user.update({
            where: {
                id: adminAccount.user.id
            },
            data: {
                role: "ADMIN"
            }
        });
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
    it("registers a new user successfully", async () => {
        const response = await api
            .post("/api/auth/register")
            .send({
                name: "Registration Test",
                email: `${uniqueValue("register")}@example.com`,
                password: "ExpiroTest@123"
            });

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.data.user.id).toBeTruthy();
        expect(response.body.data.user.role).toBe("USER");
        expect(response.body.data.token).toBeTruthy();
        expect(response.body.data.user)
            .not.toHaveProperty("password");
    });

    // TEST 2
    it("stores passwords securely as hashes", async () => {
        const storedUser = await prisma.user.findUnique({
            where: {
                id: account.user.id
            }
        });

        expect(storedUser.password)
            .not.toBe(account.credentials.password);

        const validHash = await bcrypt.compare(
            account.credentials.password,
            storedUser.password
        );

        expect(validHash).toBe(true);
    });

    // TEST 3
    it("rejects duplicate email registration", async () => {
        const response = await api
            .post("/api/auth/register")
            .send(account.credentials);

        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
    });

    // TEST 4
    it("rejects invalid registration data", async () => {
        const response = await api
            .post("/api/auth/register")
            .send({
                name: "A",
                email: "invalid-email",
                password: "123"
            });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
        expect(response.body.errors).toBeInstanceOf(Array);
    });

    // TEST 5
    it("rejects missing registration fields", async () => {
        const response = await api
            .post("/api/auth/register")
            .send({});

        expect(response.status).toBe(400);
    });

    // TEST 6
    it("prevents role escalation during registration", async () => {
        const response = await api
            .post("/api/auth/register")
            .send({
                name: "Role Escalation Test",
                email: `${uniqueValue("role")}@example.com`,
                password: "ExpiroTest@123",
                role: "ADMIN"
            });

        expect(response.status).toBe(201);
        expect(response.body.data.user.role).toBe("USER");
    });

    // TEST 7
    it("logs in with valid credentials", async () => {
        const response = await api
            .post("/api/auth/login")
            .send({
                email: account.credentials.email,
                password: account.credentials.password
            });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.token).toBeTruthy();
        expect(response.body.data.user.id)
            .toBe(account.user.id);

        expect(response.body.data.user)
            .not.toHaveProperty("password");
    });

    // TEST 8
    it("rejects incorrect passwords", async () => {
        const response = await api
            .post("/api/auth/login")
            .send({
                email: account.credentials.email,
                password: "WrongPassword@123"
            });

        expect(response.status).toBe(401);
        expect(response.body.success).toBe(false);
    });

    // TEST 9
    it("rejects unknown email addresses", async () => {
        const response = await api
            .post("/api/auth/login")
            .send({
                email: `${uniqueValue("unknown")}@example.com`,
                password: "ExpiroTest@123"
            });

        expect(response.status).toBe(401);
    });

    // TEST 10
    it("rejects invalid login data", async () => {
        const response = await api
            .post("/api/auth/login")
            .send({
                email: "invalid",
                password: ""
            });

        expect(response.status).toBe(400);
    });

    // TEST 11
    it("returns the authenticated user profile", async () => {
        const response = await api
            .get("/api/auth/me")
            .set(account.headers);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);

        expect(response.body.data.user.id)
            .toBe(account.user.id);

        expect(response.body.data.user)
            .not.toHaveProperty("password");
    });

    // TEST 12
    it("rejects requests without JWT", async () => {
        const response = await api
            .get("/api/auth/me");

        expect(response.status).toBe(401);
    });

    // TEST 13
    it("rejects invalid JWT tokens", async () => {
        const response = await api
            .get("/api/auth/me")
            .set(
                "Authorization",
                "Bearer invalid.token.value"
            );

        expect(response.status).toBe(401);
    });

    // TEST 14
    it("rejects unsupported authorization schemes", async () => {
        const response = await api
            .get("/api/auth/me")
            .set(
                "Authorization",
                `Basic ${account.token}`
            );

        expect(response.status).toBe(401);
    });

    // TEST 15
    it("rejects tampered JWT tokens", async () => {
        const parts = account.token.split(".");

        const signature = parts[2];

        parts[2] =
            (signature[0] === "A" ? "B" : "A") +
            signature.slice(1);

        const response = await api
            .get("/api/auth/me")
            .set(
                "Authorization",
                `Bearer ${parts.join(".")}`
            );

        expect(response.status).toBe(401);
    });

    // TEST 16
    it("rejects expired JWT tokens", async () => {
        const token = jwt.sign(
            {
                userId: account.user.id
            },
            process.env.JWT_SECRET,
            {
                algorithm: "HS256",
                expiresIn: -60,
                issuer: process.env.JWT_ISSUER,
                audience: process.env.JWT_AUDIENCE,
                subject: account.user.id,
                jwtid: uniqueValue("expired")
            }
        );

        const response = await api
            .get("/api/auth/me")
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(401);
    });

    // TEST 17
    it("rejects JWT tokens with incorrect audience", async () => {
        const token = jwt.sign(
            {
                userId: account.user.id
            },
            process.env.JWT_SECRET,
            {
                algorithm: "HS256",
                expiresIn: "1h",
                issuer: process.env.JWT_ISSUER,
                audience: "incorrect-audience",
                subject: account.user.id,
                jwtid: uniqueValue("audience")
            }
        );

        const response = await api
            .get("/api/auth/me")
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(401);
    });

    // TEST 18
    it("prevents regular users from accessing admin routes", async () => {
        const response = await api
            .get("/api/auth/admin")
            .set(account.headers);

        expect(response.status).toBe(403);
    });

    // TEST 19
    it("allows administrators to access admin routes", async () => {
        const response = await api
            .get("/api/auth/admin")
            .set(adminAccount.headers);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
    });

    // TEST 20
    it("immediately enforces administrator role removal", async () => {
        await prisma.user.update({
            where: {
                id: adminAccount.user.id
            },
            data: {
                role: "USER"
            }
        });

        try {
            const response = await api
                .get("/api/auth/admin")
                .set(adminAccount.headers);

            expect(response.status).toBe(403);

        } finally {
            await prisma.user.update({
                where: {
                    id: adminAccount.user.id
                },
                data: {
                    role: "ADMIN"
                }
            });
        }
    });

    // TEST 21
    it("rejects tokens belonging to deleted users", async () => {
        const deletedAccount = await createTestUser();

        await prisma.user.delete({
            where: {
                id: deletedAccount.user.id
            }
        });

        const response = await api
            .get("/api/auth/me")
            .set(deletedAccount.headers);

        expect(response.status).toBe(401);
    });
});