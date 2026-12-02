export const EXPIRY_STATUS = Object.freeze({
    EXPIRED: "EXPIRED",
    EXPIRING_TODAY: "EXPIRING_TODAY",
    CRITICAL: "CRITICAL",
    NEAR_EXPIRY: "NEAR_EXPIRY",
    SAFE: "SAFE"
});

export const EXPIRY_THRESHOLDS = Object.freeze({
    CRITICAL_DAYS: 7,
    NEAR_EXPIRY_DAYS: 30
});

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const startOfUtcDay = (value = new Date()) => {
    if (
        !(value instanceof Date) &&
        typeof value !== "string"
    ) {
        throw new TypeError("Invalid date value");
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw new TypeError("Invalid date value");
    }

    date.setUTCHours(0, 0, 0, 0);

    return date;
};

export const addUtcDays = (value, days) => {
    if (!Number.isSafeInteger(days)) {
        throw new TypeError("Days must be an integer");
    }

    const date = startOfUtcDay(value);

    date.setUTCDate(date.getUTCDate() + days);

    if (Number.isNaN(date.getTime())) {
        throw new RangeError("Date exceeds supported range");
    }

    return date;
};

export const calculateDaysRemaining = (
    expiryDate,
    referenceDate = new Date()
) => {
    const expiry = startOfUtcDay(expiryDate);
    const today = startOfUtcDay(referenceDate);

    return Math.round(
        (expiry.getTime() - today.getTime()) / MS_PER_DAY
    );
};

export const getExpiryStatus = (daysRemaining) => {
    if (!Number.isSafeInteger(daysRemaining)) {
        throw new TypeError(
            "Days remaining must be an integer"
        );
    }

    if (daysRemaining < 0) {
        return EXPIRY_STATUS.EXPIRED;
    }

    if (daysRemaining === 0) {
        return EXPIRY_STATUS.EXPIRING_TODAY;
    }

    if (
        daysRemaining <= EXPIRY_THRESHOLDS.CRITICAL_DAYS
    ) {
        return EXPIRY_STATUS.CRITICAL;
    }

    if (
        daysRemaining <= EXPIRY_THRESHOLDS.NEAR_EXPIRY_DAYS
    ) {
        return EXPIRY_STATUS.NEAR_EXPIRY;
    }

    return EXPIRY_STATUS.SAFE;
};

export const getExpiryDetails = (
    expiryDate,
    referenceDate = new Date()
) => {
    const daysRemaining = calculateDaysRemaining(
        expiryDate,
        referenceDate
    );

    const expiryStatus = getExpiryStatus(daysRemaining);

    return {
        daysRemaining,
        expiryStatus,
        isExpired: daysRemaining < 0,
        isExpiringToday: daysRemaining === 0,
        isCritical:
            expiryStatus === EXPIRY_STATUS.CRITICAL,
        isNearExpiry:
            expiryStatus === EXPIRY_STATUS.NEAR_EXPIRY,
        isSafe:
            expiryStatus === EXPIRY_STATUS.SAFE
    };
};