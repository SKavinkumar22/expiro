import { z } from "zod";

const categoryName = z
  .string()
  .trim()
  .min(2, "Category name must contain at least 2 characters")
  .max(100, "Category name cannot exceed 100 characters");

const categoryDescription = z
  .string()
  .trim()
  .max(500, "Description cannot exceed 500 characters")
  .nullable()
  .optional();

// Create category validation
export const createCategorySchema = z.strictObject({
  name: categoryName,
  description: categoryDescription,
});

// Update category validation
export const updateCategorySchema = z
  .strictObject({
    name: categoryName.optional(),
    description: categoryDescription,
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one field must be provided",
    }
  );

// Category ID validation
export const categoryIdSchema = z.strictObject({
  id: z.uuid("Invalid category ID"),
});

// Search and pagination validation
export const categoryQuerySchema = z.strictObject({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1),

  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(10),

  search: z
    .string()
    .trim()
    .max(100)
    .optional(),
});