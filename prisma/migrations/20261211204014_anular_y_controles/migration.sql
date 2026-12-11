-- AlterEnum
ALTER TYPE "CreditType" ADD VALUE 'SALE_VOID';

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "voidReason" TEXT,
ADD COLUMN     "voidedAt" TIMESTAMP(3),
ADD COLUMN     "voidedById" TEXT;

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "sellerCanRefund" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "sellerMaxDiscount" DECIMAL(5,2) NOT NULL DEFAULT 10;
