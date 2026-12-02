import express from "express";

import {
    register,
    login,
    getProfile
} from "../controllers/auth.controller.js";

import {
    authenticate,
    authorize
} from "../middleware/auth.middleware.js";

import {
    loginLimiter,
    registrationLimiter
} from "../middleware/rateLimit.middleware.js";

const router = express.Router();

router.post(
    "/register",
    registrationLimiter,
    register
);

router.post(
    "/login",
    loginLimiter,
    login
);

router.get(
    "/me",
    authenticate,
    getProfile
);

router.get(
    "/admin",
    authenticate,
    authorize("ADMIN"),
    (req, res) => {
        res.status(200).json({
            success: true,
            message: "Admin access granted"
        });
    }
);

export default router;