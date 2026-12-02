import { z } from "zod";

// Product name validation
const productName = z
  .string()
  .trim()
  .min(2, "Product name must contain at least 2 characters")
  .max(150, "Product name cannot exceed 150 characters");

// SKU validation
const productSku = z
  .string()
  .trim()
  .min(2, "SKU must contain at least 2 characters")
  .max(50, "SKU cannot exceed 50 characters")
  .regex(
    /^[A-Za-z0-9_-]+$/,
    "SKU can only contain letters, numbers, hyphens and underscores"
  )
  .transform((sku) => sku.toUpperCase());

// Product description validation
const productDescription = z
  .string()
  .trim()
  .max(1000, "Description cannot exceed 1000 characters")
  .nullable()
  .optional();

// Category ID validation
const productCategoryId = z.uuid("Invalid category ID");

// Create product validation
export const createProductSchema = z.strictObject({
  name: productName,
  sku: productSku,
  description: productDescription,
  categoryId: productCategoryId,
});

// Update product validation
export const updateProductSchema = z
  .strictObject({
    name: productName.optional(),
    sku: productSku.optional(),
    description: productDescription,
    categoryId: productCategoryId.optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one field must be provided",
    }
  );

// Product ID validation
export const productIdSchema = z.strictObject({
  id: z.uuid("Invalid product ID"),
});

// Search, filtering and pagination validation
export const productQuerySchema = z.strictObject({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .max(100000)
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
    .max(150)
    .optional(),

  categoryId: productCategoryId.optional(),
});