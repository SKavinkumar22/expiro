BEGIN;

ALTER TABLE "Batch"
ADD CONSTRAINT "Batch_quantity_nonnegative"
CHECK ("quantity" >= 0);

ALTER TABLE "Batch"
ADD CONSTRAINT "Batch_valid_date_order"
CHECK (
    "manufactureDate" IS NULL
    OR "expiryDate" > "manufactureDate"
);

COMMIT;
