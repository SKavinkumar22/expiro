import { randomUUID } from "node:crypto";

export const requestLogger = (
    req,
    res,
    next
) => {
    const start = process.hrtime.bigint();

    req.requestId = randomUUID();

    res.setHeader(
        "X-Request-ID",
        req.requestId
    );

    let logged = false;

    const logRequest = event => {
        if (logged) {
            return;
        }

        logged = true;

        const durationMs = Number(
            process.hrtime.bigint() - start
        ) / 1e6;

        const log = {
            timestamp: new Date().toISOString(),
            requestId: req.requestId,
            method: req.method,

            route: req.route
                ? `${req.baseUrl}${req.route.path}`
                : "unmatched-or-middleware",

            statusCode: res.statusCode,

            durationMs:
                Number(durationMs.toFixed(2)),

            event
        };

        console.log(JSON.stringify(log));
    };

    res.on("finish", () =>
        logRequest("completed")
    );

    res.on("close", () =>
        logRequest(
            res.writableFinished
                ? "completed"
                : "connection_closed"
        )
    );

    next();
};