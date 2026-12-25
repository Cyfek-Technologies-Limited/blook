-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "templateId" TEXT;

-- CreateIndex
CREATE INDEX "Post_templateId_idx" ON "Post"("templateId");

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ServiceTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Professional onboarding no longer has a Services step, so steps after it move up by one.
UPDATE "Vendor"
SET "onboardingStep" = CASE
  WHEN "onboardingStep" = 2 THEN 1
  WHEN "onboardingStep" > 2 THEN "onboardingStep" - 1
  ELSE "onboardingStep"
END
WHERE "profileType" = 'PROFESSIONAL' AND "onboardingStep" BETWEEN 1 AND 6;

UPDATE "User"
SET "onboardingStep" = CASE
  WHEN "onboardingStep" = 2 THEN 1
  WHEN "onboardingStep" > 2 THEN "onboardingStep" - 1
  ELSE "onboardingStep"
END
WHERE "accountPurpose" = 'PROFESSIONAL' AND "onboardingStep" BETWEEN 1 AND 6;
