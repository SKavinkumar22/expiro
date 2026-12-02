import express from "express";

import {
    createProduct,
    getProducts,
    getProductById,
    updateProduct,
    deleteProduct,
    getProductInventory
} from "../controllers/product.controller.js";

import { authenticate } from "../middleware/auth.middleware.js";

const router = express.Router();

// Protect all product routes
router.use(authenticate);

// Product CRUD routes
router.post("/", createProduct);
router.get("/", getProducts);

// Inventory summary route
router.get("/:id/inventory", getProductInventory);

router.get("/:id", getProductById);
router.patch("/:id", updateProduct);
router.delete("/:id", deleteProduct);

export default router;