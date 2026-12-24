-- CreateEnum
CREATE TYPE "AccountPurpose" AS ENUM ('CUSTOMER', 'PROFESSIONAL', 'BUSINESS');

-- CreateEnum
CREATE TYPE "OnboardingStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ProviderType" AS ENUM ('PROFESSIONAL', 'BUSINESS');

-- CreateEnum
CREATE TYPE "PricingType" AS ENUM ('FIXED', 'STARTING_FROM', 'CONSULTATION');

-- CreateEnum
CREATE TYPE "CategoryKind" AS ENUM ('SERVICE', 'PROFESSIONAL');

-- DropIndex
DROP INDEX "VendorStaff_userId_key";

-- AlterTable
ALTER TABLE "BusinessHour" ADD COLUMN     "breakEnd" TEXT,
ADD COLUMN     "breakStart" TEXT;

-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "allowedCategorySlugs" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "kind" "CategoryKind" NOT NULL DEFAULT 'SERVICE';

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "pricingType" "PricingType" NOT NULL DEFAULT 'FIXED';

-- AlterTable
ALTER TABLE "StaffHour" ADD COLUMN     "breakEnd" TEXT,
ADD COLUMN     "breakStart" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "accountPurpose" "AccountPurpose",
ADD COLUMN     "onboardingCompletedAt" TIMESTAMP(3),
ADD COLUMN     "onboardingStatus" "OnboardingStatus" NOT NULL DEFAULT 'NOT_STARTED',
ADD COLUMN     "onboardingStep" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "isPublished" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "onboardingStep" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "primaryCategoryId" TEXT,
ADD COLUMN     "profileType" "ProviderType" NOT NULL DEFAULT 'BUSINESS',
ADD COLUMN     "profileViews" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "registeredName" TEXT,
ADD COLUMN     "website" TEXT,
ADD COLUMN     "workArrangements" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "yearsExperience" INTEGER;

-- AlterTable
ALTER TABLE "VendorLocation" ADD COLUMN     "area" TEXT;

-- AlterTable
ALTER TABLE "VendorStaff" ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "inviteExpiresAt" TIMESTAMP(3),
ADD COLUMN     "inviteTokenHash" TEXT,
ADD COLUMN     "invitedAt" TIMESTAMP(3),
ADD COLUMN     "profileImage" TEXT,
ADD COLUMN     "title" TEXT,
ALTER COLUMN "role" SET DEFAULT 'STAFF';

-- CreateTable
CREATE TABLE "CustomerProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT NOT NULL DEFAULT 'Nigeria',
    "bio" TEXT,
    "image" TEXT,
    "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Lagos',
    "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceTemplate" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionPlan" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "maxCategories" INTEGER,
    "maxStaff" INTEGER,
    "maxActiveServices" INTEGER,
    "maxPortfolioPosts" INTEGER,
    "advancedAnalytics" BOOLEAN NOT NULL DEFAULT false,
    "premiumVisibility" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountEntitlement" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3),

    CONSTRAINT "AccountEntitlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_ProviderServiceCategories" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ProviderServiceCategories_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_StaffServices" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_StaffServices_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomerProfile_userId_key" ON "CustomerProfile"("userId");

-- CreateIndex
CREATE INDEX "CustomerProfile_city_state_idx" ON "CustomerProfile"("city", "state");

-- CreateIndex
CREATE INDEX "ServiceTemplate_categoryId_isActive_sortOrder_idx" ON "ServiceTemplate"("categoryId", "isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceTemplate_categoryId_name_key" ON "ServiceTemplate"("categoryId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionPlan_slug_key" ON "SubscriptionPlan"("slug");

-- CreateIndex
CREATE INDEX "AccountEntitlement_vendorId_status_idx" ON "AccountEntitlement"("vendorId", "status");

-- CreateIndex
CREATE INDEX "_ProviderServiceCategories_B_index" ON "_ProviderServiceCategories"("B");

-- CreateIndex
CREATE INDEX "_StaffServices_B_index" ON "_StaffServices"("B");

-- CreateIndex
CREATE INDEX "Category_kind_isActive_sortOrder_idx" ON "Category"("kind", "isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "Vendor_profileType_isPublished_idx" ON "Vendor"("profileType", "isPublished");

-- CreateIndex
CREATE UNIQUE INDEX "VendorStaff_inviteTokenHash_key" ON "VendorStaff"("inviteTokenHash");

-- CreateIndex
CREATE INDEX "VendorStaff_userId_isActive_idx" ON "VendorStaff"("userId", "isActive");

-- CreateIndex
CREATE INDEX "VendorStaff_email_idx" ON "VendorStaff"("email");

-- CreateIndex
CREATE UNIQUE INDEX "VendorStaff_vendorId_userId_key" ON "VendorStaff"("vendorId", "userId");

-- AddForeignKey
ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_primaryCategoryId_fkey" FOREIGN KEY ("primaryCategoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerProfile" ADD CONSTRAINT "CustomerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceTemplate" ADD CONSTRAINT "ServiceTemplate_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountEntitlement" ADD CONSTRAINT "AccountEntitlement_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountEntitlement" ADD CONSTRAINT "AccountEntitlement_planId_fkey" FOREIGN KEY ("planId") REFERENCES "SubscriptionPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ProviderServiceCategories" ADD CONSTRAINT "_ProviderServiceCategories_A_fkey" FOREIGN KEY ("A") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ProviderServiceCategories" ADD CONSTRAINT "_ProviderServiceCategories_B_fkey" FOREIGN KEY ("B") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StaffServices" ADD CONSTRAINT "_StaffServices_A_fkey" FOREIGN KEY ("A") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StaffServices" ADD CONSTRAINT "_StaffServices_B_fkey" FOREIGN KEY ("B") REFERENCES "VendorStaff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
