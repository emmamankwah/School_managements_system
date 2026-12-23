-- AlterEnum
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';

-- CreateEnum
CREATE TYPE "SchoolStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'PENDING');

-- AlterTable
ALTER TABLE "School"
    ADD COLUMN "status" "SchoolStatus" NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN "suspendedReason" TEXT;
