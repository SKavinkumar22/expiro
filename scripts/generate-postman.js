import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

import openapi from "../docs/openapi.js";

const outputDirectory = path.resolve("docs/postman");

fs.mkdirSync(outputDirectory, {
    recursive: true
});

const supportedMethods = [
    "get",
    "post",
    "patch",
    "put",
    "delete"
];

const folders = new Map(
    openapi.tags.map(tag => [
        tag.name,
        {
            name: tag.name,
            item: []
        }
    ])
);

function resolveSchema(schema) {
    if (!schema?.$ref) {
        return schema;
    }

    const name = schema.$ref.split("/").at(-1);

    return openapi.components.schemas[name];
}

function generateExample(inputSchema) {
    const schema = resolveSchema(inputSchema);

    if (!schema) return null;

    if (schema.type === "object") {
        return Object.fromEntries(
            Object.entries(schema.properties || {})
                .map(([key, value]) => [
                    key,
                    generateExample(value)
                ])
        );
    }

    if (schema.example !== undefined) {
        return schema.example;
    }

    if (schema.default !== undefined) {
        return schema.default;
    }

    if (schema.enum) {
        return schema.enum[0];
    }

    if (schema.format === "uuid") {
        return "00000000-0000-4000-8000-000000000000";
    }

    if (schema.format === "date") {
        return "2026-12-02";
    }

    if (schema.type === "integer") {
        return schema.minimum ?? 1;
    }

    if (schema.type === "number") {
        return 1;
    }

    if (schema.type === "boolean") {
        return true;
    }

    if (schema.type === "array") {
        return [];
    }

    return "Example value";
}

function getResourceVariable(apiPath) {
    if (apiPath.startsWith("/api/categories")) {
        return "categoryId";
    }

    if (apiPath.startsWith("/api/products")) {
        return "productId";
    }

    if (apiPath.startsWith("/api/batches")) {
        return "batchId";
    }

    return "resourceId";
}

function createRequestBody(apiPath, method, operation) {
    const schema = operation.requestBody
        ?.content?.["application/json"]?.schema;

    if (!schema) return undefined;

    let body = generateExample(schema);

    if (apiPath === "/api/auth/register") {
        body = {
            name: "{{userName}}",
            email: "{{email}}",
            password: "{{password}}"
        };
    }

    if (apiPath === "/api/auth/login") {
        body = {
            email: "{{email}}",
            password: "{{password}}"
        };
    }

    if (apiPath === "/api/categories") {
        body = {
            name: "Postman Test Category",
            description: "Created using Postman"
        };
    }

    if (apiPath === "/api/products") {
        body = {
            name: "Postman Test Product",
            sku: "POSTMAN-001",
            description: "Postman sample product",
            categoryId: "{{categoryId}}"
        };
    }

    if (apiPath === "/api/batches") {
        body = {
            batchNumber: "POSTMAN-B001",
            quantity: 100,
            manufactureDate: "{{manufactureDate}}",
            expiryDate: "{{expiryDate}}",
            productId: "{{productId}}"
        };
    }

    if (method === "patch") {
        if (apiPath === "/api/categories/{id}") {
            body = {
                name: "Updated Postman Category"
            };
        }

        if (apiPath === "/api/products/{id}") {
            body = {
                name: "Updated Postman Product"
            };
        }

        if (apiPath === "/api/batches/{id}") {
            body = {
                expiryDate: "{{expiryDate}}"
            };
        }

        if (apiPath.endsWith("/stock")) {
            body = {
                operation: "DECREASE",
                quantity: 10
            };
        }
    }

    return {
        mode: "raw",
        raw: JSON.stringify(body, null, 2),
        options: {
            raw: {
                language: "json"
            }
        }
    };
}

function createQueryParameters(operation) {
    return (operation.parameters || [])
        .filter(parameter => parameter.in === "query")
        .map(parameter => {
            let value = generateExample(parameter.schema);

            if (parameter.name === "productId") {
                value = "{{productId}}";
            }

            if (parameter.name === "categoryId") {
                value = "{{categoryId}}";
            }

            if (parameter.name === "startDate") {
                value = "{{startDate}}";
            }

            if (parameter.name === "endDate") {
                value = "{{endDate}}";
            }

            return {
                key: parameter.name,
                value: String(value),
                description: parameter.description || "",
                disabled: !parameter.required
            };
        });
}

function createTestScript(apiPath, method, expectedStatus) {
    const lines = [
        `pm.test("Expected HTTP ${expectedStatus}", function () {`,
        `    pm.response.to.have.status(${expectedStatus});`,
        "});",
        "",
        'pm.test("Response is JSON", function () {',
        "    pm.response.to.be.json;",
        "});",
        "",
        'pm.test("Response contains success property", function () {',
        "    const body = pm.response.json();",
        '    pm.expect(body).to.have.property("success");',
        "});"
    ];

    if (
        apiPath === "/api/auth/login" ||
        apiPath === "/api/auth/register"
    ) {
        lines.push(
            "",
            "if (pm.response.code === 200 || pm.response.code === 201) {",
            "    const body = pm.response.json();",
            "    if (body.data && body.data.token) {",
            '        pm.environment.set("token", body.data.token);',
            "    }",
            "    if (body.data && body.data.user) {",
            '        pm.environment.set("userId", body.data.user.id);',
            "    }",
            "}"
        );
    }

    const resourceVariables = {
        "/api/categories": "categoryId",
        "/api/products": "productId",
        "/api/batches": "batchId"
    };

    if (
        method === "post" &&
        resourceVariables[apiPath]
    ) {
        const variable = resourceVariables[apiPath];

        lines.push(
            "",
            "if (pm.response.code === 201) {",
            "    const body = pm.response.json();",
            "    if (body.data && body.data.id) {",
            `        pm.environment.set("${variable}", body.data.id);`,
            "    }",
            "}"
        );
    }

    return lines;
}

