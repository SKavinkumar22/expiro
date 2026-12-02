import { env } from "./config/env.js";
import app from "./app.js";

import prisma, {
    connectDB
} from "./config/database.js";

let server;
let shuttingDown = false;

const shutdown = async (signal) => {
    if (shuttingDown) {
        return;
    }

    shuttingDown = true;

    console.log(`Received ${signal}. Shutting down...`);

    const timeout = setTimeout(() => {
        console.error("Shutdown timed out");
        process.exit(1);
    }, 10000);

    timeout.unref();

    try {
        if (server) {
            await new Promise((resolve, reject) => {
                server.close(error => {
                    if (error) {
                        reject(error);
                    } else {
                        resolve();
                    }
                });
            });
        }

        await prisma.$disconnect();

        clearTimeout(timeout);

        console.log("Server shut down successfully");

        process.exit(0);
    } catch {
        clearTimeout(timeout);

        console.error("Graceful shutdown failed");

        process.exit(1);
    }
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

const startServer = async () => {
    try {
        await connectDB();

        server = app.listen(env.PORT, () => {
            console.log(
                `Expiro API running on port ${env.PORT}`
            );

            console.log(
                `Environment: ${env.NODE_ENV}`
            );
        });

        server.requestTimeout = 30000;
        server.headersTimeout = 15000;
        server.keepAliveTimeout = 5000;

        server.on("error", async error => {
            console.error(
                "Server error:",
                error.code || error.name
            );

            await prisma.$disconnect().catch(() => {});

            process.exit(1);
        });
    } catch (error) {
        console.error(
            "Server startup failed:",
            error.name
        );

        await prisma.$disconnect().catch(() => {});

        process.exit(1);
    }
};

startServer();