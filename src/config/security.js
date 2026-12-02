import helmet from "helmet";
import cors from "cors";
import { env } from "./env.js";

export const securityHeaders = helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'none'"],
            frameAncestors: ["'none'"],
            baseUri: ["'none'"],
            formAction: ["'none'"]
        }
    },

    strictTransportSecurity:
        env.NODE_ENV === "production"
            ? {
                maxAge: 31536000,
                includeSubDomains: true
            }
            : false,

    referrerPolicy: {
        policy: "no-referrer"
    },

    crossOriginResourcePolicy: {
        policy: "same-origin"
    }
});

export const corsMiddleware = cors({
    origin(origin, callback) {
        // Allow non-browser API clients.
        if (!origin) {
            return callback(null, true);
        }

        if (env.CORS_ORIGINS.includes(origin)) {
            return callback(null, true);
        }

        const error = new Error(
            "Origin is not allowed"
        );

        error.statusCode = 403;
        error.code = "CORS_DENIED";

        return callback(error);
    },

    methods: [
        "GET",
        "POST",
        "PATCH",
        "DELETE",
        "OPTIONS"
    ],

    allowedHeaders: [
        "Content-Type",
        "Authorization"
    ],

    exposedHeaders: [
        "X-Request-ID",
        "RateLimit",
        "RateLimit-Policy",
        "Retry-After"
    ],

    credentials: false,
    maxAge: 600,
    optionsSuccessStatus: 204
});