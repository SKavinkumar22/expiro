const ref = name => ({
    $ref: `#/components/schemas/${name}`
});

const json = schema => ({
    "application/json": { schema }
});

const uuid = {
    type: "string",
    format: "uuid"
};

const date = {
    type: "string",
    format: "date"
};

const string = (minLength, maxLength) => ({
    type: "string",
    minLength,
    maxLength
});

const integer = (minimum, maximum) => ({
    type: "integer",
    minimum,
    maximum
});

const object = (properties, required = []) => ({
    type: "object",
    properties,
    ...(required.length ? { required } : {})
});

const strictObject = (properties, required = []) => ({
    ...object(properties, required),
    additionalProperties: false
});

const array = items => ({
    type: "array",
    items
});

const query = (name, schema, description, required = false) => ({
    name,
    in: "query",
    required,
    description,
    schema
});

const idParameter = {
    name: "id",
    in: "path",
    required: true,
    description: "Resource UUID",
    schema: uuid
};

const pagination = [
    query("page", {
        ...integer(1, 100000),
        default: 1
    }, "Page number"),

    query("limit", {
        ...integer(1, 100),
        default: 10
    }, "Records per page")
];

const search = query(
    "search",
    string(0, 150),
    "Case-insensitive search"
);

const productFilter = query(
    "productId",
    uuid,
    "Filter by product UUID"
);

const categoryFilter = query(
    "categoryId",
    uuid,
    "Filter by category UUID"
);

const daysFilter = query(
    "days",
    {
        ...integer(0, 365),
        default: 30
    },
    "Expiry window in UTC calendar days"
);

const zeroStockFilter = query(
    "includeZeroStock",
    {
        type: "string",
        enum: ["true", "false"],
        default: "false"
    },
    "Include batches with zero quantity"
);

const expiryFilters = [
    ...pagination,
    search,
    productFilter,
    categoryFilter,
    zeroStockFilter
];

