-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "staffId" TEXT;

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "VendorStaff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
