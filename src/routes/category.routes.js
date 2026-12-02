import express from "express";

import {
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
} from "../controllers/category.controller.js";

import {
  authenticate,
} from "../middleware/auth.middleware.js";

const router = express.Router();

// Protect all category routes
router.use(authenticate);

// Create category
router.post("/", createCategory);

// Get all categories
router.get("/", getCategories);

// Get category by ID
router.get("/:id", getCategoryById);

// Update category
router.patch("/:id", updateCategory);

// Delete category
router.delete("/:id", deleteCategory);

export default router;