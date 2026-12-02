import prisma from "../config/database.js";
import { verifyToken } from "../utils/jwt.js";
import { z } from "zod";

const userIdSchema = z.uuid();

const unauthorized = (req, res, message) => {
    return res.status(401).json({
        success: false,
        message,
        requestId: req.requestId
    });
};

export const authenticate = async (req, res, next) => {
    try {
        const authorization = req.headers.authorization;

        if (
            typeof authorization !== "string" ||
            !authorization ||
            authorization.length > 4096
        ) {
            return unauthorized(
                req,
                res,
                "Authentication token is required"
            );
        }

        const match = authorization.match(
            /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i
        );

        if (!match) {
            return unauthorized(
                req,
                res,
                "Invalid authentication token"
            );
        }

        let decoded;

        try {
            decoded = verifyToken(match[1]);
        } catch (error) {
            return unauthorized(
                req,
                res,
                error.name === "TokenExpiredError"
                    ? "Authentication token has expired"
                    : "Invalid authentication token"
            );
        }

        if (!userIdSchema.safeParse(decoded.userId).success) {
            return unauthorized(
                req,
                res,
                "Invalid authentication token"
            );
        }

        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                createdAt: true
            }
        });

        if (!user) {
            return unauthorized(
                req,
                res,
                "User no longer exists"
            );
        }

        req.user = user;

        next();
    } catch (error) {
        next(error);
    }
};

export const authorize = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return unauthorized(
                req,
                res,
                "Authentication is required"
            );
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "You do not have permission to access this resource",
                requestId: req.requestId
            });
        }

        next();
    };
};