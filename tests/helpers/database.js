import "../setup/environment.js";
import prisma from "../../src/config/database.js";

export async function assertTestDatabase() {
    if (process.env.NODE_ENV !== "test") {
        throw new Error(
            "Database operation blocked outside test mode"
        );
    }

    const url = new URL(
        process.env.DATABASE_URL
    );

    if (
        !["postgresql:", "postgres:"].includes(url.protocol) ||
        url.pathname !== "/expiro_test_db" ||
        !["localhost", "127.0.0.1"].includes(url.hostname) ||
        (url.port || "5432") !== "5432"
    ) {
        throw new Error(
            "Unsafe test database URL"
        );
    }

    const result = await prisma.$queryRaw`
        SELECT current_database() AS name
    `;

    if (result[0]?.name !== "expiro_test_db") {
        throw new Error(
            "Connected database is not the test database"
        );
    }

    return true;
}

export async function cleanupDatabase() {
    await assertTestDatabase();

    await prisma.$transaction([
        prisma.batch.deleteMany(),
        prisma.product.deleteMany(),
        prisma.category.deleteMany(),
        prisma.user.deleteMany()
    ]);
}

export async function disconnectDatabase() {
    await prisma.$disconnect();
}

export { prisma };