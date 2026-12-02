import {
    describe,
    it,
    expect
} from "vitest";

import {
    EXPIRY_STATUS,
    EXPIRY_THRESHOLDS,
    startOfUtcDay,
    addUtcDays,
    calculateDaysRemaining,
    getExpiryStatus,
    getExpiryDetails
} from "../../src/utils/expiry.js";

const REFERENCE_DATE = new Date(
    "2026-12-02T00:00:00.000Z"
);

describe("Expiry constants", () => {

    // TEST 1
    it("defines all five expiry statuses", () => {
        expect(EXPIRY_STATUS).toEqual({
            EXPIRED: "EXPIRED",
            EXPIRING_TODAY: "EXPIRING_TODAY",
            CRITICAL: "CRITICAL",
            NEAR_EXPIRY: "NEAR_EXPIRY",
            SAFE: "SAFE"
        });
    });

    // TEST 2
    it("defines correct expiry thresholds", () => {
        expect(EXPIRY_THRESHOLDS.CRITICAL_DAYS)
            .toBe(7);

        expect(EXPIRY_THRESHOLDS.NEAR_EXPIRY_DAYS)
            .toBe(30);
    });

    // TEST 3
    it("protects expiry constants from modification", () => {
        expect(Object.isFrozen(EXPIRY_STATUS))
            .toBe(true);

        expect(Object.isFrozen(EXPIRY_THRESHOLDS))
            .toBe(true);
    });
});

describe("UTC date normalization", () => {

    // TEST 4
    it("normalizes a date to UTC midnight", () => {
        const result = startOfUtcDay(
            "2026-12-02T18:45:30.123Z"
        );

        expect(result.toISOString())
            .toBe("2026-12-02T00:00:00.000Z");
    });

    // TEST 5
    it("accepts Date objects", () => {
        const result = startOfUtcDay(
            new Date("2026-12-02T10:30:00Z")
        );

        expect(result).toBeInstanceOf(Date);

        expect(result.toISOString())
            .toBe("2026-12-02T00:00:00.000Z");
    });

    // TEST 6
    it("accepts ISO date strings", () => {
        const result = startOfUtcDay("2026-12-02");

        expect(result.toISOString())
            .toBe("2026-12-02T00:00:00.000Z");
    });

    // TEST 7
    it("does not mutate the original date", () => {
        const original = new Date(
            "2026-12-02T15:30:00.000Z"
        );

        const originalValue = original.getTime();

        const result = startOfUtcDay(original);

        expect(original.getTime())
            .toBe(originalValue);

        expect(result).not.toBe(original);
    });

    // TEST 8
    it("rejects invalid date strings", () => {
        expect(() => startOfUtcDay("invalid-date"))
            .toThrow();
    });

    // TEST 9
    it("rejects invalid Date objects", () => {
        expect(() => startOfUtcDay(new Date(NaN)))
            .toThrow();
    });

    // TEST 10
    it("correctly handles timezone offsets", () => {
        const result = startOfUtcDay(
            "2026-12-02T01:00:00+05:30"
        );

        expect(result.toISOString())
            .toBe("2026-12-01T00:00:00.000Z");
    });
});

describe("UTC date arithmetic", () => {

    // TEST 11
    it("adds positive days correctly", () => {
        expect(
            addUtcDays(REFERENCE_DATE, 7)
                .toISOString()
        ).toBe("2026-12-09T00:00:00.000Z");
    });

    // TEST 12
    it("subtracts days correctly", () => {
        expect(
            addUtcDays(REFERENCE_DATE, -2)
                .toISOString()
        ).toBe("2026-11-30T00:00:00.000Z");
    });

    // TEST 13
    it("supports zero-day offsets", () => {
        expect(
            addUtcDays(REFERENCE_DATE, 0)
                .toISOString()
        ).toBe("2026-12-02T00:00:00.000Z");
    });

    // TEST 14
    it("handles month transitions", () => {
        expect(
            addUtcDays("2026-01-31", 1)
                .toISOString()
        ).toBe("2026-02-01T00:00:00.000Z");
    });

    // TEST 15
    it("handles year transitions", () => {
        expect(
            addUtcDays("2026-12-31", 1)
                .toISOString()
        ).toBe("2027-01-01T00:00:00.000Z");
    });

    // TEST 16
    it("handles leap years", () => {
        expect(
            addUtcDays("2028-02-28", 1)
                .toISOString()
        ).toBe("2028-02-29T00:00:00.000Z");
    });

    // TEST 17
    it("handles non-leap years", () => {
        expect(
            addUtcDays("2027-02-28", 1)
                .toISOString()
        ).toBe("2027-03-01T00:00:00.000Z");
    });

    // TEST 18
    it("rejects fractional day offsets", () => {
        expect(() =>
            addUtcDays(REFERENCE_DATE, 1.5)
        ).toThrow();
    });

    // TEST 19
    it("rejects non-finite day offsets", () => {
        expect(() =>
            addUtcDays(REFERENCE_DATE, Infinity)
        ).toThrow();

        expect(() =>
            addUtcDays(REFERENCE_DATE, NaN)
        ).toThrow();
    });

    // TEST 20
    it("does not mutate the original date", () => {
        const original = new Date(
            "2026-12-02T12:00:00.000Z"
        );

        const originalValue = original.getTime();

        addUtcDays(original, 10);

        expect(original.getTime())
            .toBe(originalValue);
    });
});

