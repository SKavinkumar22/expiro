export const notFound = (
    req,
    res
) => {
    return res.status(404).json({
        success: false,
        message: "Route not found",
        requestId: req.requestId
    });
};

export const errorHandler = (
    error,
    req,
    res,
    next
) => {
    if (res.headersSent) {
        return next(error);
    }

    let status = 500;
    let message = "Internal server error";

    if (error.type === "entity.too.large") {
        status = 413;
        message = "Request body is too large";
    } else if (error.type === "entity.parse.failed") {
        status = 400;
        message = "Invalid JSON request body";
    } else if (
        error.type === "encoding.unsupported" ||
        error.type === "charset.unsupported"
    ) {
        status = 415;
        message = "Unsupported request encoding";
    } else if (error.code === "CORS_DENIED") {
        status = 403;
        message = "Origin is not allowed";
    } else if (error.code === "P2002") {
        status = 409;
        message = "Resource already exists";
    } else if (error.code === "P2003") {
        status = 409;
        message = "Resource relationship conflict";
    } else if (error.code === "P2004") {
        status = 409;
        message = "Database constraint violation";
    } else if (error.code === "P2025") {
        status = 404;
        message = "Resource not found";
    } else if (error.code === "P2034") {
        status = 409;
        message = "Concurrent operation conflict. Please retry.";
    } else if (
        Number.isInteger(error.status) &&
        error.status >= 400 &&
        error.status < 500
    ) {
        status = error.status;
        message = "Invalid request";
    }

    if (status >= 500) {
        console.error(JSON.stringify({
            timestamp: new Date().toISOString(),
            requestId: req.requestId,
            event: "server_error",
            errorName: error.name,
            errorCode: error.code || "UNEXPECTED_ERROR"
        }));
    }

    return res.status(status).json({
        success: false,
        message,
        requestId: req.requestId
    });
};