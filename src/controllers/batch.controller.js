import prisma from "../config/database.js";

import {
    createBatchSchema,
    updateBatchSchema,
    batchIdSchema,
    batchQuerySchema,
    adjustStockSchema
} from "../validators/batch.validator.js";


// Common validation error response
const validationError = (res, error) => {
  return res.status(400).json({
    success: false,
    message: "Validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });
};


// Include related product information
const batchInclude = {
  product: {
    select: {
      id: true,
      name: true,
      sku: true,
      category: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
};


// CREATE BATCH
export const createBatch = async (req, res, next) => {
  try {
    const validation = createBatchSchema.safeParse(req.body);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const {
      batchNumber,
      quantity,
      manufactureDate,
      expiryDate,
      productId,
    } = validation.data;

    // Verify product ownership
    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        userId: req.user.id,
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const batch = await prisma.batch.create({
      data: {
        batchNumber,
        quantity,
        manufactureDate,
        expiryDate,
        productId,
      },
      include: batchInclude,
    });

    return res.status(201).json({
      success: true,
      message: "Batch created successfully",
      data: batch,
    });

  } catch (error) {

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Batch number already exists for this product",
      });
    }

    if (error.code === "P2003") {
      return res.status(409).json({
        success: false,
        message: "Product relationship is no longer valid",
      });
    }

    next(error);
  }
};


// GET ALL BATCHES
export const getBatches = async (req, res, next) => {
  try {
    const validation = batchQuerySchema.safeParse(req.query);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const {
      page,
      limit,
      search,
      productId,
    } = validation.data;

    const skip = (page - 1) * limit;

    const where = {
      product: {
        userId: req.user.id,
      },

      ...(productId && {
        productId,
      }),

      ...(search && {
        OR: [
          {
            batchNumber: {
              contains: search,
              mode: "insensitive",
            },
          },
          {
            product: {
              name: {
                contains: search,
                mode: "insensitive",
              },
            },
          },
          {
            product: {
              sku: {
                contains: search,
                mode: "insensitive",
              },
            },
          },
        ],
      }),
    };

    const [batches, total] = await prisma.$transaction([
      prisma.batch.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { expiryDate: "asc" },
          { id: "asc" },
        ],
        include: batchInclude,
      }),

      prisma.batch.count({
        where,
      }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Batches retrieved successfully",
      data: batches,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });

  } catch (error) {
    next(error);
  }
};


// GET SINGLE BATCH
export const getBatchById = async (req, res, next) => {
  try {
    const validation = batchIdSchema.safeParse(req.params);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const batch = await prisma.batch.findFirst({
      where: {
        id: validation.data.id,
        product: {
          userId: req.user.id,
        },
      },
      include: batchInclude,
    });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Batch retrieved successfully",
      data: batch,
    });

  } catch (error) {
    next(error);
  }
};


// UPDATE BATCH
export const updateBatch = async (req, res, next) => {
  try {
    const idValidation = batchIdSchema.safeParse(req.params);

    if (!idValidation.success) {
      return validationError(res, idValidation.error);
    }

    const bodyValidation = updateBatchSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return validationError(res, bodyValidation.error);
    }

    const batchId = idValidation.data.id;
    const updateData = bodyValidation.data;

    const existingBatch = await prisma.batch.findFirst({
      where: {
        id: batchId,
        product: {
          userId: req.user.id,
        },
      },
    });

    if (!existingBatch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found",
      });
    }

    // Combine existing and updated dates
    const finalManufactureDate =
      updateData.manufactureDate !== undefined
        ? updateData.manufactureDate
        : existingBatch.manufactureDate;

    const finalExpiryDate =
      updateData.expiryDate !== undefined
        ? updateData.expiryDate
        : existingBatch.expiryDate;

    // Validate the final date combination
    if (
      finalManufactureDate &&
      finalExpiryDate <= finalManufactureDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Expiry date must be after manufacturing date",
      });
    }

    const batch = await prisma.batch.update({
      where: {
        id: batchId,

        // Detect concurrent changes
        updatedAt: existingBatch.updatedAt,
        manufactureDate: existingBatch.manufactureDate,
        expiryDate: existingBatch.expiryDate,

        product: {
          userId: req.user.id,
        },
      },
      data: updateData,
      include: batchInclude,
    });

    return res.status(200).json({
      success: true,
      message: "Batch updated successfully",
      data: batch,
    });

  } catch (error) {

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Batch number already exists for this product",
      });
    }

    if (error.code === "P2025") {
      return res.status(409).json({
        success: false,
        message: "Batch changed or was removed. Refresh and retry",
      });
    }

    next(error);
  }
};


// DELETE BATCH
export const deleteBatch = async (req, res, next) => {
  try {
    const validation = batchIdSchema.safeParse(req.params);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const batch = await prisma.batch.findFirst({
      where: {
        id: validation.data.id,
        product: {
          userId: req.user.id,
        },
      },
    });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: "Batch not found",
      });
    }

    // Prevent accidental removal of available stock
    if (batch.quantity > 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot delete batch containing available stock",
      });
    }

    await prisma.batch.delete({
      where: {
        id: batch.id,
        quantity: 0,
        product: {
          userId: req.user.id,
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Batch deleted successfully",
    });

  } catch (error) {

    if (error.code === "P2025") {
      return res.status(409).json({
        success: false,
        message: "Batch changed or was removed. Refresh and retry",
      });
    }

    next(error);
  }
};

export const adjustStock = async (req, res, next) => {
    try {
        const idValidation = batchIdSchema.safeParse(req.params);

        if (!idValidation.success) {
            return validationError(res, idValidation.error);
        }

        const bodyValidation = adjustStockSchema.safeParse(req.body);

        if (!bodyValidation.success) {
            return validationError(res, bodyValidation.error);
        }

        const batchId = idValidation.data.id;
        const { operation, quantity } = bodyValidation.data;

        const MAX_QUANTITY = 2147483647;
        const isIncrease = operation === "INCREASE";

        const quantityCondition = isIncrease
            ? { lte: MAX_QUANTITY - quantity }
            : { gte: quantity };

        const quantityUpdate = isIncrease
            ? { increment: quantity }
            : { decrement: quantity };

        try {
            const batch = await prisma.batch.update({
                where: {
                    id: batchId,
                    product: {
                        userId: req.user.id
                    },
                    quantity: quantityCondition
                },
                data: {
                    quantity: quantityUpdate
                },
                include: batchInclude
            });

            return res.status(200).json({
                success: true,
                message: "Stock adjusted successfully",
                data: batch
            });

        } catch (error) {
            if (error.code !== "P2025") {
                throw error;
            }

            const existingBatch = await prisma.batch.findFirst({
                where: {
                    id: batchId,
                    product: {
                        userId: req.user.id
                    }
                },
                select: {
                    id: true
                }
            });

            if (!existingBatch) {
                return res.status(404).json({
                    success: false,
                    message: "Batch not found"
                });
            }

            return res.status(409).json({
                success: false,
                message: isIncrease
                    ? "Stock quantity exceeds the allowed maximum"
                    : "Insufficient stock"
            });
        }

    } catch (error) {
        next(error);
    }
};