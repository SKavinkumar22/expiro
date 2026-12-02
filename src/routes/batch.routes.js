import express from "express";

import {
    createBatch,
    getBatches,
    getBatchById,
    updateBatch,
    deleteBatch,
    adjustStock
} from "../controllers/batch.controller.js";

import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();

// Protect all batch routes
router.use(authenticate);

// Batch CRUD routes
router.post("/", createBatch);
router.get("/", getBatches);
router.get("/:id", getBatchById);
router.patch("/:id", updateBatch);
router.delete("/:id", deleteBatch);

// Stock adjustment route
router.patch("/:id/stock", adjustStock);

export default router;