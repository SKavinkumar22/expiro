const numericQueryFields = new Set([
    "page",
    "limit",
    "days",
    "upcomingLimit",
    "requiredQuantity"
]);

const forbiddenKeys = new Set([
    "__proto__",
    "prototype",
    "constructor"
]);

const reject = (res, req, message, status = 400) =>
    res.status(status).json({
        success: false,
        message,
        requestId: req.requestId
    });

export const validateRequest = (
    req,
    res,
    next
) => {
    if (req.originalUrl.length > 4096) {
        return reject(
            res,
            req,
            "Request URL is too long",
            414
        );
    }

    const query = req.query;

    if (Object.keys(query).length > 20) {
        return reject(
            res,
            req,
            "Too many query parameters"
        );
    }

    for (const [key, value] of Object.entries(query)) {
        if (
            forbiddenKeys.has(key) ||
            typeof value !== "string" ||
            key.includes("[") ||
            key.includes("]")
        ) {
            return reject(
                res,
                req,
                "Invalid query parameter"
            );
        }

        if (
            numericQueryFields.has(key) &&
            !/^\d+$/.test(value)
        ) {
            return reject(
                res,
                req,
                "Invalid numeric query parameter"
            );
        }
    }

    if (["POST", "PATCH", "PUT"].includes(req.method)) {
        if (!req.is("application/json")) {
            return reject(
                res,
                req,
                "Content-Type must be application/json",
                415
            );
        }

        if (
            !req.body ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            return reject(
                res,
                req,
                "Request body must be a JSON object"
            );
        }
    }

    if (req.body && typeof req.body === "object") {
        const stack = [{
            value: req.body,
            depth: 0
        }];

        while (stack.length > 0) {
            const { value, depth } = stack.pop();

            if (depth > 10) {
                return reject(
                    res,
                    req,
                    "Request body nesting is too deep"
                );
            }

            for (const [key, child] of Object.entries(value)) {
                if (forbiddenKeys.has(key)) {
                    return reject(
                        res,
                        req,
                        "Invalid request body field"
                    );
                }

                if (
                    child !== null &&
                    typeof child === "object"
                ) {
                    stack.push({
                        value: child,
                        depth: depth + 1
                    });
                }
            }
        }
    }

    next();
};