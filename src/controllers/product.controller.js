import prisma from "../config/database.js";

import {
  createProductSchema,
  updateProductSchema,
  productIdSchema,
  productQuerySchema,
} from "../validators/product.validator.js";

// Helper function for validation errors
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

// Reusable product relationship fields
const productInclude = {
  category: {
    select: {
      id: true,
      name: true,
    },
  },
  _count: {
    select: {
      batches: true,
    },
  },
};

// CREATE PRODUCT
export const createProduct = async (req, res, next) => {
  try {
    const validation = createProductSchema.safeParse(req.body);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const { name, sku, description, categoryId } = validation.data;

    // Verify category ownership
    const category = await prisma.category.findFirst({
      where: {
        id: categoryId,
        userId: req.user.id,
      },
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    const product = await prisma.product.create({
      data: {
        name,
        sku,
        description,
        categoryId,
        userId: req.user.id,
      },
      include: productInclude,
    });

    return res.status(201).json({
      success: true,
      message: "Product created successfully",
      data: product,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Product SKU already exists",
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

// GET ALL PRODUCTS
export const getProducts = async (req, res, next) => {
  try {
    const validation = productQuerySchema.safeParse(req.query);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const { page, limit, search, categoryId } = validation.data;

    const skip = (page - 1) * limit;

    const where = {
      userId: req.user.id,

      ...(categoryId && {
        categoryId,
      }),

      ...(search && {
        OR: [
          {
            name: {
              contains: search,
              mode: "insensitive",
            },
          },
          {
            sku: {
              contains: search,
              mode: "insensitive",
            },
          },
          {
            description: {
              contains: search,
              mode: "insensitive",
            },
          },
        ],
      }),
    };

    const [products, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { createdAt: "desc" },
          { id: "asc" },
        ],
        include: productInclude,
      }),

      prisma.product.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Products retrieved successfully",
      data: products,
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

// GET PRODUCT BY ID
export const getProductById = async (req, res, next) => {
  try {
    const validation = productIdSchema.safeParse(req.params);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const product = await prisma.product.findFirst({
      where: {
        id: validation.data.id,
        userId: req.user.id,
      },
      include: productInclude,
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product retrieved successfully",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE PRODUCT
export const updateProduct = async (req, res, next) => {
  try {
    const idValidation = productIdSchema.safeParse(req.params);

    if (!idValidation.success) {
      return validationError(res, idValidation.error);
    }

    const bodyValidation = updateProductSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return validationError(res, bodyValidation.error);
    }

    const existingProduct = await prisma.product.findFirst({
      where: {
        id: idValidation.data.id,
        userId: req.user.id,
      },
    });

    if (!existingProduct) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // Verify new category ownership if category is changed
    if (bodyValidation.data.categoryId) {
      const category = await prisma.category.findFirst({
        where: {
          id: bodyValidation.data.categoryId,
          userId: req.user.id,
        },
      });

      if (!category) {
        return res.status(404).json({
          success: false,
          message: "Category not found",
        });
      }
    }

    const product = await prisma.product.update({
      where: {
        id: idValidation.data.id,
        userId: req.user.id,
      },
      data: bodyValidation.data,
      include: productInclude,
    });

    return res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: product,
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Product SKU already exists",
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

// DELETE PRODUCT
export const deleteProduct = async (req, res, next) => {
  try {
    const validation = productIdSchema.safeParse(req.params);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const product = await prisma.product.findFirst({
      where: {
        id: validation.data.id,
        userId: req.user.id,
      },
      include: {
        _count: {
          select: {
            batches: true,
          },
        },
      },
    });

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (product._count.batches > 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot delete product containing inventory batches",
      });
    }

    await prisma.product.delete({
      where: {
        id: product.id,
        userId: req.user.id,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Product deleted successfully",
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (error.code === "P2003") {
      return res.status(409).json({
        success: false,
        message: "Cannot delete product containing inventory batches",
      });
    }

    next(error);
  }
};

export const getProductInventory = async (req, res, next) => {
    try {
        const validation = productIdSchema.safeParse(req.params);

        if (!validation.success) {
            return validationError(res, validation.error);
        }

        const productId = validation.data.id;
        const userId = req.user.id;

        const result = await prisma.$transaction(
            async (tx) => {
                const product = await tx.product.findFirst({
                    where: {
                        id: productId,
                        userId
                    },
                    select: {
                        id: true,
                        name: true,
                        sku: true
                    }
                });

                if (!product) {
                    return null;
                }

                const inventory = await tx.batch.aggregate({
                    where: {
                        productId,
                        product: {
                            userId
                        }
                    },
                    _sum: {
                        quantity: true
                    },
                    _count: {
                        _all: true
                    }
                });

                return {
                    product,
                    inventory: {
                        totalBatches: inventory._count._all,
                        totalQuantity: inventory._sum.quantity ?? 0
                    }
                };
            },
            {
                isolationLevel: "RepeatableRead"
            }
        );

        if (!result) {
            return res.status(404).json({
                success: false,
                message: "Product not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Product inventory retrieved successfully",
            data: result
        });

    } catch (error) {
        next(error);
    }
};