const schemas = {

    Error: object({
        success: {
            type: "boolean",
            example: false
        },
        message: {
            type: "string"
        },
        requestId: uuid,
        errors: array(object({
            field: { type: "string" },
            message: { type: "string" }
        }))
    }, ["success", "message"]),

    Success: object({
        success: {
            type: "boolean",
            example: true
        },
        message: {
            type: "string"
        }
    }, ["success"]),

    Pagination: object({
        page: { type: "integer" },
        limit: { type: "integer" },
        total: { type: "integer" },
        totalPages: { type: "integer" }
    }),

    User: object({
        id: uuid,
        name: { type: "string" },
        email: {
            type: "string",
            format: "email"
        },
        role: {
            type: "string",
            enum: ["USER", "ADMIN"]
        },
        createdAt: {
            type: "string",
            format: "date-time"
        }
    }),

    RegisterInput: object({
        name: {
            ...string(2, 100),
            example: "Expiro Demo User"
        },
        email: {
            type: "string",
            format: "email",
            maxLength: 254,
            example: "swagger-demo@example.com"
        },
        password: {
            type: "string",
            format: "password",
            minLength: 8,
            description:
                "Uppercase, lowercase, number and special character. Maximum 72 UTF-8 bytes.",
            example: "DemoOnly@123"
        }
    }, ["name", "email", "password"]),

    LoginInput: object({
        email: {
            type: "string",
            format: "email",
            example: "swagger-demo@example.com"
        },
        password: {
            type: "string",
            format: "password",
            example: "DemoOnly@123"
        }
    }, ["email", "password"]),

    AuthData: object({
        user: ref("User"),
        token: {
            type: "string",
            description: "JWT access token"
        }
    }),

    CategoryInput: strictObject({
        name: {
            ...string(2, 100),
            example: "Groceries"
        },
        description: {
            ...string(0, 500),
            nullable: true,
            example: "Food and grocery products"
        }
    }, ["name"]),

    ProductInput: strictObject({
        name: {
            ...string(2, 150),
            example: "Premium Rice 1kg"
        },
        sku: {
            ...string(2, 50),
            pattern: "^[A-Za-z0-9_-]+$",
            example: "RICE-001"
        },
        description: {
            ...string(0, 1000),
            nullable: true
        },
        categoryId: uuid
    }, ["name", "sku", "categoryId"]),

    BatchInput: strictObject({
        batchNumber: {
            ...string(2, 50),
            pattern: "^[A-Za-z0-9_-]+$",
            example: "RICE-B001"
        },
        quantity: {
            ...integer(0, 2147483647),
            example: 100
        },
        manufactureDate: {
            ...date,
            nullable: true,
            example: "2026-12-01"
        },
        expiryDate: {
            ...date,
            example: "2027-12-01",
            description:
                "Must be later than manufactureDate when provided"
        },
        productId: uuid
    }, ["batchNumber", "quantity", "expiryDate", "productId"]),

    StockAdjustment: strictObject({
        operation: {
            type: "string",
            enum: ["INCREASE", "DECREASE"],
            example: "DECREASE"
        },
        quantity: {
            ...integer(1, 2147483647),
            example: 10
        }
    }, ["operation", "quantity"]),

    Category: object({
        id: uuid,
        name: { type: "string" },
        description: {
            type: "string",
            nullable: true
        },
        userId: uuid,
        createdAt: {
            type: "string",
            format: "date-time"
        },
        updatedAt: {
            type: "string",
            format: "date-time"
        },
        _count: object({
            products: { type: "integer" }
        })
    }),

    Product: object({
        id: uuid,
        name: { type: "string" },
        sku: { type: "string" },
        description: {
            type: "string",
            nullable: true
        },
        categoryId: uuid,
        userId: uuid,
        category: object({
            id: uuid,
            name: { type: "string" }
        }),
        createdAt: {
            type: "string",
            format: "date-time"
        },
        updatedAt: {
            type: "string",
            format: "date-time"
        },
        _count: object({
            batches: { type: "integer" }
        })
    }),

    Batch: object({
        id: uuid,
        batchNumber: { type: "string" },
        quantity: integer(0, 2147483647),
        manufactureDate: {
            type: "string",
            format: "date-time",
            nullable: true
        },
        expiryDate: {
            type: "string",
            format: "date-time"
        },
        productId: uuid,
        product: ref("Product"),
        createdAt: {
            type: "string",
            format: "date-time"
        },
        updatedAt: {
            type: "string",
            format: "date-time"
        }
    }),

    ExpiryBatch: {
        allOf: [
            ref("Batch"),
            object({
                daysRemaining: { type: "integer" },
                expiryStatus: {
                    type: "string",
                    enum: [
                        "EXPIRED",
                        "EXPIRING_TODAY",
                        "CRITICAL",
                        "NEAR_EXPIRY",
                        "SAFE"
                    ]
                },
                isExpired: { type: "boolean" },
                isExpiringToday: { type: "boolean" },
                isCritical: { type: "boolean" },
                isNearExpiry: { type: "boolean" },
                isSafe: { type: "boolean" }
            })
        ]
    },

    Inventory: object({
        product: object({
            id: uuid,
            name: { type: "string" },
            sku: { type: "string" }
        }),
        inventory: object({
            totalBatches: { type: "integer" },
            totalQuantity: {
                type: "integer",
                format: "int64"
            }
        })
    }),

    Health: object({
        success: { type: "boolean" },
        status: {
            type: "string",
            example: "healthy"
        },
        timestamp: {
            type: "string",
            format: "date-time"
        }
    })
};

function updateSchema(source, excluded = []) {
    const properties = Object.fromEntries(
        Object.entries(schemas[source].properties)
            .filter(([key]) => !excluded.includes(key))
    );

    return {
        ...strictObject(properties),
        minProperties: 1
    };
}

schemas.CategoryUpdate = updateSchema("CategoryInput");
schemas.ProductUpdate = updateSchema("ProductInput");

schemas.BatchUpdate = updateSchema(
    "BatchInput",
    ["quantity", "productId"]
);

function envelope(data, extra = {}) {
    return object({
        success: {
            type: "boolean",
            example: true
        },
        message: {
            type: "string"
        },
        ...(data ? { data } : {}),
        ...extra
    }, ["success"]);
}

function listResponse(name) {
    return envelope(array(ref(name)), {
        pagination: ref("Pagination")
    });
}

function analyticsResponse(data) {
    return envelope(data, {
        referenceDate: date,
        pagination: ref("Pagination"),
        summary: {
            type: "object",
            additionalProperties: true
        }
    });
}

const errorDescriptions = {
    400: "Invalid request or validation failure",
    401: "Missing, invalid or expired JWT",
    403: "Access forbidden",
    404: "Resource not found",
    409: "Duplicate resource or inventory conflict",
    413: "Request body too large",
    414: "Request URL too long",
    415: "Unsupported content type or encoding",
    429: "Rate limit exceeded",
    500: "Internal server error"
};

