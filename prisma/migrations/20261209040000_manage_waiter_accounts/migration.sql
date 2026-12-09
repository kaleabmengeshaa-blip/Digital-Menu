-- CreateTable
CREATE TABLE "WaiterAccount" (
    "id" TEXT NOT NULL,
    "hotelId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WaiterAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WaiterAccount_hotelId_username_key" ON "WaiterAccount"("hotelId", "username");

-- CreateIndex
CREATE INDEX "WaiterAccount_hotelId_isActive_idx" ON "WaiterAccount"("hotelId", "isActive");

-- AddForeignKey
ALTER TABLE "WaiterAccount" ADD CONSTRAINT "WaiterAccount_hotelId_fkey"
FOREIGN KEY ("hotelId") REFERENCES "Hotel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
