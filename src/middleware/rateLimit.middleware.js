import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";

const limitHandler = message =>
    (req, res) => {
        return res.status(429).json({
            success: false,
            message,
            requestId: req.requestId
        });
    };

export const apiLimiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    handler: limitHandler(
        "Too many requests. Please try again later."
    )
});

export const loginLimiter = rateLimit({
    windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
    limit: env.AUTH_RATE_LIMIT_MAX,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    skipSuccessfulRequests: true,

    handler: limitHandler(
        "Too many failed login attempts. Please try again later."
    )
});

export const registrationLimiter = rateLimit({
    windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
    limit: env.AUTH_RATE_LIMIT_MAX,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    handler: limitHandler(
        "Too many registration attempts. Please try again later."
    )
});