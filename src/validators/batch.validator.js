import { z } from "zod";

const MAX_QUANTITY = 2147483647;

const batchNumberSchema = z.string()
    .trim()
    .min(2, "Batch number must contain at least 2 characters")
    .max(50)
    .regex(
        /^[A-Za-z0-9_-]+$/,
        "Batch number contains invalid characters"
    )
    .transform(value => value.toUpperCase());

const dateSchema = z.iso.date({
    error: "Date must be in YYYY-MM-DD format"
}).transform(
    value => new Date(`${value}T00:00:00.000Z`)
);

const validDate = value => {
    return value instanceof Date &&
        !Number.isNaN(value.getTime());
};

const validDateOrder = data => {
    if (
        !validDate(data.manufactureDate) ||
        !validDate(data.expiryDate)
    ) {
        return true;
    }

    return data.expiryDate > data.manufactureDate;
};

export const createBatchSchema = z.strictObject({
    batchNumber: batchNumberSchema,
    quantity: z.number()
        .int()
        .min(0, "Quantity cannot be negative")
        .max(MAX_QUANTITY),
    manufactureDate: dateSchema.nullable().optional(),
    expiryDate: dateSchema,
    productId: z.uuid({
        error: "Invalid product ID"
    })
}).refine(validDateOrder, {
    message: "Expiry date must be after manufacturing date",
    path: ["expiryDate"]
});

export const updateBatchSchema = z.strictObject({
    batchNumber: batchNumberSchema.optional(),
    manufactureDate: dateSchema.nullable().optional(),
    expiryDate: dateSchema.optional()
}).refine(
    data => Object.keys(data).length > 0,
    {
        message: "At least one field must be provided"
    }
).refine(validDateOrder, {
    message: "Expiry date must be after manufacturing date",
    path: ["expiryDate"]
});

export const batchIdSchema = z.strictObject({
    id: z.uuid({
        error: "Invalid batch ID"
    })
});

export const batchQuerySchema = z.strictObject({
    page: z.coerce.number()
        .int()
        .min(1)
        .max(100000)
        .default(1),
    limit: z.coerce.number()
        .int()
        .min(1)
        .max(100)
        .default(10),
    search: z.string()
        .trim()
        .max(100)
        .optional(),
    productId: z.uuid().optional()
});

export const adjustStockSchema = z.strictObject({
    operation: z.enum(["INCREASE", "DECREASE"]),
    quantity: z.number()
        .int()
        .min(1)
        .max(MAX_QUANTITY)
});