import { createHash, randomBytes } from "node:crypto";
import { prisma } from "./prisma";

export const CUSTOMER_INTERESTS = [
  "hair",
  "braids",
  "wigs",
  "barbing",
  "nails",
  "lashes",
  "makeup",
  "brows",
  "skincare",
  "hair-treatments",
] as const;

export const WORK_ARRANGEMENTS = [
  "OWN_SALON",
  "FROM_HOME",
  "TRAVEL_TO_CUSTOMERS",
  "MOBILE",
  "MULTIPLE_LOCATIONS",
] as const;

export const BUSINESS_TYPES = [
  "SALON",
  "BARBERSHOP",
  "NAIL_STUDIO",
  "LASH_STUDIO",
  "MAKEUP_STUDIO",
  "BROW_STUDIO",
  "OTHER",
] as const;

export const STAFF_ROLES = ["STAFF", "MANAGER"] as const;

export type AccountPurposeValue = "CUSTOMER" | "PROFESSIONAL" | "BUSINESS";
export type BusinessTypeValue = (typeof BUSINESS_TYPES)[number];
export type StaffRoleValue = (typeof STAFF_ROLES)[number];

export type OwnedProviderSummary = {
  id: string;
  slug: string;
  businessName: string;
  profileType: "PROFESSIONAL" | "BUSINESS";
  onboardingCompleted: boolean;
  onboardingStep: number;
};

export type OnboardingState = {
  purpose: AccountPurposeValue | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  step: number;
  destination: string;
  ownedProvider: OwnedProviderSummary | null;
  staffAt: { id: string; role: string; vendorId: string; businessName: string; slug: string } | null;
};

/** Server-side source of truth for where a signed-in user should land next. */
export async function resolveOnboardingState(userId: string): Promise<OnboardingState> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      accountPurpose: true,
      onboardingStatus: true,
      onboardingStep: true,
      customerProfile: { select: { onboardingCompleted: true } },
      vendor: { select: { id: true, slug: true, businessName: true, profileType: true, onboardingCompleted: true, onboardingStep: true } },
      staff: {
        where: { isActive: true, acceptedAt: { not: null } },
        orderBy: { acceptedAt: "asc" },
        select: { id: true, role: true, vendorId: true, vendor: { select: { businessName: true, slug: true, userId: true } } },
      },
    },
  });

  if (!user) {
    return { purpose: null, status: "NOT_STARTED", step: 0, destination: "/onboarding", ownedProvider: null, staffAt: null };
  }

  const ownedProvider = user.vendor;
  const staffRow = user.staff.find((member) => member.vendor.userId !== userId) ?? null;
  const staffAt = staffRow
    ? { id: staffRow.id, role: staffRow.role, vendorId: staffRow.vendorId, businessName: staffRow.vendor.businessName, slug: staffRow.vendor.slug }
    : null;

  let purpose: AccountPurposeValue | null = user.accountPurpose;
  if (!purpose && ownedProvider) purpose = ownedProvider.profileType;
  if (!purpose && staffAt) purpose = "BUSINESS";

  let destination = "/onboarding";
  let status: OnboardingState["status"] = user.onboardingStatus;
  let step = user.onboardingStep;

  if (!purpose) {
    destination = "/onboarding";
  } else if (purpose === "CUSTOMER") {
    if (user.customerProfile?.onboardingCompleted) {
      destination = "/discover";
      if (status !== "COMPLETED") status = "COMPLETED";
    } else {
      destination = "/onboarding/customer";
      if (status === "NOT_STARTED") status = "IN_PROGRESS";
    }
  } else if (purpose === "PROFESSIONAL") {
    if (ownedProvider?.profileType === "PROFESSIONAL" && ownedProvider.onboardingCompleted) {
      destination = "/dashboard";
      status = "COMPLETED";
      step = ownedProvider.onboardingStep;
    } else {
      destination = "/onboarding/professional";
      if (status === "NOT_STARTED") status = "IN_PROGRESS";
      step = ownedProvider?.profileType === "PROFESSIONAL" ? ownedProvider.onboardingStep : 0;
    }
  } else {
    if (ownedProvider?.profileType === "BUSINESS" && ownedProvider.onboardingCompleted) {
      destination = "/business/dashboard";
      status = "COMPLETED";
      step = ownedProvider.onboardingStep;
    } else if (ownedProvider?.profileType === "BUSINESS") {
      destination = "/onboarding/business";
      if (status === "NOT_STARTED") status = "IN_PROGRESS";
      step = ownedProvider.onboardingStep;
    } else if (staffAt) {
      destination = "/staff/dashboard";
      status = "COMPLETED";
    } else {
      destination = "/onboarding/business";
      if (status === "NOT_STARTED") status = "IN_PROGRESS";
      step = 0;
    }
  }

  return { purpose, status, step, destination, ownedProvider, staffAt };
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "provider";
}

/** Picks a unique public slug for a provider profile, starting from the preferred base. */
export async function uniqueProviderSlug(preferredBase: string) {
  const base = slugify(preferredBase);
  const existing = await prisma.vendor.findMany({
    where: { OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }] },
    select: { slug: true },
  });
  const taken = new Set(existing.map((row) => row.slug));
  if (!taken.has(base)) return base;
  for (let suffix = 2; suffix < 1000; suffix++) {
    const candidate = `${base}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${randomBytes(3).toString("hex")}`;
}

export function generateInviteToken() {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(token: string) {
  return createHash("sha256").update(`blook-staff-invite:${token}`).digest("hex");
}

/** Categories a provider is allowed to attach services and portfolio posts to. */
export async function allowedCategoriesForProvider(
  vendor: { id: string; profileType: "PROFESSIONAL" | "BUSINESS"; primaryCategoryId: string | null },
  client: Pick<typeof prisma, "category" | "vendor"> = prisma,
) {
  const active = await client.category.findMany({
    where: { kind: "SERVICE", isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, slug: true, name: true },
  });
  if (vendor.profileType === "BUSINESS") {
    const owner = await client.vendor.findUnique({
      where: { id: vendor.id },
      select: { serviceCategories: { where: { kind: "SERVICE", isActive: true }, select: { id: true } } },
    });
    const allowedIds = new Set(owner?.serviceCategories.map((category) => category.id) ?? []);
    return active.filter((category) => allowedIds.has(category.id));
  }
  if (!vendor.primaryCategoryId) return [];
  const primary = await client.category.findUnique({
    where: { id: vendor.primaryCategoryId },
    select: { slug: true, allowedCategorySlugs: true },
  });
  if (!primary) return [];
  if (primary.slug === "other-professional" || primary.allowedCategorySlugs.length === 0) return active;
  const allowed = new Set(primary.allowedCategorySlugs);
  return active.filter((category) => allowed.has(category.slug));
}

export async function activeBusinessAccess(userId: string, vendorId: string) {
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { id: true, userId: true, profileType: true, onboardingCompleted: true } });
  if (!vendor) return null;
  if (vendor.userId === userId) return { vendor, role: "OWNER" as const, staffId: null };
  const staff = await prisma.vendorStaff.findFirst({
    where: { vendorId, userId, isActive: true, acceptedAt: { not: null } },
    select: { id: true, role: true },
  });
  if (!staff) return null;
  return { vendor, role: staff.role === "MANAGER" ? ("MANAGER" as const) : ("STAFF" as const), staffId: staff.id };
}

export function providerDestination(profileType: "PROFESSIONAL" | "BUSINESS") {
  return profileType === "PROFESSIONAL" ? "/dashboard" : "/business/dashboard";
}
