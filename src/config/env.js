import "dotenv/config";
import { z } from "zod";

const integerSetting = (min, max, fallback) =>
    z.coerce.number()
        .int()
        .min(min)
        .max(max)
        .default(fallback);

const envSchema = z.object({
    NODE_ENV: z.enum([
        "development",
        "test",
        "production"
    ]).default("development"),

    PORT: integerSetting(1, 65535, 5000),

    DATABASE_URL: z.string()
        .min(1)
        .refine(value =>
            /^postgres(ql)?:\/\//.test(value)
        ),

    JWT_SECRET: z.string()
        .min(32)
        .refine(value =>
            Buffer.byteLength(value, "utf8") >= 32
        ),

    JWT_EXPIRES_IN: z.string()
        .regex(/^[1-9]\d*[smhd]$/)
        .default("1d"),

    JWT_ISSUER: z.string()
        .min(1)
        .default("expiro-api"),

    JWT_AUDIENCE: z.string()
        .min(1)
        .default("expiro-client"),

    CORS_ORIGINS: z.string()
        .default(
            "http://localhost:3000,http://localhost:5173"
        ),

    REQUEST_BODY_LIMIT: z.enum([
        "50kb",
        "100kb",
        "200kb"
    ]).default("100kb"),

    RATE_LIMIT_WINDOW_MS:
        integerSetting(1000, 3600000, 900000),

    RATE_LIMIT_MAX:
        integerSetting(1, 100000, 300),

    AUTH_RATE_LIMIT_WINDOW_MS:
        integerSetting(1000, 3600000, 900000),

    AUTH_RATE_LIMIT_MAX:
        integerSetting(1, 1000, 10),

    TRUST_PROXY_HOPS:
        integerSetting(0, 10, 0)
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
    const fields = result.error.issues.map(
        issue => issue.path.join(".")
    );

    throw new Error(
        `Invalid environment configuration: ${fields.join(", ")}`
    );
}

const config = result.data;

const corsOrigins = config.CORS_ORIGINS
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);

for (const origin of corsOrigins) {
    try {
        const parsed = new URL(origin);

        if (
            !["http:", "https:"].includes(parsed.protocol) ||
            parsed.origin !== origin
        ) {
            throw new Error("Invalid origin");
        }

        if (
            config.NODE_ENV === "production" &&
            parsed.protocol !== "https:"
        ) {
            throw new Error("HTTPS required");
        }
    } catch {
        throw new Error(
            "Invalid CORS_ORIGINS configuration"
        );
    }
}

const expiryMatch =
    config.JWT_EXPIRES_IN.match(/^(\d+)([smhd])$/);

const units = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400
};

const expirySeconds =
    Number(expiryMatch[1]) * units[expiryMatch[2]];

if (
    !Number.isSafeInteger(expirySeconds) ||
    expirySeconds > 86400
) {
    throw new Error(
        "JWT expiry must not exceed 24 hours"
    );
}

export const env = Object.freeze({
    ...config,
    JWT_EXPIRY_SECONDS: expirySeconds,
    CORS_ORIGINS: Object.freeze(corsOrigins)
});