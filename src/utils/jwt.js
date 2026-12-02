import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";

export const generateToken = (userId) => {
    if (typeof userId !== "string" || !userId) {
        throw new Error("Invalid user ID");
    }

    return jwt.sign(
        { userId },
        env.JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: env.JWT_EXPIRY_SECONDS,
            issuer: env.JWT_ISSUER,
            audience: env.JWT_AUDIENCE,
            subject: userId,
            jwtid: randomUUID()
        }
    );
};

export const verifyToken = (token) => {
    const decoded = jwt.verify(
        token,
        env.JWT_SECRET,
        {
            algorithms: ["HS256"],
            issuer: env.JWT_ISSUER,
            audience: env.JWT_AUDIENCE,
            maxAge: env.JWT_EXPIRY_SECONDS
        }
    );

    if (
        typeof decoded !== "object" ||
        typeof decoded.userId !== "string" ||
        decoded.sub !== decoded.userId ||
        typeof decoded.exp !== "number" ||
        typeof decoded.iat !== "number" ||
        typeof decoded.jti !== "string"
    ) {
        throw new jwt.JsonWebTokenError(
            "Invalid token claims"
        );
    }

    return decoded;
};