function operation({
    tag,
    summary,
    description,
    publicRoute = false,
    body,
    parameters = [],
    status = 200,
    response = ref("Success"),
    errors = []
}) {
    const errorCodes = new Set([
        400,
        403,
        414,
        429,
        500,
        ...(!publicRoute ? [401] : []),
        ...(body ? [413, 415] : []),
        ...errors
    ]);

    return {
        tags: [tag],
        summary,
        ...(description ? { description } : {}),
        ...(publicRoute ? { security: [] } : {}),
        ...(parameters.length ? { parameters } : {}),
        ...(body ? {
            requestBody: {
                required: true,
                content: json(ref(body))
            }
        } : {}),
        responses: {
            [status]: {
                description: status === 201
                    ? "Resource created successfully"
                    : "Successful response",
                content: json(response)
            },
            ...Object.fromEntries(
                [...errorCodes].map(code => [
                    code,
                    {
                        description: errorDescriptions[code],
                        content: json(ref("Error"))
                    }
                ])
            )
        }
    };
}

const paths = {

    "/": {
        get: operation({
            tag: "System",
            summary: "API welcome endpoint",
            publicRoute: true
        })
    },

    "/api/health": {
        get: operation({
            tag: "System",
            summary: "Check API health",
            publicRoute: true,
            response: ref("Health")
        })
    },

    "/api/auth/register": {
        post: operation({
            tag: "Authentication",
            summary: "Register a new user",
            publicRoute: true,
            body: "RegisterInput",
            status: 201,
            response: envelope(ref("AuthData")),
            errors: [409]
        })
    },

    "/api/auth/login": {
        post: operation({
            tag: "Authentication",
            summary: "Login and obtain JWT",
            publicRoute: true,
            body: "LoginInput",
            response: envelope(ref("AuthData")),
            errors: [401]
        })
    },

    "/api/auth/me": {
        get: operation({
            tag: "Authentication",
            summary: "Get authenticated user profile",
            response: envelope(ref("User"))
        })
    },

    "/api/auth/admin": {
        get: operation({
            tag: "Authentication",
            summary: "Verify administrator access",
            description: "Requires the ADMIN role."
        })
    },

    "/api/categories": {
        post: operation({
            tag: "Categories",
            summary: "Create category",
            body: "CategoryInput",
            status: 201,
            response: envelope(ref("Category")),
            errors: [409]
        }),

        get: operation({
            tag: "Categories",
            summary: "List owned categories",
            parameters: [
                ...pagination,
                query("search", string(0, 100), "Search categories")
            ],
            response: listResponse("Category")
        })
    },

    "/api/categories/{id}": {
        get: operation({
            tag: "Categories",
            summary: "Get category by ID",
            parameters: [idParameter],
            response: envelope(ref("Category")),
            errors: [404]
        }),

        patch: operation({
            tag: "Categories",
            summary: "Update category",
            parameters: [idParameter],
            body: "CategoryUpdate",
            response: envelope(ref("Category")),
            errors: [404, 409]
        }),

        delete: operation({
            tag: "Categories",
            summary: "Delete empty category",
            description:
                "Categories containing products cannot be deleted.",
            parameters: [idParameter],
            errors: [404, 409]
        })
    },

    "/api/products": {
        post: operation({
            tag: "Products",
            summary: "Create product",
            body: "ProductInput",
            status: 201,
            response: envelope(ref("Product")),
            errors: [404, 409]
        }),

        get: operation({
            tag: "Products",
            summary: "List owned products",
            parameters: [
                ...pagination,
                search,
                categoryFilter
            ],
            response: listResponse("Product")
        })
    },

    "/api/products/{id}": {
        get: operation({
            tag: "Products",
            summary: "Get product by ID",
            parameters: [idParameter],
            response: envelope(ref("Product")),
            errors: [404]
        }),

        patch: operation({
            tag: "Products",
            summary: "Update product",
            parameters: [idParameter],
            body: "ProductUpdate",
            response: envelope(ref("Product")),
            errors: [404, 409]
        }),

        delete: operation({
            tag: "Products",
            summary: "Delete product without batches",
            description:
                "Products containing batches cannot be deleted.",
            parameters: [idParameter],
            errors: [404, 409]
        })
    },

    "/api/products/{id}/inventory": {
        get: operation({
            tag: "Products",
            summary: "Get product inventory totals",
            parameters: [idParameter],
            response: envelope(ref("Inventory")),
            errors: [404]
        })
    },

    "/api/batches": {
        post: operation({
            tag: "Batches",
            summary: "Create inventory batch",
            body: "BatchInput",
            status: 201,
            response: envelope(ref("Batch")),
            errors: [404, 409]
        }),

        get: operation({
            tag: "Batches",
            summary: "List owned inventory batches",
            parameters: [
                ...pagination,
                query("search", string(0, 100), "Search batches"),
                productFilter
            ],
            response: listResponse("Batch")
        })
    },

    "/api/batches/{id}": {
        get: operation({
            tag: "Batches",
            summary: "Get batch by ID",
            parameters: [idParameter],
            response: envelope(ref("Batch")),
            errors: [404]
        }),

        patch: operation({
            tag: "Batches",
            summary: "Update batch metadata",
            description:
                "Quantity and product ownership cannot be changed here.",
            parameters: [idParameter],
            body: "BatchUpdate",
            response: envelope(ref("Batch")),
            errors: [404, 409]
        }),

        delete: operation({
            tag: "Batches",
            summary: "Delete zero-stock batch",
            description:
                "Batches containing stock cannot be deleted.",
            parameters: [idParameter],
            errors: [404, 409]
        })
    },

    "/api/batches/{id}/stock": {
        patch: operation({
            tag: "Batches",
            summary: "Increase or decrease inventory stock",
            description:
                "Atomic stock adjustment prevents negative quantities and integer overflow.",
            parameters: [idParameter],
            body: "StockAdjustment",
            response: envelope(ref("Batch")),
            errors: [404, 409]
        })
    },

    "/api/expiry/expired": {
        get: operation({
            tag: "Expiry Analytics",
            summary: "List expired inventory",
            parameters: expiryFilters,
            response: analyticsResponse(
                array(ref("ExpiryBatch"))
            )
        })
    },

    "/api/expiry/near-expiry": {
        get: operation({
            tag: "Expiry Analytics",
            summary: "List inventory expiring within a window",
            parameters: [
                ...expiryFilters,
                daysFilter
            ],
            response: analyticsResponse(
                array(ref("ExpiryBatch"))
            )
        })
    },

    "/api/expiry/date-range": {
        get: operation({
            tag: "Expiry Analytics",
            summary: "Filter inventory by expiry date range",
            parameters: [
                ...expiryFilters,
                query("startDate", date, "Start date", true),
                query("endDate", date, "End date", true)
            ],
            response: analyticsResponse(
                array(ref("ExpiryBatch"))
            )
        })
    },

    "/api/expiry/dashboard": {
        get: operation({
            tag: "Expiry Analytics",
            summary: "Get inventory and expiry dashboard",
            parameters: [
                query("upcomingLimit", {
                    ...integer(1, 50),
                    default: 5
                }, "Upcoming expiry records")
            ],
            response: analyticsResponse(
                object({
                    overview: object({
                        totalCategories: { type: "integer" },
                        totalProducts: { type: "integer" },
                        totalBatches: { type: "integer" },
                        totalQuantity: { type: "integer" },
                        activeBatches: { type: "integer" },
                        zeroStockBatches: { type: "integer" },
                        productsWithoutStock: { type: "integer" }
                    }),
                    expiryBreakdown: { type: "object" },
                    risk: object({
                        atRiskQuantity: { type: "integer" },
                        atRiskPercentage: { type: "number" }
                    }),
                    upcomingExpiries: array(ref("ExpiryBatch"))
                })
            )
        })
    },

    "/api/expiry/products": {
        get: operation({
            tag: "Expiry Analytics",
            summary: "Get product-level expiry analytics",
            parameters: [
                ...pagination,
                search,
                productFilter,
                categoryFilter
            ],
            response: analyticsResponse(
                array(object({
                    product: ref("Product"),
                    inventory: { type: "object" }
                }))
            )
        })
    },

    "/api/expiry/categories": {
        get: operation({
            tag: "Expiry Analytics",
            summary: "Get category-level expiry analytics",
            parameters: [
                ...pagination,
                search,
                categoryFilter
            ],
            response: analyticsResponse(
                array(object({
                    category: ref("Category"),
                    totalProducts: { type: "integer" },
                    inventory: { type: "object" }
                }))
            )
        })
    },

    "/api/expiry/stock-summary": {
        get: operation({
            tag: "Expiry Analytics",
            summary: "Get expiry-based stock summary",
            parameters: [
                daysFilter,
                productFilter,
                categoryFilter
            ],
            response: analyticsResponse(
                object({
                    totalQuantity: { type: "integer" },
                    totalBatches: { type: "integer" },
                    expiredQuantity: { type: "integer" },
                    nonExpiredQuantity: { type: "integer" },
                    expiringWithinWindow: object({
                        batches: { type: "integer" },
                        quantity: { type: "integer" },
                        percentage: { type: "number" }
                    })
                })
            )
        })
    },

    "/api/expiry/fefo": {
        get: operation({
            tag: "FEFO",
            summary: "Get first-expire-first-out recommendations",
            description:
                "Read-only recommendations. Does not reserve or deduct stock. Required quantity needs a product ID.",
            parameters: [
                ...pagination,
                search,
                productFilter,
                categoryFilter,
                query(
                    "requiredQuantity",
                    integer(1, 2147483647),
                    "Requested allocation quantity"
                )
            ],
            response: envelope(
                array(ref("ExpiryBatch")),
                {
                    referenceDate: date,
                    strategy: {
                        type: "string",
                        example: "FEFO"
                    },
                    summary: object({
                        eligibleBatches: { type: "integer" },
                        availableQuantity: { type: "integer" }
                    }),
                    allocation: {
                        ...object({
                            requiredQuantity: { type: "integer" },
                            recommendedQuantity: { type: "integer" },
                            shortageQuantity: { type: "integer" },
                            fullyAvailable: { type: "boolean" },
                            recommendations: array(object({
                                batchId: uuid,
                                batchNumber: { type: "string" },
                                expiryDate: date,
                                availableQuantity: { type: "integer" },
                                recommendedQuantity: { type: "integer" }
                            }))
                        }),
                        nullable: true
                    },
                    pagination: ref("Pagination")
                }
            )
        })
    },

    "/api/expiry/alerts": {
        get: operation({
            tag: "Alerts",
            summary: "Get actionable expiry alerts",
            parameters: [
                ...pagination,
                search,
                productFilter,
                categoryFilter,
                query("severity", {
                    type: "string",
                    enum: ["ALL", "HIGH", "MEDIUM", "LOW"],
                    default: "ALL"
                }, "Alert severity")
            ],
            response: analyticsResponse(
                array(object({
                    alertId: { type: "string" },
                    severity: {
                        type: "string",
                        enum: ["HIGH", "MEDIUM", "LOW"]
                    },
                    type: { type: "string" },
                    message: { type: "string" },
                    batch: ref("ExpiryBatch")
                }))
            )
        })
    }
};

