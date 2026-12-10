ALTER TABLE "Hotel"
ADD COLUMN "waiterAccountsEverCreated" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Hotel"
SET "waiterAccountsEverCreated" = true
WHERE EXISTS (
    SELECT 1
    FROM "WaiterAccount"
    WHERE "WaiterAccount"."hotelId" = "Hotel"."id"
);
