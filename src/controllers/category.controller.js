import prisma from "../config/database.js";

import {
  createCategorySchema,
  updateCategorySchema,
  categoryIdSchema,
  categoryQuerySchema,
} from "../validators/category.validator.js";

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

// CREATE CATEGORY
export const createCategory = async (req, res, next) => {
  try {
    const validation = createCategorySchema.safeParse(req.body);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const { name, description } = validation.data;

    const category = await prisma.category.create({
      data: {
        name,
        description,
        userId: req.user.id,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: category,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Category name already exists",
      });
    }

    next(error);
  }
};

// GET ALL CATEGORIES
export const getCategories = async (req, res, next) => {
  try {
    const validation = categoryQuerySchema.safeParse(req.query);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const { page, limit, search } = validation.data;

    const skip = (page - 1) * limit;

    if (!Number.isSafeInteger(skip)) {
      return res.status(400).json({
        success: false,
        message: "Pagination offset is too large",
      });
    }

    const where = {
      userId: req.user.id,
      ...(search && {
        OR: [
          {
            name: {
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

    const [categories, total] = await prisma.$transaction([
      prisma.category.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { createdAt: "desc" },
          { id: "asc" },
        ],
        include: {
          _count: {
            select: {
              products: true,
            },
          },
        },
      }),

      prisma.category.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Categories retrieved successfully",
      data: categories,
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

// GET CATEGORY BY ID
export const getCategoryById = async (req, res, next) => {
  try {
    const validation = categoryIdSchema.safeParse(req.params);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const category = await prisma.category.findFirst({
      where: {
        id: validation.data.id,
        userId: req.user.id,
      },
      include: {
        _count: {
          select: {
            products: true,
          },
        },
      },
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Category retrieved successfully",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE CATEGORY
export const updateCategory = async (req, res, next) => {
  try {
    const idValidation = categoryIdSchema.safeParse(req.params);

    if (!idValidation.success) {
      return validationError(res, idValidation.error);
    }

    const bodyValidation = updateCategorySchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return validationError(res, bodyValidation.error);
    }

    const category = await prisma.category.update({
      where: {
        id_userId: {
          id: idValidation.data.id,
          userId: req.user.id,
        },
      },
      data: bodyValidation.data,
    });

    return res.status(200).json({
      success: true,
      message: "Category updated successfully",
      data: category,
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Category name already exists",
      });
    }

    next(error);
  }
};

// DELETE CATEGORY
export const deleteCategory = async (req, res, next) => {
  try {
    const validation = categoryIdSchema.safeParse(req.params);

    if (!validation.success) {
      return validationError(res, validation.error);
    }

    const category = await prisma.category.findFirst({
      where: {
        id: validation.data.id,
        userId: req.user.id,
      },
      include: {
        _count: {
          select: {
            products: true,
          },
        },
      },
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    if (category._count.products > 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot delete category containing products",
      });
    }

    await prisma.category.delete({
      where: {
        id_userId: {
          id: category.id,
          userId: req.user.id,
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Category deleted successfully",
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    if (error.code === "P2003") {
      return res.status(409).json({
        success: false,
        message: "Cannot delete category containing products",
      });
    }

    next(error);
  }
};