-- CreateTable
CREATE TABLE "StoreSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "serviceablePincodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "deliveryChargePaise" INTEGER NOT NULL DEFAULT 0,
    "minimumOrderPaise" INTEGER NOT NULL DEFAULT 0,
    "pickupEnabled" BOOLEAN NOT NULL DEFAULT true,
    "deliveryEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreSettings_pkey" PRIMARY KEY ("id")
);
