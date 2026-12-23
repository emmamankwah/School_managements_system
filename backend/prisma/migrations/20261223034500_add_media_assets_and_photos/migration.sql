-- CreateEnum
CREATE TYPE "MediaCategory" AS ENUM ('SCHOOL_LOGO', 'STUDENT_PHOTO', 'TEACHER_PHOTO', 'ASSIGNMENT_FILE', 'SUBMISSION_FILE', 'DOCUMENT');

-- AlterTable
ALTER TABLE "School" ADD COLUMN "logoUrl" TEXT;
ALTER TABLE "Student" ADD COLUMN "photoUrl" TEXT;
ALTER TABLE "Teacher" ADD COLUMN "photoUrl" TEXT;

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "uploadedByUserId" TEXT,
    "category" "MediaCategory" NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MediaAsset_schoolId_category_idx" ON "MediaAsset"("schoolId", "category");

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
