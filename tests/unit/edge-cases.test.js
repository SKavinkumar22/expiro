import {
    describe,
    it,
    expect,
    vi
} from "vitest";

import {
    startOfUtcDay,
    addUtcDays,
    calculateDaysRemaining,
    getExpiryStatus,
    getExpiryDetails
} from "../../src/utils/expiry.js";

import {
    validateRequest
} from "../../src/middleware/requestValidation.middleware.js";

import {
    errorHandler
} from "../../src/middleware/error.middleware.js";

function createResponse() {
    const res = {
        headersSent: false,
        status: vi.fn(),
        json: vi.fn()
    };

    res.status.mockReturnValue(res);
    res.json.mockReturnValue(res);

    return res;
}

function createRequest(overrides = {}) {
    return {
        method: "GET",
        originalUrl: "/api/products",
        query: {},
        body: undefined,
        requestId: "test-request-id",
        is: vi.fn().mockReturnValue(true),
        ...overrides
    };
}

describe("Additional expiry utility edge cases", () => {

    // TEST 1
    it("supports the default current UTC date", () => {
        const result = startOfUtcDay();

        expect(result.getUTCHours()).toBe(0);
        expect(result.getUTCMinutes()).toBe(0);
        expect(result.getUTCSeconds()).toBe(0);
        expect(result.getUTCMilliseconds()).toBe(0);
    });

    // TEST 2
    it("rejects date arithmetic outside supported range", () => {
        expect(() =>
            addUtcDays(
                "2026-12-02",
                Number.MAX_SAFE_INTEGER
            )
        ).toThrow();
    });

    // TEST 3
    it("rejects unsafe integer expiry values", () => {
        expect(() =>
            getExpiryStatus(
                Number.MAX_SAFE_INTEGER + 1
            )
        ).toThrow();
    });

    // TEST 4
    it("supports the default reference date", () => {
        const today = startOfUtcDay();

        expect(
            calculateDaysRemaining(today)
        ).toBe(0);
    });

    // TEST 5
    it("supports default reference date for expiry details", () => {
        const today = startOfUtcDay();

        const details = getExpiryDetails(today);

        expect(details.daysRemaining).toBe(0);
        expect(details.isExpiringToday).toBe(true);
    });

    // TEST 6
    it("handles large valid remaining-day values", () => {
        expect(
            getExpiryStatus(Number.MAX_SAFE_INTEGER)
        ).toBe("SAFE");
    });
});

describe("Request validation edge cases", () => {

    // TEST 7
    it("rejects excessively long request URLs", () => {
        const req = createRequest({
            originalUrl: "/api/products?" + "a".repeat(5000)
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(res.status).toHaveBeenCalledWith(414);
        expect(next).not.toHaveBeenCalled();
    });

    // TEST 8
    it("rejects excessive query parameter counts", () => {
        const query = Object.fromEntries(
            Array.from(
                { length: 21 },
                (_, index) => [`field${index}`, "value"]
            )
        );

        const req = createRequest({ query });
        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(next).not.toHaveBeenCalled();
    });

    // TEST 9
    it("rejects forbidden query property names", () => {
        const req = createRequest({
            query: { constructor: "invalid" }
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(next).not.toHaveBeenCalled();
    });

    // TEST 10
    it("rejects object-valued query parameters", () => {
        const req = createRequest({
            query: {
                search: { value: "invalid" }
            }
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(res.status).toHaveBeenCalledWith(400);
    });

    // TEST 11
    it("accepts valid numeric query parameters", () => {
        const req = createRequest({
            query: {
                page: "1",
                limit: "10"
            }
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(next).toHaveBeenCalledOnce();
        expect(res.status).not.toHaveBeenCalled();
    });

    // TEST 12
    it("rejects PUT requests without JSON content type", () => {
        const req = createRequest({
            method: "PUT",
            is: vi.fn().mockReturnValue(false)
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(res.status).toHaveBeenCalledWith(415);
    });

    // TEST 13
    it("rejects null JSON request bodies", () => {
        const req = createRequest({
            method: "POST",
            body: null
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(res.status).toHaveBeenCalledWith(400);
    });

    // TEST 14
    it("rejects primitive JSON request bodies", () => {
        const req = createRequest({
            method: "POST",
            body: "invalid"
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(res.status).toHaveBeenCalledWith(400);
    });

    // TEST 15
    it("rejects nested forbidden properties", () => {
        const req = createRequest({
            method: "POST",
            body: {
                nested: {
                    constructor: "invalid"
                }
            }
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(res.status).toHaveBeenCalledWith(400);
    });

    // TEST 16
    it("accepts valid nested JSON objects", () => {
        const req = createRequest({
            method: "POST",
            body: {
                name: "Test",
                nested: {
                    value: true
                }
            }
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(next).toHaveBeenCalledOnce();
    });

    // TEST 17
    it("allows valid GET requests without a body", () => {
        const req = createRequest();

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(next).toHaveBeenCalledOnce();
    });

    // TEST 18
    it("allows valid DELETE requests without a body", () => {
        const req = createRequest({
            method: "DELETE"
        });

        const res = createResponse();
        const next = vi.fn();

        validateRequest(req, res, next);

        expect(next).toHaveBeenCalledOnce();
    });
});

describe("Centralized error handling edge cases", () => {

    function verifyError(error, expectedStatus) {
        const req = createRequest();
        const res = createResponse();
        const next = vi.fn();

        errorHandler(error, req, res, next);

        expect(res.status)
            .toHaveBeenCalledWith(expectedStatus);

        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({
                success: false,
                requestId: "test-request-id"
            })
        );

        return res;
    }

    // TEST 19
    it("handles unsupported content encoding", () => {
        verifyError(
            { type: "encoding.unsupported" },
            415
        );
    });

    // TEST 20
    it("handles unsupported character encoding", () => {
        verifyError(
            { type: "charset.unsupported" },
            415
        );
    });

    // TEST 21
    it("handles database unique constraint violations", () => {
        verifyError({ code: "P2002" }, 409);
    });

    // TEST 22
    it("handles database foreign key violations", () => {
        verifyError({ code: "P2003" }, 409);
    });

    // TEST 23
    it("handles database check constraint violations", () => {
        verifyError({ code: "P2004" }, 409);
    });

    // TEST 24
    it("handles missing database records", () => {
        verifyError({ code: "P2025" }, 404);
    });

    // TEST 25
    it("handles database transaction conflicts", () => {
        verifyError({ code: "P2034" }, 409);
    });

    // TEST 26
    it("handles generic client request errors", () => {
        verifyError({ status: 422 }, 422);
    });

    // TEST 27
    it("sanitizes unexpected internal errors", () => {
        const res = verifyError(
            new Error("Private internal information"),
            500
        );

        const body = res.json.mock.calls[0][0];

        expect(body.message)
            .toBe("Internal server error");

        expect(JSON.stringify(body))
            .not.toContain("Private internal information");
    });

    // TEST 28
    it("delegates errors when headers are already sent", () => {
        const req = createRequest();
        const res = createResponse();
        const next = vi.fn();

        res.headersSent = true;

        const error = new Error("Test error");

        errorHandler(error, req, res, next);

        expect(next).toHaveBeenCalledWith(error);
        expect(res.status).not.toHaveBeenCalled();
    });

    // TEST 29
    it("handles malformed JSON errors", () => {
        verifyError(
            { type: "entity.parse.failed" },
            400
        );
    });

    // TEST 30
    it("handles oversized request errors", () => {
        verifyError(
            { type: "entity.too.large" },
            413
        );
    });
});