describe("Days remaining calculation", () => {

    // TEST 21
    it("calculates positive remaining days", () => {
        expect(
            calculateDaysRemaining(
                "2026-12-09",
                REFERENCE_DATE
            )
        ).toBe(7);
    });

    // TEST 22
    it("calculates negative remaining days", () => {
        expect(
            calculateDaysRemaining(
                "2026-11-30",
                REFERENCE_DATE
            )
        ).toBe(-2);
    });

    // TEST 23
    it("returns zero for today's expiry", () => {
        expect(
            calculateDaysRemaining(
                "2026-12-02",
                REFERENCE_DATE
            )
        ).toBe(0);
    });

    // TEST 24
    it("ignores time differences within the same UTC day", () => {
        expect(
            calculateDaysRemaining(
                "2026-12-02T23:59:59Z",
                "2026-12-02T00:00:01Z"
            )
        ).toBe(0);
    });

    // TEST 25
    it("calculates across calendar years", () => {
        expect(
            calculateDaysRemaining(
                "2027-01-01",
                "2026-12-31"
            )
        ).toBe(1);
    });

    // TEST 26
    it("rejects invalid expiry dates", () => {
        expect(() =>
            calculateDaysRemaining(
                "invalid-date",
                REFERENCE_DATE
            )
        ).toThrow();
    });

    // TEST 27
    it("rejects invalid reference dates", () => {
        expect(() =>
            calculateDaysRemaining(
                "2026-12-09",
                "invalid-date"
            )
        ).toThrow();
    });
});

describe("Expiry status classification", () => {

    // TEST 28
    it("classifies negative days as expired", () => {
        expect(getExpiryStatus(-1))
            .toBe(EXPIRY_STATUS.EXPIRED);

        expect(getExpiryStatus(-100))
            .toBe(EXPIRY_STATUS.EXPIRED);
    });

    // TEST 29
    it("classifies zero days as expiring today", () => {
        expect(getExpiryStatus(0))
            .toBe(EXPIRY_STATUS.EXPIRING_TODAY);
    });

    // TEST 30
    it("classifies one day as critical", () => {
        expect(getExpiryStatus(1))
            .toBe(EXPIRY_STATUS.CRITICAL);
    });

    // TEST 31
    it("classifies seven days as critical", () => {
        expect(getExpiryStatus(7))
            .toBe(EXPIRY_STATUS.CRITICAL);
    });

    // TEST 32
    it("classifies eight days as near expiry", () => {
        expect(getExpiryStatus(8))
            .toBe(EXPIRY_STATUS.NEAR_EXPIRY);
    });

    // TEST 33
    it("classifies thirty days as near expiry", () => {
        expect(getExpiryStatus(30))
            .toBe(EXPIRY_STATUS.NEAR_EXPIRY);
    });

    // TEST 34
    it("classifies thirty-one days as safe", () => {
        expect(getExpiryStatus(31))
            .toBe(EXPIRY_STATUS.SAFE);
    });

    // TEST 35
    it("rejects invalid remaining-day values", () => {
        for (const value of [
            1.5,
            NaN,
            Infinity,
            "7",
            null
        ]) {
            expect(() => getExpiryStatus(value))
                .toThrow();
        }
    });
});

describe("Complete expiry details", () => {

    function verifyDetails(days, status, activeFlag) {
        const expiryDate = addUtcDays(
            REFERENCE_DATE,
            days
        );

        const details = getExpiryDetails(
            expiryDate,
            REFERENCE_DATE
        );

        expect(details.daysRemaining).toBe(days);
        expect(details.expiryStatus).toBe(status);

        const flags = [
            "isExpired",
            "isExpiringToday",
            "isCritical",
            "isNearExpiry",
            "isSafe"
        ];

        for (const flag of flags) {
            expect(details[flag])
                .toBe(flag === activeFlag);
        }
    }

    // TEST 36
    it("returns correct expired inventory details", () => {
        verifyDetails(
            -1,
            EXPIRY_STATUS.EXPIRED,
            "isExpired"
        );
    });

    // TEST 37
    it("returns correct expiring-today details", () => {
        verifyDetails(
            0,
            EXPIRY_STATUS.EXPIRING_TODAY,
            "isExpiringToday"
        );
    });

    // TEST 38
    it("returns correct critical inventory details", () => {
        verifyDetails(
            7,
            EXPIRY_STATUS.CRITICAL,
            "isCritical"
        );
    });

    // TEST 39
    it("returns correct near-expiry inventory details", () => {
        verifyDetails(
            30,
            EXPIRY_STATUS.NEAR_EXPIRY,
            "isNearExpiry"
        );
    });

    // TEST 40
    it("returns correct safe inventory details", () => {
        verifyDetails(
            31,
            EXPIRY_STATUS.SAFE,
            "isSafe"
        );
    });
});