const openapi = {
    openapi: "3.0.3",

    info: {
        title: "Expiro API",
        version: "1.0.0",
        description: [
            "Product Expiry Tracking and Waste Prevention REST API.",
            "",
            "Expiro provides secure inventory management, batch tracking,",
            "expiry analytics, FEFO recommendations and expiry alerts.",
            "",
            "## Authentication",
            "Register or login to obtain a JWT access token.",
            "Use the Authorize button to authenticate protected requests.",
            "",
            "## Expiry classification",
            "- EXPIRED: less than 0 days",
            "- EXPIRING_TODAY: 0 days",
            "- CRITICAL: 1 to 7 days",
            "- NEAR_EXPIRY: 8 to 30 days",
            "- SAFE: 31 days or more",
            "",
            "Expiry calculations use UTC calendar dates.",
            "SAFE is an expiry classification, not a food safety guarantee.",
            "",
            "All private inventory resources are isolated by user ownership."
        ].join("\n")
    },

    servers: [
        {
            url: "/",
            description: "Current Expiro API server"
        }
    ],

    tags: [
        { name: "System" },
        { name: "Authentication" },
        { name: "Categories" },
        { name: "Products" },
        { name: "Batches" },
        { name: "Expiry Analytics" },
        { name: "FEFO" },
        { name: "Alerts" }
    ],

    security: [
        { bearerAuth: [] }
    ],

    components: {
        securitySchemes: {
            bearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "JWT",
                description:
                    "Enter the JWT access token obtained from login or registration."
            }
        },
        schemas
    },

    paths
};

export default openapi;