let operationCount = 0;

for (const [apiPath, definitions] of Object.entries(openapi.paths)) {

    for (const [method, operation] of Object.entries(definitions)) {

        if (!supportedMethods.includes(method)) {
            continue;
        }

        const folder = folders.get(operation.tags[0]);

        if (!folder) {
            throw new Error("Unknown API module");
        }

        const resourceVariable = getResourceVariable(apiPath);

        const resolvedPath = apiPath.replace(
            "{id}",
            `{{${resourceVariable}}}`
        );

        const queryParameters = createQueryParameters(operation);

        const enabledQuery = queryParameters
            .filter(parameter => !parameter.disabled)
            .map(parameter => `${parameter.key}=${parameter.value}`)
            .join("&");

        const rawUrl = "{{baseUrl}}" + resolvedPath +
            (enabledQuery ? `?${enabledQuery}` : "");

        const body = createRequestBody(
            apiPath,
            method,
            operation
        );

        const publicRoute =
            Array.isArray(operation.security) &&
            operation.security.length === 0;

        let expectedStatus = operation.responses["201"]
            ? 201
            : 200;

        if (apiPath === "/api/auth/admin") {
            expectedStatus = 403;
        }

        const request = {
            method: method.toUpperCase(),

            header: [
                {
                    key: "Accept",
                    value: "application/json"
                },
                ...(body ? [{
                    key: "Content-Type",
                    value: "application/json"
                }] : [])
            ],

            ...(publicRoute ? {
                auth: {
                    type: "noauth"
                }
            } : {}),

            ...(body ? { body } : {}),

            url: {
                raw: rawUrl,
                host: ["{{baseUrl}}"],
                path: resolvedPath.split("/").filter(Boolean),
                ...(queryParameters.length ? {
                    query: queryParameters
                } : {})
            },

            description: operation.description ||
                operation.summary
        };

        folder.item.push({
            name: operation.summary,

            request,

            event: [
                {
                    listen: "test",
                    script: {
                        type: "text/javascript",
                        exec: createTestScript(
                            apiPath,
                            method,
                            expectedStatus
                        )
                    }
                }
            ],

            response: []
        });

        operationCount++;
    }
}

const collection = {
    info: {
        _postman_id: randomUUID(),

        name: "Expiro API v1.0.0",

        description: [
            "Product Expiry Tracking and Waste Prevention API.",
            "",
            "Select the Expiro Local environment.",
            "Configure your local email and password.",
            "Execute login to automatically store the JWT token.",
            "",
            "Resource IDs are saved after successful creation.",
            "Admin access expects HTTP 403 for a normal USER.",
            "",
            "Mutation requests modify inventory.",
            "Use disposable records for create/update/delete testing.",
            "Do not run the entire collection against production."
        ].join("\n"),

        schema:
            "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
    },

    auth: {
        type: "bearer",
        bearer: [
            {
                key: "token",
                value: "{{token}}",
                type: "string"
            }
        ]
    },

    item: [...folders.values()]
};

function utcDateOffset(days) {
    const date = new Date();

    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() + days);

    return date.toISOString().slice(0, 10);
}

const environmentVariables = [
    ["baseUrl", "http://localhost:5000"],
    ["userName", "Postman Test User"],
    ["email", "demo@example.com"],
    ["password", "", "secret"],
    ["token", "", "secret"],
    ["userId", ""],
    ["categoryId", ""],
    ["productId", ""],
    ["batchId", ""],
    ["manufactureDate", utcDateOffset(-30)],
    ["expiryDate", utcDateOffset(90)],
    ["startDate", utcDateOffset(-30)],
    ["endDate", utcDateOffset(365)]
];

const environment = {
    id: randomUUID(),

    name: "Expiro Local",

    values: environmentVariables.map(
        ([key, value, type = "default"]) => ({
            key,
            value,
            type,
            enabled: true
        })
    ),

    _postman_variable_scope: "environment",

    _postman_exported_at: new Date().toISOString(),

    _postman_exported_using: "Expiro Postman Generator"
};

if (operationCount !== 32) {
    throw new Error(
        `Expected 32 operations, received ${operationCount}`
    );
}

const collectionPath = path.join(
    outputDirectory,
    "Expiro.postman_collection.json"
);

const environmentPath = path.join(
    outputDirectory,
    "Expiro-Local.postman_environment.json"
);

fs.writeFileSync(
    collectionPath,
    JSON.stringify(collection, null, 2)
);

fs.writeFileSync(
    environmentPath,
    JSON.stringify(environment, null, 2)
);

console.log("Collection:", collectionPath);
console.log("Environment:", environmentPath);
console.log("Total folders:", collection.item.length);
console.log("Total requests:", operationCount);
console.log("Environment variables:", environment.values.length);
console.log("Postman collection generated successfully");