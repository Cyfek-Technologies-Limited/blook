import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/request";
import { env } from "@/lib/env";
import { sendStaffInvitationEmail } from "@/lib/auth";
import { isManagedMediaUrl } from "@/lib/media-url";
import {
  allowedCategoriesForProvider,
  BUSINESS_TYPES,
  CUSTOMER_INTERESTS,
  generateInviteToken,
  hashInviteToken,
  resolveOnboardingState,
  STAFF_ROLES,
  uniqueProviderSlug,
  WORK_ARRANGEMENTS,
} from "@/lib/onboarding";
import type { Params } from "@/modules/api";

const mediaUrl = z.url().refine(isManagedMediaUrl, "Upload media to Blook storage before saving it");
// Optional profile images tolerate any URL (e.g. an external OAuth avatar) and only persist Blook-hosted ones.
const optionalImageUrl = z.string().trim().max(2048).nullable().optional();
function managedImageOrNull(value: string | null | undefined) {
  return value && isManagedMediaUrl(value) ? value : null;
}
const timeText = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM times");
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const optionalUrlText = z.string().trim().max(300).nullable().optional();

function validTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

async function body(request: Request) {
  return request.json().catch(() => ({}));
}

const hourSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  isClosed: z.boolean().default(false),
  openTime: timeText.default("09:00"),
  closeTime: timeText.default("18:00"),
  breakStart: timeText.nullable().optional(),
  breakEnd: timeText.nullable().optional(),
});

function validateHours(hours: z.infer<typeof hourSchema>[]) {
  const days = new Set<number>();
  for (const hour of hours) {
    if (days.has(hour.dayOfWeek)) return "Each day can only appear once";
    days.add(hour.dayOfWeek);
    if (hour.isClosed) continue;
    if (hour.openTime >= hour.closeTime) return "Closing time must be after opening time";
    if ((hour.breakStart && !hour.breakEnd) || (!hour.breakStart && hour.breakEnd)) return "Add both a break start and break end";
    if (hour.breakStart && hour.breakEnd && (hour.breakStart >= hour.breakEnd || hour.breakStart < hour.openTime || hour.breakEnd > hour.closeTime)) {
      return "Break time must fall inside working hours";
    }
  }
  return null;
}

const serviceInputSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(2, "Service name is required").max(120),
  categoryId: z.string().min(1).optional(),
  description: optionalText(3000),
  price: z.number().int().min(0).max(2_000_000_000).optional(),
  pricingType: z.enum(["FIXED", "STARTING_FROM", "CONSULTATION"]).optional(),
  durationMinutes: z.number().int().min(5).max(1440).optional(),
  image: mediaUrl.nullable().optional(),
  isActive: z.boolean().optional(),
});

const portfolioMediaSchema = z.object({
  mediaUrl,
  thumbnailUrl: mediaUrl.optional(),
  mediaType: z.enum(["IMAGE", "VIDEO"]).default("IMAGE"),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
});

const portfolioPostSchema = z.object({
  caption: z.string().trim().max(2000).nullable().optional(),
  categoryId: z.string().min(1, "Choose a category for this post"),
  serviceId: z.string().min(1).nullable().optional(),
  staffId: z.string().min(1).nullable().optional(),
  locationId: z.string().min(1).nullable().optional(),
  media: z.array(portfolioMediaSchema).min(1, "Add at least one photo or video").max(10),
});

const providerInclude = {
  primaryCategory: true,
  serviceCategories: { where: { kind: "SERVICE" as const }, orderBy: [{ sortOrder: "asc" as const }, { name: "asc" as const }] },
  locations: { where: { isActive: true }, orderBy: [{ isPrimary: "desc" as const }, { createdAt: "asc" as const }] },
  services: {
    orderBy: { createdAt: "asc" as const },
    include: { category: { select: { id: true, name: true, slug: true } }, staff: { select: { id: true, name: true } } },
  },
  posts: {
    orderBy: { createdAt: "desc" as const },
    include: {
      media: { orderBy: { displayOrder: "asc" as const } },
      category: { select: { id: true, name: true, slug: true } },
      service: { select: { id: true, name: true } },
      staff: { select: { id: true, name: true } },
    },
  },
  hours: { orderBy: { dayOfWeek: "asc" as const } },
  staff: {
    where: { isActive: true },
    orderBy: { createdAt: "asc" as const },
    include: {
      services: { select: { id: true, name: true } },
      hours: { orderBy: { dayOfWeek: "asc" as const } },
      user: { select: { id: true, username: true, image: true } },
    },
  },
} satisfies Prisma.VendorInclude;

async function getProviderDetails(vendorId: string) {
  return prisma.vendor.findUnique({ where: { id: vendorId }, include: providerInclude });
}

function publicMember(member: {
  id: string;
  name: string;
  email: string | null;
  phoneNumber: string | null;
  role: string;
  title: string | null;
  profileImage: string | null;
  isActive: boolean;
  invitedAt: Date | null;
  acceptedAt: Date | null;
  inviteExpiresAt: Date | null;
  userId: string | null;
  services?: { id: string; name: string }[];
  hours?: { dayOfWeek: number; openTime: string; closeTime: string; breakStart: string | null; breakEnd: string | null; isClosed: boolean }[];
}) {
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    phoneNumber: member.phoneNumber,
    role: member.role === "MANAGER" ? "MANAGER" : "STAFF",
    title: member.title,
    profileImage: member.profileImage,
    isActive: member.isActive,
    invitedAt: member.invitedAt,
    acceptedAt: member.acceptedAt,
    inviteExpiresAt: member.inviteExpiresAt,
    status: member.acceptedAt ? "ACTIVE" : member.isActive ? "INVITED" : "REMOVED",
    linked: Boolean(member.userId),
    services: member.services ?? [],
    hours: member.hours ?? [],
  };
}

async function markOnboardingStep(userId: string, step: number) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { onboardingStep: true, accountPurpose: true } });
  if (!user) return;
  const data: Prisma.UserUpdateInput = {};
  if (user.onboardingStep < step) data.onboardingStep = step;
  if (user.accountPurpose !== "PROFESSIONAL" && user.accountPurpose !== "BUSINESS") return;
  await prisma.user.update({ where: { id: userId }, data });
}

async function saveServicesForVendor(vendor: { id: string; profileType: "PROFESSIONAL" | "BUSINESS"; primaryCategoryId: string | null }, inputs: z.infer<typeof serviceInputSchema>[]) {
  const allowed = await allowedCategoriesForProvider(vendor);
  const allowedIds = new Set(allowed.map((category) => category.id));
  if (!allowed.length) {
    return { error: fail("Choose your service categories before adding services.", 409, "NO_SERVICE_CATEGORIES") } as const;
  }
  const existing = await prisma.service.findMany({ where: { vendorId: vendor.id }, select: { id: true, name: true, categoryId: true, pricingType: true, price: true } });
  const existingById = new Map(existing.map((service) => [service.id, service]));
  const savedIds: string[] = [];

  try {
    await prisma.$transaction(async (tx) => {
      for (const input of inputs) {
        const categoryId = input.categoryId ?? allowed[0]!.id;
      if (!allowedIds.has(categoryId)) {
        const blocked = await tx.category.findUnique({ where: { id: categoryId }, select: { name: true } });
        throw Object.assign(new Error(`Your ${vendor.profileType === "PROFESSIONAL" ? "professional category" : "selected business categories"} do not allow ${blocked?.name ?? "that"} services.`), { code: "CATEGORY_NOT_ALLOWED" });
      }
      const pricingType = input.pricingType ?? (input.price === undefined ? "CONSULTATION" : "FIXED");
      const price = pricingType === "CONSULTATION" ? 0 : (input.price ?? 0);
      const base = {
        categoryId,
        name: input.name,
        ...(input.description !== undefined ? { description: input.description } : {}),
        price,
        pricingType,
        ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
        ...(input.image !== undefined ? { image: input.image } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      };
      if (input.id) {
        const owned = existingById.get(input.id);
        if (!owned) throw Object.assign(new Error("Service not found"), { code: "SERVICE_NOT_FOUND" });
        const updated = await tx.service.update({ where: { id: input.id }, data: base });
        savedIds.push(updated.id);
      } else {
        const duplicate = existing.find((service) => service.name.toLowerCase() === input.name.toLowerCase() && !savedIds.includes(service.id));
        if (duplicate) {
          const updated = await tx.service.update({ where: { id: duplicate.id }, data: base });
          savedIds.push(updated.id);
          duplicate.categoryId = categoryId;
        } else {
          const created = await tx.service.create({
            data: {
              vendorId: vendor.id,
              categoryId,
              name: input.name,
              description: input.description ?? null,
              price: base.price,
              pricingType,
              durationMinutes: input.durationMinutes ?? 60,
              currency: "NGN",
              depositPercentage: 10,
              image: input.image ?? null,
              isActive: input.isActive ?? true,
            },
          });
          existing.push({ id: created.id, name: created.name, categoryId: created.categoryId, pricingType: created.pricingType, price: created.price });
          savedIds.push(created.id);
        }
      }
      }
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "CATEGORY_NOT_ALLOWED") return { error: fail((error as Error).message, 403, "CATEGORY_NOT_ALLOWED") } as const;
    if (code === "SERVICE_NOT_FOUND") return { error: fail("One or more services were not found.", 404, "SERVICE_NOT_FOUND") } as const;
    throw error;
  }

  return { savedIds } as const;
}

async function savePortfolioPosts(
  vendor: { id: string; profileType: "PROFESSIONAL" | "BUSINESS"; primaryCategoryId: string | null },
  inputs: z.infer<typeof portfolioPostSchema>[],
) {
  const allowed = await allowedCategoriesForProvider(vendor);
  const allowedIds = new Set(allowed.map((category) => category.id));
  if (!allowed.length && inputs.length) {
    return { error: fail("Choose your service categories before adding portfolio posts.", 409, "NO_SERVICE_CATEGORIES") } as const;
  }
  const primaryLocation = await prisma.vendorLocation.findFirst({ where: { vendorId: vendor.id, isPrimary: true, isActive: true }, select: { id: true } });
  const created: string[] = [];
  for (const input of inputs) {
    if (!allowedIds.has(input.categoryId)) {
      const blocked = await prisma.category.findUnique({ where: { id: input.categoryId }, select: { name: true } });
      return { error: fail(`You cannot add ${blocked?.name ?? "that"} portfolio posts under this account.`, 403, "CATEGORY_NOT_ALLOWED") } as const;
    }
    if (input.serviceId && !(await prisma.service.count({ where: { id: input.serviceId, vendorId: vendor.id, isActive: true } }))) {
      return { error: fail("The selected service does not belong to this profile.", 404, "SERVICE_NOT_FOUND") } as const;
    }
    let staffId: string | null = null;
    if (input.staffId) {
      const staffMember = await prisma.vendorStaff.findFirst({ where: { id: input.staffId, vendorId: vendor.id, isActive: true }, select: { id: true } });
      if (!staffMember || vendor.profileType !== "BUSINESS") return { error: fail("Staff member not found for this business.", 404, "STAFF_NOT_FOUND") } as const;
      staffId = staffMember.id;
    }
    let locationId = input.locationId ?? primaryLocation?.id ?? null;
    if (input.locationId) {
      const ownedLocation = await prisma.vendorLocation.count({ where: { id: input.locationId, vendorId: vendor.id } });
      if (!ownedLocation) return { error: fail("Location not found for this profile.", 404, "LOCATION_NOT_FOUND") } as const;
    } else if (!locationId) {
      locationId = null;
    }
    const post = await prisma.post.create({
      data: {
        vendorId: vendor.id,
        categoryId: input.categoryId,
        serviceId: input.serviceId ?? null,
        staffId,
        locationId,
        caption: input.caption ?? null,
        status: "PUBLISHED",
        media: { create: input.media.map((media, displayOrder) => ({ ...media, displayOrder })) },
      },
      select: { id: true },
    });
    created.push(post.id);
  }
  return { created } as const;
}

async function inviteStaffMember(
  vendor: { id: string; businessName: string },
  input: { name: string; email: string; phoneNumber?: string | null; title?: string | null; role: "STAFF" | "MANAGER"; profileImage?: string | null },
) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.vendorStaff.findFirst({
    where: { vendorId: vendor.id, email: { equals: email, mode: "insensitive" } },
  });
  if (existing?.isActive && existing.acceptedAt) return { error: fail("This person is already on your team.", 409, "ALREADY_MEMBER") } as const;
  if (existing?.isActive && !existing.acceptedAt) return { error: fail("This person already has a pending invitation.", 409, "INVITE_PENDING") } as const;

  const token = generateInviteToken();
  const inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const data = {
    name: input.name.trim(),
    email,
    phoneNumber: input.phoneNumber?.trim() || null,
    title: input.title?.trim() || null,
    role: input.role,
    profileImage: input.profileImage ?? null,
    isActive: true,
    userId: null,
    acceptedAt: null,
    invitedAt: new Date(),
    inviteTokenHash: hashInviteToken(token),
    inviteExpiresAt,
  };
  const member = existing
    ? await prisma.vendorStaff.update({ where: { id: existing.id }, data, include: { services: { select: { id: true, name: true } }, hours: true } })
    : await prisma.vendorStaff.create({ data: { ...data, vendorId: vendor.id }, include: { services: { select: { id: true, name: true } }, hours: true } });

  const inviteUrl = `${env.FRONTEND_URL.replace(/\/$/, "")}/invite/${token}`;
  const { sent } = await sendStaffInvitationEmail({ to: email, businessName: vendor.businessName, role: input.role, inviteUrl });
  return { member, inviteUrl, emailed: sent } as const;
}

async function managedBusiness(userId: string, allowManager: boolean) {
  const owned = await prisma.vendor.findUnique({ where: { userId }, select: { id: true, userId: true, businessName: true, profileType: true, onboardingCompleted: true } });
  if (owned?.profileType === "BUSINESS") return { vendor: owned, role: "OWNER" as const };
  if (allowManager) {
    const membership = await prisma.vendorStaff.findFirst({
      where: { userId, isActive: true, acceptedAt: { not: null }, role: "MANAGER", vendor: { profileType: "BUSINESS" } },
      include: { vendor: { select: { id: true, userId: true, businessName: true, profileType: true, onboardingCompleted: true } } },
    });
    if (membership) return { vendor: membership.vendor, role: "MANAGER" as const };
  }
  return null;
}

export async function onboarding({ request, segments }: Params) {
  const route = segments[0];

  if (route === "catalog" && request.method === "GET") {
    const auth = await requireUser(request);
    if ("response" in auth) return auth.response;
    const [professionalCategories, serviceCategories] = await Promise.all([
      prisma.category.findMany({ where: { kind: "PROFESSIONAL", isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
      prisma.category.findMany({
        where: { kind: "SERVICE", isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: { templates: { where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } },
      }),
    ]);
    return ok({
      professionalCategories,
      serviceCategories,
      businessTypes: BUSINESS_TYPES,
      workArrangements: WORK_ARRANGEMENTS,
      interests: CUSTOMER_INTERESTS,
      staffRoles: STAFF_ROLES,
    });
  }

  if (route === "status" && request.method === "GET") {
    const auth = await requireUser(request);
    if ("response" in auth) return auth.response;
    const [user, state] = await Promise.all([
      prisma.user.findUnique({ where: { id: auth.user.id }, select: { id: true, name: true, username: true, email: true, image: true } }),
      resolveOnboardingState(auth.user.id),
    ]);
    return ok({ user, onboarding: state });
  }

  if (route === "purpose" && request.method === "PUT") {
    const auth = await requireUser(request);
    if ("response" in auth) return auth.response;
    const input = z.object({ purpose: z.enum(["CUSTOMER", "PROFESSIONAL", "BUSINESS"]) }).parse(await body(request));
    const user = await prisma.user.findUnique({ where: { id: auth.user.id }, select: { onboardingStatus: true, accountPurpose: true } });
    if (!user) return fail("Account not found", 404, "NOT_FOUND");
    if (user.onboardingStatus === "COMPLETED" && user.accountPurpose && user.accountPurpose !== input.purpose) {
      return fail("Your Blook onboarding is already complete.", 409, "ONBOARDING_COMPLETE");
    }
    await prisma.user.update({
      where: { id: auth.user.id },
      data: {
        accountPurpose: input.purpose,
        ...(user.onboardingStatus === "COMPLETED" ? {} : { onboardingStatus: "IN_PROGRESS" }),
      },
    });
    const destination = input.purpose === "CUSTOMER" ? "/onboarding/customer" : input.purpose === "PROFESSIONAL" ? "/onboarding/professional" : "/onboarding/business";
    return ok({ purpose: input.purpose, destination });
  }

  if (route === "customer") return customerOnboarding(request);

  if (route === "professional") return professionalOnboarding(request, segments.slice(1));

  if (route === "business") return businessOnboarding(request, segments.slice(1));

  if (route === "team") return teamManagement(request, segments.slice(1));

  if (route === "me" && request.method === "GET") return meLibrary(request, segments.slice(1));

  if (route === "provider") return providerWorkspace(request, segments.slice(1));

  return undefined;
}

async function customerOnboarding(request: Request) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;
  const state = await resolveOnboardingState(auth.user.id);
  if (state.purpose !== "CUSTOMER") {
    return fail("Choose how you want to use Blook before completing this profile.", 409, "ONBOARDING_PATH_MISMATCH");
  }
  if (request.method === "GET") {
    const profile = await prisma.customerProfile.findUnique({ where: { userId: auth.user.id } });
    const nameParts = (auth.user.name ?? "").trim().split(/\s+/);
    return ok({
      profile: profile ?? {
        firstName: nameParts[0] ?? "",
        lastName: nameParts.slice(1).join(" "),
        city: "",
        state: "",
        country: "Nigeria",
        bio: null,
        image: managedImageOrNull(auth.user.image),
        interests: [],
        onboardingCompleted: false,
      },
      completed: state.status === "COMPLETED",
      destination: state.destination,
    });
  }
  if (request.method === "PUT") {
    const input = z.object({
      firstName: z.string().trim().min(1, "First name is required").max(60),
      lastName: z.string().trim().min(1, "Last name is required").max(60),
      city: z.string().trim().min(1, "City or general location is required").max(100),
      state: optionalText(100),
      country: z.string().trim().min(2).max(80).default("Nigeria"),
      bio: optionalText(1000),
      image: optionalImageUrl,
      interests: z.array(z.enum(CUSTOMER_INTERESTS)).max(CUSTOMER_INTERESTS.length).default([]),
    }).parse(await body(request));
    const profileImage = managedImageOrNull(input.image);

    const profile = await prisma.$transaction(async (tx) => {
      const saved = await tx.customerProfile.upsert({
        where: { userId: auth.user.id },
        create: {
          userId: auth.user.id,
          firstName: input.firstName,
          lastName: input.lastName,
          city: input.city,
          state: input.state ?? null,
          country: input.country,
          bio: input.bio ?? null,
          image: profileImage,
          interests: input.interests,
          onboardingCompleted: true,
        },
        update: {
          firstName: input.firstName,
          lastName: input.lastName,
          city: input.city,
          state: input.state ?? null,
          country: input.country,
          bio: input.bio ?? null,
          ...(input.image !== undefined ? { image: profileImage } : {}),
          interests: input.interests,
          onboardingCompleted: true,
        },
      });
      await tx.user.update({
        where: { id: auth.user.id },
        data: {
          onboardingStatus: "COMPLETED",
          onboardingCompletedAt: new Date(),
          onboardingStep: 1,
          ...(profileImage ? { image: profileImage } : {}),
        },
      });
      return saved;
    });
    return ok({ profile, destination: "/discover" });
  }
  return fail("Route not found", 404, "NOT_FOUND");
}

async function professionalOnboarding(request: Request, segments: string[]) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;
  const state = await resolveOnboardingState(auth.user.id);
  if (state.purpose !== "PROFESSIONAL") return fail("Choose Independent Professional as your Blook experience first.", 409, "ONBOARDING_PATH_MISMATCH");

  if (segments[0] === "complete" && request.method === "POST") {
    const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id }, include: { locations: { where: { isPrimary: true, isActive: true } }, primaryCategory: true } });
    if (!vendor || vendor.profileType !== "PROFESSIONAL") return fail("Complete your professional details first.", 409, "ONBOARDING_INCOMPLETE");
    if (!vendor.businessName?.trim()) return fail("Enter your professional display name.", 422, "VALIDATION_ERROR");
    if (!vendor.primaryCategory || vendor.primaryCategory.kind !== "PROFESSIONAL") return fail("Choose your primary professional category.", 422, "VALIDATION_ERROR");
    if (!vendor.locations.length || !vendor.locations[0]!.city || !vendor.locations[0]!.state || !vendor.locations[0]!.country) return fail("Add your service location before finishing.", 422, "VALIDATION_ERROR");
    if (!vendor.workArrangements.length) return fail("Tell customers how you provide your services.", 422, "VALIDATION_ERROR");

    await prisma.$transaction(async (tx) => {
      await tx.vendor.update({
        where: { id: vendor.id },
        data: { onboardingCompleted: true, onboardingStep: 6, verificationStatus: "APPROVED", isPublished: true, isActive: true },
      });
      await tx.user.update({
        where: { id: auth.user.id },
        data: { onboardingStatus: "COMPLETED", onboardingCompletedAt: new Date(), onboardingStep: 6, accountPurpose: "PROFESSIONAL", role: "VENDOR" },
      });
    });
    return ok({ destination: "/dashboard", slug: vendor.slug });
  }

  if (!segments.length && request.method === "GET") {
    const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id }, select: { id: true } });
    const provider = vendor ? await getProviderDetails(vendor.id) : null;
    return ok({ step: provider?.onboardingStep ?? 0, completed: Boolean(provider?.onboardingCompleted), provider });
  }

  if (!segments.length && request.method === "PUT") {
    if (state.status === "COMPLETED") return fail("Your onboarding is already complete. Update your profile from dashboard settings.", 409, "ONBOARDING_COMPLETE");
    const raw = (await body(request)) as { step?: unknown; data?: unknown };
    const step = z.number().int().min(1).max(5).parse(raw.step);
    const data = raw.data ?? {};
    let vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } });

    if (step === 1) {
      const input = z.object({
        displayName: z.string().trim().min(2, "Professional display name is required").max(80),
        primaryCategoryId: z.string().min(1, "Choose your primary professional category"),
        bio: optionalText(1500),
        yearsExperience: z.number().int().min(0).max(70).nullable().optional(),
        profileImage: mediaUrl.nullable().optional(),
      }).parse(data);
      const primary = await prisma.category.findFirst({ where: { id: input.primaryCategoryId, kind: "PROFESSIONAL", isActive: true } });
      if (!primary) return fail("Choose a valid professional category.", 422, "VALIDATION_ERROR");
      if (vendor && vendor.profileType !== "PROFESSIONAL") return fail("This account already has a business profile. Additional provider profiles are coming later.", 409, "PROVIDER_CONFLICT");
      const tempVendor = { id: vendor?.id ?? "", profileType: "PROFESSIONAL" as const, primaryCategoryId: input.primaryCategoryId };
      const allowed = await allowedCategoriesForProvider(tempVendor);
      const allowedIds = new Set(allowed.map((category) => category.id));
      if (vendor) {
        const [foreignServices, foreignPosts] = await Promise.all([
          prisma.service.count({ where: { vendorId: vendor.id, categoryId: { notIn: [...allowedIds] } } }),
          prisma.post.count({ where: { vendorId: vendor.id, categoryId: { notIn: [...allowedIds] } } }),
        ]);
        if (foreignServices || foreignPosts) return fail("Remove services or portfolio posts outside this category before changing your primary category.", 409, "CATEGORY_CONFLICT");
      }
      if (vendor) {
        vendor = await prisma.vendor.update({
          where: { id: vendor.id },
          data: {
            businessName: input.displayName,
            description: input.bio ?? null,
            yearsExperience: input.yearsExperience ?? null,
            ...(input.profileImage !== undefined ? { profileImage: input.profileImage } : {}),
            primaryCategoryId: input.primaryCategoryId,
            onboardingStep: Math.max(vendor.onboardingStep, 1),
            serviceCategories: { set: [...allowedIds].map((id) => ({ id })) },
          },
        });
      } else {
        vendor = await prisma.vendor.create({
          data: {
            userId: auth.user.id,
            slug: await uniqueProviderSlug(auth.user.username ?? input.displayName),
            businessName: input.displayName,
            description: input.bio ?? null,
            yearsExperience: input.yearsExperience ?? null,
            profileImage: input.profileImage ?? null,
            primaryCategoryId: input.primaryCategoryId,
            profileType: "PROFESSIONAL",
            businessType: "INDEPENDENT_STYLIST",
            timezone: "Africa/Lagos",
            onboardingStep: 1,
            serviceCategories: { connect: [...allowedIds].map((id) => ({ id })) },
          },
        });
      }
    } else {
      if (!vendor || vendor.profileType !== "PROFESSIONAL") return fail("Complete your professional details first.", 409, "ONBOARDING_INCOMPLETE");

      if (step === 2) {
        const input = z.object({ services: z.array(serviceInputSchema).max(60).default([]) }).parse(data);
        if (input.services.length) {
          const result = await saveServicesForVendor(vendor, input.services);
          if ("error" in result) return result.error;
        }
        vendor = await prisma.vendor.update({ where: { id: vendor.id }, data: { onboardingStep: Math.max(vendor.onboardingStep, 2) } });
      }

      if (step === 3) {
        const input = z.object({
          country: z.string().trim().min(2, "Country is required").max(80),
          state: z.string().trim().min(1, "State is required").max(100),
          city: z.string().trim().min(1, "City is required").max(100),
          area: optionalText(120),
          address: optionalText(300),
          latitude: z.number().min(-90).max(90).nullable().optional(),
          longitude: z.number().min(-180).max(180).nullable().optional(),
          workArrangements: z.array(z.enum(WORK_ARRANGEMENTS)).min(1, "Choose at least one way you provide services").max(WORK_ARRANGEMENTS.length),
        }).parse(data);
        const currentVendor = vendor;
        const existingLocation = await prisma.vendorLocation.findFirst({ where: { vendorId: currentVendor.id, isPrimary: true } });
        const locationData = {
          name: existingLocation?.name ?? `${input.city} service area`,
          address: input.address?.trim() || input.area?.trim() || `${input.city}, ${input.state}`,
          area: input.area ?? null,
          city: input.city,
          state: input.state,
          country: input.country,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          isPrimary: true,
          isActive: true,
        };
        await prisma.$transaction(async (tx) => {
          if (existingLocation) await tx.vendorLocation.update({ where: { id: existingLocation.id }, data: locationData });
          else await tx.vendorLocation.create({ data: { ...locationData, vendorId: currentVendor.id } });
          await tx.vendor.update({ where: { id: currentVendor.id }, data: { workArrangements: input.workArrangements, onboardingStep: Math.max(currentVendor.onboardingStep, 3) } });
        });
        vendor = await prisma.vendor.findUniqueOrThrow({ where: { id: currentVendor.id } });
      }

      if (step === 4) {
        const input = z.object({ posts: z.array(portfolioPostSchema).max(12).default([]) }).parse(data);
        if (input.posts.length) {
          const result = await savePortfolioPosts(vendor, input.posts);
          if ("error" in result) return result.error;
        }
        vendor = await prisma.vendor.update({ where: { id: vendor.id }, data: { onboardingStep: Math.max(vendor.onboardingStep, 4) } });
      }

      if (step === 5) {
        const input = z.object({ availability: z.array(hourSchema).max(7).default([]) }).parse(data);
        const hoursError = validateHours(input.availability);
        if (hoursError) return fail(hoursError, 422, "VALIDATION_ERROR");
        const currentVendor = vendor;
        await prisma.$transaction(async (tx) => {
          await tx.businessHour.deleteMany({ where: { vendorId: currentVendor.id } });
          if (input.availability.length) await tx.businessHour.createMany({ data: input.availability.map((hour) => ({ ...hour, vendorId: currentVendor.id })) });
          await tx.vendor.update({ where: { id: currentVendor.id }, data: { onboardingStep: Math.max(currentVendor.onboardingStep, 5) } });
        });
        vendor = await prisma.vendor.findUniqueOrThrow({ where: { id: currentVendor.id } });
      }
    }

    await markOnboardingStep(auth.user.id, step);
    if (auth.user.role !== "VENDOR") await prisma.user.update({ where: { id: auth.user.id }, data: { role: "VENDOR" } });
    const provider = await getProviderDetails(vendor.id);
    return ok({ step, provider });
  }
  return fail("Route not found", 404, "NOT_FOUND");
}

async function businessOnboarding(request: Request, segments: string[]) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;
  const state = await resolveOnboardingState(auth.user.id);
  if (state.purpose !== "BUSINESS") return fail("Choose Salon / Beauty Business as your Blook experience first.", 409, "ONBOARDING_PATH_MISMATCH");

  if (segments[0] === "complete" && request.method === "POST") {
    const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id }, include: { locations: { where: { isPrimary: true, isActive: true } }, serviceCategories: { where: { kind: "SERVICE", isActive: true } } } });
    if (!vendor || vendor.profileType !== "BUSINESS") return fail("Complete your business details first.", 409, "ONBOARDING_INCOMPLETE");
    if (!vendor.businessName?.trim()) return fail("Enter your public business name.", 422, "VALIDATION_ERROR");
    if (!vendor.locations.length || !vendor.locations[0]!.city || !vendor.locations[0]!.state || !vendor.locations[0]!.country) return fail("Add your business location before finishing.", 422, "VALIDATION_ERROR");
    if (!vendor.serviceCategories.length) return fail("Select at least one service category.", 422, "VALIDATION_ERROR");

    await prisma.$transaction(async (tx) => {
      await tx.vendor.update({ where: { id: vendor.id }, data: { onboardingCompleted: true, onboardingStep: 7, verificationStatus: "APPROVED", isPublished: true, isActive: true } });
      await tx.user.update({ where: { id: auth.user.id }, data: { onboardingStatus: "COMPLETED", onboardingCompletedAt: new Date(), onboardingStep: 7, accountPurpose: "BUSINESS", role: "VENDOR" } });
    });
    return ok({ destination: "/business/dashboard", slug: vendor.slug });
  }

  if (!segments.length && request.method === "GET") {
    const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id }, select: { id: true } });
    const provider = vendor ? await getProviderDetails(vendor.id) : null;
    return ok({ step: provider?.onboardingStep ?? 0, completed: Boolean(provider?.onboardingCompleted), provider });
  }

  if (!segments.length && request.method === "PUT") {
    if (state.status === "COMPLETED") return fail("Your onboarding is already complete. Update your business from dashboard settings.", 409, "ONBOARDING_COMPLETE");
    const raw = (await body(request)) as { step?: unknown; data?: unknown };
    const step = z.number().int().min(1).max(6).parse(raw.step);
    const data = raw.data ?? {};
    let vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } });

    if (step === 1) {
      const input = z.object({
        publicName: z.string().trim().min(2, "Public business name is required").max(120),
        businessType: z.enum(BUSINESS_TYPES),
        registeredName: optionalText(160),
        country: z.string().trim().min(2, "Country is required").max(80),
        state: z.string().trim().min(1, "State is required").max(100),
        city: z.string().trim().min(1, "City is required").max(100),
        area: z.string().trim().min(1, "Area or neighbourhood is required").max(120),
        description: optionalText(5000),
        logo: mediaUrl.nullable().optional(),
        cover: mediaUrl.nullable().optional(),
        website: optionalUrlText,
        email: z.union([z.email(), z.literal("")]).nullable().optional(),
        phone: optionalText(30),
      }).parse(data);
      if (vendor && vendor.profileType !== "BUSINESS") return fail("This account already has a professional profile. Additional provider profiles are coming later.", 409, "PROVIDER_CONFLICT");
      if (!vendor) {
        vendor = await prisma.vendor.create({
          data: {
            userId: auth.user.id,
            businessName: input.publicName,
            slug: await uniqueProviderSlug(input.publicName),
            profileType: "BUSINESS",
            businessType: input.businessType,
            registeredName: input.registeredName ?? null,
            description: input.description ?? null,
            profileImage: input.logo ?? null,
            coverImage: input.cover ?? null,
            website: input.website || null,
            businessEmail: input.email || null,
            businessPhone: input.phone ?? null,
            verificationStatus: "PENDING",
            onboardingStep: 1,
            timezone: "Africa/Lagos",
            locations: {
              create: { name: `${input.publicName} location`, address: `${input.area}, ${input.city}`, area: input.area, city: input.city, state: input.state, country: input.country, isPrimary: true },
            },
          },
        });
      } else {
        const currentVendorId = vendor.id;
        const currentOnboardingStep = vendor.onboardingStep;
        const primaryLocation = await prisma.vendorLocation.findFirst({ where: { vendorId: currentVendorId, isPrimary: true } });
        await prisma.$transaction(async (tx) => {
          await tx.vendor.update({
            where: { id: currentVendorId },
            data: {
              businessName: input.publicName,
              businessType: input.businessType,
              registeredName: input.registeredName ?? null,
              description: input.description ?? null,
              ...(input.logo !== undefined ? { profileImage: input.logo } : {}),
              ...(input.cover !== undefined ? { coverImage: input.cover } : {}),
              website: input.website || null,
              businessEmail: input.email || null,
              businessPhone: input.phone ?? null,
              onboardingStep: Math.max(currentOnboardingStep, 1),
            },
          });
          const locationData = { address: `${input.area}, ${input.city}`, area: input.area, city: input.city, state: input.state, country: input.country, isPrimary: true, isActive: true };
          if (primaryLocation) await tx.vendorLocation.update({ where: { id: primaryLocation.id }, data: locationData });
          else await tx.vendorLocation.create({ data: { ...locationData, vendorId: currentVendorId, name: `${input.publicName} location` } });
        });
        vendor = await prisma.vendor.findUniqueOrThrow({ where: { id: vendor.id } });
      }
    } else {
      if (!vendor || vendor.profileType !== "BUSINESS") return fail("Complete your business details first.", 409, "ONBOARDING_INCOMPLETE");

      if (step === 2) {
        const input = z.object({ categoryIds: z.array(z.string().min(1)).min(1, "Select at least one service category").max(20) }).parse(data);
        const categories = await prisma.category.findMany({ where: { id: { in: input.categoryIds }, kind: "SERVICE", isActive: true }, select: { id: true } });
        if (categories.length !== new Set(input.categoryIds).size) return fail("One or more selected categories are invalid.", 422, "VALIDATION_ERROR");
        const allowedIds = categories.map((category) => category.id);
        const [foreignServices, foreignPosts] = await Promise.all([
          prisma.service.count({ where: { vendorId: vendor.id, categoryId: { notIn: allowedIds } } }),
          prisma.post.count({ where: { vendorId: vendor.id, categoryId: { notIn: allowedIds } } }),
        ]);
        if (foreignServices || foreignPosts) return fail("Remove services or portfolio posts from a category before deselecting it.", 409, "CATEGORY_CONFLICT");
        vendor = await prisma.vendor.update({
          where: { id: vendor.id },
          data: { serviceCategories: { set: allowedIds.map((id) => ({ id })) }, onboardingStep: Math.max(vendor.onboardingStep, 2) },
        });
      }

      if (step === 3) {
        const input = z.object({ services: z.array(serviceInputSchema).max(100).default([]) }).parse(data);
        if (input.services.length) {
          const result = await saveServicesForVendor(vendor, input.services);
          if ("error" in result) return result.error;
        }
        vendor = await prisma.vendor.update({ where: { id: vendor.id }, data: { onboardingStep: Math.max(vendor.onboardingStep, 3) } });
      }

      if (step === 4) {
        const input = z.object({
          location: z.object({
            name: optionalText(120),
            address: optionalText(300),
            area: optionalText(120),
            city: z.string().trim().min(1, "City is required").max(100),
            state: z.string().trim().min(1, "State is required").max(100),
            country: z.string().trim().min(2, "Country is required").max(80),
            latitude: z.number().min(-90).max(90).nullable().optional(),
            longitude: z.number().min(-180).max(180).nullable().optional(),
          }),
          hours: z.array(hourSchema).max(7).default([]),
          timezone: z.string().refine(validTimezone, "Choose a valid timezone"),
        }).parse(data);
        const hoursError = validateHours(input.hours);
        if (hoursError) return fail(hoursError, 422, "VALIDATION_ERROR");
        const currentVendor = vendor;
        const existingLocation = await prisma.vendorLocation.findFirst({ where: { vendorId: currentVendor.id, isPrimary: true } });
        const locationData = {
          name: input.location.name?.trim() || existingLocation?.name || `${currentVendor.businessName} location`,
          address: input.location.address?.trim() || input.location.area?.trim() || `${input.location.city}, ${input.location.state}`,
          area: input.location.area ?? null,
          city: input.location.city,
          state: input.location.state,
          country: input.location.country,
          latitude: input.location.latitude ?? null,
          longitude: input.location.longitude ?? null,
          isPrimary: true,
          isActive: true,
        };
        await prisma.$transaction(async (tx) => {
          if (existingLocation) await tx.vendorLocation.update({ where: { id: existingLocation.id }, data: locationData });
          else await tx.vendorLocation.create({ data: { ...locationData, vendorId: currentVendor.id } });
          await tx.businessHour.deleteMany({ where: { vendorId: currentVendor.id } });
          if (input.hours.length) await tx.businessHour.createMany({ data: input.hours.map((hour) => ({ ...hour, vendorId: currentVendor.id })) });
          await tx.vendor.update({ where: { id: currentVendor.id }, data: { timezone: input.timezone, onboardingStep: Math.max(currentVendor.onboardingStep, 4) } });
        });
        vendor = await prisma.vendor.findUniqueOrThrow({ where: { id: currentVendor.id } });
      }

      if (step === 5) {
        const input = z.object({
          skip: z.boolean().default(false),
          invites: z.array(z.object({
            name: z.string().trim().min(2, "Staff name is required").max(100),
            email: z.email("Enter a valid staff email"),
            phoneNumber: optionalText(30),
            title: optionalText(80),
            role: z.enum(STAFF_ROLES).default("STAFF"),
          })).max(20).default([]),
        }).parse(data);
        const createdInvites: { id: string; email: string; name: string; inviteUrl: string; emailed: boolean }[] = [];
        if (!input.skip) {
          for (const invite of input.invites) {
            const result = await inviteStaffMember(vendor, invite);
            if ("error" in result) return result.error;
            createdInvites.push({ id: result.member.id, email: result.member.email ?? invite.email, name: result.member.name, inviteUrl: result.inviteUrl, emailed: result.emailed });
          }
        }
        vendor = await prisma.vendor.update({ where: { id: vendor.id }, data: { onboardingStep: Math.max(vendor.onboardingStep, 5) } });
        await markOnboardingStep(auth.user.id, step);
        const provider = await getProviderDetails(vendor.id);
        return ok({ step, provider, invites: createdInvites });
      }

      if (step === 6) {
        const input = z.object({ posts: z.array(portfolioPostSchema).max(12).default([]) }).parse(data);
        if (input.posts.length) {
          const result = await savePortfolioPosts(vendor, input.posts);
          if ("error" in result) return result.error;
        }
        vendor = await prisma.vendor.update({ where: { id: vendor.id }, data: { onboardingStep: Math.max(vendor.onboardingStep, 6) } });
      }
    }

    await markOnboardingStep(auth.user.id, step);
    if (auth.user.role !== "VENDOR") await prisma.user.update({ where: { id: auth.user.id }, data: { role: "VENDOR" } });
    const provider = await getProviderDetails(vendor.id);
    return ok({ step, provider });
  }
  return fail("Route not found", 404, "NOT_FOUND");
}

async function teamManagement(request: Request, segments: string[]) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;
  const access = await managedBusiness(auth.user.id, true);
  if (!access) return fail("Business owner or manager access is required.", 403, "FORBIDDEN");
  if (!access.vendor.onboardingCompleted) return fail("Complete business onboarding first.", 409, "ONBOARDING_INCOMPLETE");
  const vendorId = access.vendor.id;
  const role = access.role;

  if (!segments.length && request.method === "GET") {
    const members = await prisma.vendorStaff.findMany({
      where: { vendorId, isActive: true },
      orderBy: { createdAt: "asc" },
      include: { services: { select: { id: true, name: true } }, hours: { orderBy: { dayOfWeek: "asc" } } },
    });
    return ok({ role, members: members.map(publicMember) });
  }

  if (segments[0] === "invite" && request.method === "POST") {
    const input = z.object({
      name: z.string().trim().min(2, "Staff name is required").max(100),
      email: z.email("Enter a valid staff email"),
      phoneNumber: optionalText(30),
      title: optionalText(80),
      role: z.enum(STAFF_ROLES).default("STAFF"),
      profileImage: mediaUrl.nullable().optional(),
    }).parse(await body(request));
    if (role === "MANAGER" && input.role === "MANAGER") return fail("Only the business owner can invite managers.", 403, "FORBIDDEN");
    const result = await inviteStaffMember({ id: vendorId, businessName: access.vendor.businessName }, input);
    if ("error" in result) return result.error;
    return ok({ member: publicMember(result.member), inviteUrl: result.inviteUrl, emailed: result.emailed }, 201);
  }

  const memberId = segments[0];
  if (!memberId) return fail("Route not found", 404, "NOT_FOUND");
  const member = await prisma.vendorStaff.findFirst({ where: { id: memberId, vendorId, isActive: true } });
  if (!member) return fail("Team member not found", 404, "NOT_FOUND");
  if (role === "MANAGER" && member.role === "MANAGER") return fail("Only the business owner can manage managers.", 403, "FORBIDDEN");

  if (segments[1] === "services" && request.method === "PUT") {
    const input = z.object({ serviceIds: z.array(z.string().min(1)).max(200) }).parse(await body(request));
    const validIds = await prisma.service.findMany({ where: { id: { in: input.serviceIds }, vendorId }, select: { id: true } });
    if (validIds.length !== new Set(input.serviceIds).size) return fail("One or more selected services do not belong to this business.", 422, "VALIDATION_ERROR");
    const updated = await prisma.vendorStaff.update({
      where: { id: member.id },
      data: { services: { set: validIds.map((service) => ({ id: service.id })) } },
      include: { services: { select: { id: true, name: true } }, hours: { orderBy: { dayOfWeek: "asc" } } },
    });
    return ok({ member: publicMember(updated) });
  }

  if (segments[1] === "availability" && request.method === "PUT") {
    const input = z.object({ hours: z.array(hourSchema).max(7) }).parse(await body(request));
    const hoursError = validateHours(input.hours);
    if (hoursError) return fail(hoursError, 422, "VALIDATION_ERROR");
    const updated = await prisma.$transaction(async (tx) => {
      await tx.staffHour.deleteMany({ where: { staffId: member.id } });
      if (input.hours.length) await tx.staffHour.createMany({ data: input.hours.map((hour) => ({ ...hour, staffId: member.id })) });
      return tx.vendorStaff.findUniqueOrThrow({ where: { id: member.id }, include: { services: { select: { id: true, name: true } }, hours: { orderBy: { dayOfWeek: "asc" } } } });
    });
    return ok({ member: publicMember(updated) });
  }

  if (!segments[1] && request.method === "PATCH") {
    const input = z.object({
      name: z.string().trim().min(2).max(100).optional(),
      phoneNumber: optionalText(30),
      title: optionalText(80),
      role: z.enum(STAFF_ROLES).optional(),
      profileImage: mediaUrl.nullable().optional(),
    }).parse(await body(request));
    if (role === "MANAGER" && (member.role === "MANAGER" || input.role === "MANAGER")) return fail("Only the business owner can change manager roles.", 403, "FORBIDDEN");
    const updated = await prisma.vendorStaff.update({
      where: { id: member.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phoneNumber !== undefined ? { phoneNumber: input.phoneNumber } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.profileImage !== undefined ? { profileImage: input.profileImage } : {}),
      },
      include: { services: { select: { id: true, name: true } }, hours: { orderBy: { dayOfWeek: "asc" } } },
    });
    return ok({ member: publicMember(updated) });
  }

  if (!segments[1] && request.method === "DELETE") {
    if (member.userId === auth.user.id) return fail("You cannot remove yourself from the business.", 409, "VALIDATION_ERROR");
    if (!member.acceptedAt) {
      await prisma.vendorStaff.delete({ where: { id: member.id } });
      return ok({ removed: true, revokedInvite: true });
    }
    await prisma.vendorStaff.update({
      where: { id: member.id },
      data: { isActive: false, userId: null, inviteTokenHash: null, inviteExpiresAt: null, services: { set: [] } },
    });
    return ok({ removed: true });
  }

  return fail("Route not found", 404, "NOT_FOUND");
}

export async function invitations({ request, segments }: Params) {
  const token = segments[0];
  if (!token || !/^[A-Za-z0-9_-]{20,120}$/.test(token)) return fail("This invitation link is invalid.", 404, "INVITE_NOT_FOUND");
  const tokenHash = hashInviteToken(token);

  if (!segments[1] && request.method === "GET") {
    const member = await prisma.vendorStaff.findUnique({
      where: { inviteTokenHash: tokenHash },
      include: { vendor: { select: { businessName: true, slug: true, profileImage: true, profileType: true } } },
    });
    if (!member || !member.isActive) return fail("This invitation was already used or revoked.", 410, "INVITE_NOT_FOUND");
    if (member.inviteExpiresAt && member.inviteExpiresAt < new Date()) return fail("This invitation has expired. Ask the business owner to send a new one.", 410, "INVITE_EXPIRED");
    if (member.vendor.profileType !== "BUSINESS") return fail("This invitation link is invalid.", 404, "INVITE_NOT_FOUND");
    const hasAccount = member.email ? Boolean(await prisma.user.findUnique({ where: { email: member.email.toLowerCase() }, select: { id: true } })) : false;
    return ok({
      businessName: member.vendor.businessName,
      businessSlug: member.vendor.slug,
      logo: member.vendor.profileImage,
      role: member.role === "MANAGER" ? "MANAGER" : "STAFF",
      title: member.title,
      invitedName: member.name,
      email: member.email,
      expiresAt: member.inviteExpiresAt,
      hasAccount,
    });
  }

  if (segments[1] === "accept" && request.method === "POST") {
    const auth = await requireUser(request);
    if ("response" in auth) return auth.response;
    const member = await prisma.vendorStaff.findUnique({
      where: { inviteTokenHash: tokenHash },
      include: { vendor: { select: { id: true, userId: true, businessName: true, slug: true, profileType: true } } },
    });
    if (!member || !member.isActive) return fail("This invitation was already used or revoked.", 410, "INVITE_NOT_FOUND");
    if (member.inviteExpiresAt && member.inviteExpiresAt < new Date()) return fail("This invitation has expired. Ask the business owner to send a new one.", 410, "INVITE_EXPIRED");
    if (member.vendor.profileType !== "BUSINESS") return fail("This invitation link is invalid.", 404, "INVITE_NOT_FOUND");
    if (member.vendor.userId === auth.user.id) return fail("You cannot accept an invitation to your own business.", 409, "VALIDATION_ERROR");
    if (!member.email || member.email.toLowerCase() !== auth.user.email.toLowerCase()) {
      return fail("Sign in with the email address this invitation was sent to.", 403, "INVITE_EMAIL_MISMATCH");
    }
    const otherMembership = await prisma.vendorStaff.findFirst({
      where: { vendorId: member.vendorId, userId: auth.user.id, isActive: true, acceptedAt: { not: null }, id: { not: member.id } },
      select: { id: true },
    });
    if (otherMembership) return fail("You are already a member of this business.", 409, "ALREADY_MEMBER");

    await prisma.$transaction(async (tx) => {
      await tx.vendorStaff.update({
        where: { id: member.id },
        data: { userId: auth.user.id, acceptedAt: new Date(), inviteTokenHash: null, inviteExpiresAt: null },
      });
      const user = await tx.user.findUnique({ where: { id: auth.user.id }, select: { accountPurpose: true, onboardingStatus: true, vendor: { select: { id: true } } } });
      await tx.user.update({
        where: { id: auth.user.id },
        data: {
          ...(user?.accountPurpose ? {} : { accountPurpose: "BUSINESS" }),
          ...(!user?.vendor && user?.onboardingStatus !== "COMPLETED" ? { onboardingStatus: "COMPLETED", onboardingCompletedAt: new Date() } : {}),
        },
      });
      await tx.notification.create({
        data: {
          userId: member.vendor.userId,
          type: "SYSTEM",
          title: "New team member",
          body: `${auth.user.name} accepted your invitation to join ${member.vendor.businessName}.`,
          data: { vendorId: member.vendorId, staffId: member.id },
        },
      });
    });
    return ok({ destination: "/staff/dashboard", business: { name: member.vendor.businessName, slug: member.vendor.slug } });
  }
  return fail("Route not found", 404, "NOT_FOUND");
}

async function meLibrary(request: Request, segments: string[]) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;
  if (segments[0] === "saved") {
    const saves = await prisma.savedPost.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        post: {
          include: {
            media: { orderBy: { displayOrder: "asc" } },
            vendor: { select: { id: true, slug: true, businessName: true, profileImage: true, profileType: true, averageRating: true } },
            service: { select: { name: true, price: true, currency: true } },
            category: { select: { name: true, slug: true } },
            _count: { select: { likes: true, comments: true } },
          },
        },
      },
    });
    return ok(saves.filter((save) => save.post.status === "PUBLISHED").map((save) => ({ id: save.id, savedAt: save.createdAt, post: save.post })));
  }
  if (segments[0] === "following") {
    const follows = await prisma.follow.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        vendor: {
          select: {
            id: true,
            slug: true,
            businessName: true,
            description: true,
            profileImage: true,
            profileType: true,
            averageRating: true,
            primaryCategory: { select: { name: true } },
            serviceCategories: { where: { isActive: true, kind: "SERVICE" }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, slug: true } },
            locations: { where: { isActive: true }, take: 1, select: { city: true, state: true } },
          },
        },
      },
    });
    return ok(follows.map((follow) => ({ id: follow.id, followedAt: follow.createdAt, vendor: follow.vendor })));
  }
  if (segments[0] === "reviews") {
    const reviews = await prisma.review.findMany({
      where: { customerId: auth.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        vendor: { select: { id: true, slug: true, businessName: true, profileImage: true, profileType: true } },
        booking: { select: { service: { select: { name: true } } } },
      },
    });
    return ok(reviews);
  }
  return fail("Route not found", 404, "NOT_FOUND");
}

async function providerWorkspace(request: Request, segments: string[]) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;
  const vendorLookup = await prisma.vendor.findUnique({ where: { userId: auth.user.id } });
  const access = vendorLookup ? { vendor: vendorLookup, role: "OWNER" as const } : await managedBusiness(auth.user.id, true);
  if (!access) return fail("Provider profile not found.", 404, "PROVIDER_NOT_FOUND");
  const vendor = await prisma.vendor.findUnique({ where: { id: access.vendor.id } });
  if (!vendor) return fail("Provider profile not found.", 404, "PROVIDER_NOT_FOUND");
  if (!vendor.onboardingCompleted) return fail("Complete onboarding to access this feature.", 403, "ONBOARDING_REQUIRED");

  if (!segments.length && request.method === "PATCH") {
    if (access.role !== "OWNER") return fail("Only the profile owner can change these settings.", 403, "FORBIDDEN");
    return updateProviderProfile(auth.user.id, vendor, await body(request));
  }

  if (segments[0] === "overview" && request.method === "GET") {
    const now = new Date();
    const [provider, upcomingCount, completedCount, pendingCount, revenue, likes, comments, activeServices, upcomingBookings, recentBookings, notifications] = await Promise.all([
      getProviderDetails(vendor.id),
      prisma.booking.count({ where: { vendorId: vendor.id, startAt: { gte: now }, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] } } }),
      prisma.booking.count({ where: { vendorId: vendor.id, status: "COMPLETED" } }),
      prisma.booking.count({ where: { vendorId: vendor.id, status: "PENDING_PAYMENT" } }),
      prisma.payment.aggregate({ where: { vendorId: vendor.id, status: "SUCCESSFUL", type: { not: "REFUND" } }, _sum: { vendorEarnings: true } }),
      prisma.postLike.count({ where: { post: { vendorId: vendor.id } } }),
      prisma.comment.count({ where: { post: { vendorId: vendor.id } } }),
      prisma.service.count({ where: { vendorId: vendor.id, isActive: true } }),
      prisma.booking.findMany({
        where: { vendorId: vendor.id, startAt: { gte: now }, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] } },
        orderBy: { startAt: "asc" },
        take: 6,
        include: { customer: { select: { name: true, username: true, image: true } }, service: { select: { name: true, durationMinutes: true, price: true, currency: true } }, staff: { select: { name: true } } },
      }),
      prisma.booking.findMany({
        where: { vendorId: vendor.id },
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { customer: { select: { name: true, username: true, image: true } }, service: { select: { name: true, price: true, currency: true } }, staff: { select: { name: true } } },
      }),
      prisma.notification.findMany({ where: { userId: auth.user.id }, orderBy: { createdAt: "desc" }, take: 5 }),
    ]);
    if (!provider) return fail("Provider profile not found.", 404, "PROVIDER_NOT_FOUND");
    const [totalBookings, followers, totalPosts, activeStaff] = await Promise.all([
      prisma.booking.count({ where: { vendorId: vendor.id } }),
      prisma.follow.count({ where: { vendorId: vendor.id } }),
      prisma.post.count({ where: { vendorId: vendor.id, status: "PUBLISHED" } }),
      prisma.vendorStaff.count({ where: { vendorId: vendor.id, isActive: true } }),
    ]);
    const primaryLocation = provider.locations[0] ?? null;
    const completionChecks: { label: string; done: boolean }[] = [
      { label: "Display name", done: Boolean(provider.businessName?.trim()) },
      { label: "Description", done: Boolean(provider.description?.trim()) },
      { label: "Profile image", done: Boolean(provider.profileImage) },
      { label: "Location", done: Boolean(primaryLocation?.city) },
      { label: "At least one active service", done: activeServices > 0 },
      { label: "Portfolio post", done: totalPosts > 0 },
      { label: "Working hours", done: provider.hours.length > 0 },
      ...(provider.profileType === "PROFESSIONAL" ? [{ label: "Primary category", done: Boolean(provider.primaryCategoryId) }] : [{ label: "Service categories", done: provider.serviceCategories.length > 0 }]),
    ];
    const missing = completionChecks.filter((check) => !check.done).map((check) => check.label);
    return ok({
      role: access.role,
      provider: {
        id: provider.id,
        slug: provider.slug,
        businessName: provider.businessName,
        description: provider.description,
        profileType: provider.profileType,
        businessType: provider.businessType,
        profileImage: provider.profileImage,
        coverImage: provider.coverImage,
        primaryCategory: provider.primaryCategory,
        serviceCategories: provider.serviceCategories,
        primaryLocation,
        timezone: provider.timezone,
        verificationStatus: provider.verificationStatus,
        isPublished: provider.isPublished,
        averageRating: provider.averageRating,
        totalReviews: provider.totalReviews,
        profileViews: provider.profileViews,
        workArrangements: provider.workArrangements,
        yearsExperience: provider.yearsExperience,
        businessEmail: provider.businessEmail,
        businessPhone: provider.businessPhone,
        website: provider.website,
        registeredName: provider.registeredName,
      },
      metrics: {
        totalBookings,
        upcomingAppointments: upcomingCount,
        completedAppointments: completedCount,
        pendingBookings: pendingCount,
        followers,
        portfolioEngagement: likes + comments,
        portfolioLikes: likes,
        portfolioComments: comments,
        revenueKobo: revenue._sum.vendorEarnings ?? 0,
        profileViews: provider.profileViews,
        activeServices,
        postsCount: totalPosts,
        staffCount: activeStaff,
        reviewsCount: provider.totalReviews,
        averageRating: provider.averageRating,
      },
      upcomingBookings,
      recentBookings,
      notifications,
      profileCompletion: { percent: Math.round((completionChecks.filter((check) => check.done).length / completionChecks.length) * 100), missing },
    });
  }

  if (segments[0] === "bookings" && segments[1] && request.method === "PATCH") {
    const input = z.object({
      status: z.enum(["CONFIRMED", "COMPLETED", "CANCELLED", "REJECTED", "NO_SHOW"]).optional(),
      staffId: z.string().min(1).nullable().optional(),
      cancellationReason: z.string().trim().max(1000).optional(),
    }).parse(await body(request));
    const booking = await prisma.booking.findFirst({ where: { id: segments[1], vendorId: vendor.id } });
    if (!booking) return fail("Booking not found", 404, "NOT_FOUND");
    const data: Prisma.BookingUpdateInput = {};

    if (input.staffId !== undefined) {
      if (vendor.profileType !== "BUSINESS") return fail("Only businesses can assign staff to appointments.", 409, "VALIDATION_ERROR");
      if (input.staffId) {
        const staff = await prisma.vendorStaff.findFirst({ where: { id: input.staffId, vendorId: vendor.id, isActive: true }, select: { id: true } });
        if (!staff) return fail("Staff member not found.", 404, "NOT_FOUND");
        if (["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status)) {
          const conflict = await prisma.booking.findFirst({
            where: { id: { not: booking.id }, vendorId: vendor.id, staffId: staff.id, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] }, startAt: { lt: booking.endAt }, endAt: { gt: booking.startAt } },
            select: { id: true },
          });
          if (conflict) return fail("That staff member already has an appointment at this time.", 409, "SLOT_UNAVAILABLE");
        }
        data.staff = { connect: { id: staff.id } };
      } else {
        data.staff = { disconnect: true };
      }
    }

    if (input.status) {
      const transitions: Record<string, string[]> = {
        PENDING_PAYMENT: ["CONFIRMED", "REJECTED", "CANCELLED"],
        CONFIRMED: ["COMPLETED", "CANCELLED", "NO_SHOW"],
        COMPLETED: [],
        CANCELLED: [],
        REJECTED: [],
        NO_SHOW: [],
      };
      if (!(transitions[booking.status] ?? []).includes(input.status)) return fail("That booking status change is not allowed.", 409, "INVALID_TRANSITION");
      data.status = input.status;
      if (input.status === "COMPLETED") data.completedAt = new Date();
      if (input.status === "CANCELLED") {
        data.cancelledAt = new Date();
        if (input.cancellationReason) data.cancellationReason = input.cancellationReason;
      }
      if (input.status === "REJECTED" && input.cancellationReason) data.cancellationReason = input.cancellationReason;
    }

    if (!Object.keys(data).length) return fail("Provide a status update or staff assignment.", 422, "VALIDATION_ERROR");
    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data,
      include: { customer: { select: { name: true, username: true, image: true } }, service: true, staff: { select: { id: true, name: true } } },
    });
    return ok({ booking: updated });
  }

  if (segments[0] === "customers" && request.method === "GET") {
    const bookings = await prisma.booking.findMany({
      where: { vendorId: vendor.id },
      select: {
        customerId: true,
        status: true,
        price: true,
        startAt: true,
        createdAt: true,
        customer: { select: { id: true, name: true, username: true, image: true, phoneNumber: true } },
      },
      orderBy: { startAt: "desc" },
    });
    const now = Date.now();
    const customers = new Map<string, {
      id: string; name: string; username: string; image: string | null; phoneNumber: string | null;
      totalBookings: number; completedBookings: number; upcomingBookings: number; totalSpentKobo: number;
      lastVisitAt: Date | null; nextAppointmentAt: Date | null; lastBookingAt: Date;
    }>();
    for (const booking of bookings) {
      const entry = customers.get(booking.customerId) ?? {
        ...booking.customer,
        totalBookings: 0,
        completedBookings: 0,
        upcomingBookings: 0,
        totalSpentKobo: 0,
        lastVisitAt: null,
        nextAppointmentAt: null,
        lastBookingAt: booking.createdAt,
      };
      entry.totalBookings += 1;
      if (booking.createdAt > entry.lastBookingAt) entry.lastBookingAt = booking.createdAt;
      if (booking.status === "COMPLETED") {
        entry.completedBookings += 1;
        entry.totalSpentKobo += booking.price;
        if (!entry.lastVisitAt || booking.startAt > entry.lastVisitAt) entry.lastVisitAt = booking.startAt;
      }
      if (["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status) && booking.startAt.getTime() > now) {
        entry.upcomingBookings += 1;
        if (!entry.nextAppointmentAt || booking.startAt < entry.nextAppointmentAt) entry.nextAppointmentAt = booking.startAt;
      }
      customers.set(booking.customerId, entry);
    }
    return ok([...customers.values()].sort((a, b) => b.lastBookingAt.getTime() - a.lastBookingAt.getTime()));
  }

  if (segments[0] === "analytics" && request.method === "GET") {
    const since = new Date();
    since.setUTCMonth(since.getUTCMonth() - 5);
    since.setUTCDate(1);
    since.setUTCHours(0, 0, 0, 0);
    const [bookings, payments, likes, comments, followers] = await Promise.all([
      prisma.booking.findMany({
        where: { vendorId: vendor.id },
        select: { id: true, status: true, serviceId: true, staffId: true, price: true, createdAt: true, service: { select: { name: true } }, staff: { select: { name: true } } },
      }),
      prisma.payment.aggregate({ where: { vendorId: vendor.id, status: "SUCCESSFUL", type: { not: "REFUND" } }, _sum: { vendorEarnings: true } }),
      prisma.postLike.count({ where: { post: { vendorId: vendor.id } } }),
      prisma.comment.count({ where: { post: { vendorId: vendor.id } } }),
      prisma.follow.count({ where: { vendorId: vendor.id } }),
    ]);
    const months: { key: string; label: string; count: number }[] = [];
    for (let index = 5; index >= 0; index--) {
      const date = new Date();
      date.setUTCDate(1);
      date.setUTCHours(0, 0, 0, 0);
      date.setUTCMonth(date.getUTCMonth() - index);
      months.push({ key: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`, label: date.toLocaleString("en", { month: "short", timeZone: "UTC" }), count: 0 });
    }
    const monthIndex = new Map(months.map((month, index) => [month.key, index]));
    const serviceCounts = new Map<string, { name: string; count: number; revenueKobo: number }>();
    const staffCounts = new Map<string, { name: string; total: number; completed: number }>();
    let completed = 0;
    let cancelled = 0;
    for (const booking of bookings) {
      const key = `${booking.createdAt.getUTCFullYear()}-${String(booking.createdAt.getUTCMonth() + 1).padStart(2, "0")}`;
      const index = monthIndex.get(key);
      if (index !== undefined) months[index]!.count += 1;
      const serviceEntry = serviceCounts.get(booking.serviceId) ?? { name: booking.service.name, count: 0, revenueKobo: 0 };
      serviceEntry.count += 1;
      if (booking.status === "COMPLETED") serviceEntry.revenueKobo += booking.price;
      serviceCounts.set(booking.serviceId, serviceEntry);
      const staffKey = booking.staffId ?? "unassigned";
      const staffEntry = staffCounts.get(staffKey) ?? { name: booking.staff?.name ?? "Unassigned", total: 0, completed: 0 };
      staffEntry.total += 1;
      if (booking.status === "COMPLETED") staffEntry.completed += 1;
      staffCounts.set(staffKey, staffEntry);
      if (booking.status === "COMPLETED") completed += 1;
      if (booking.status === "CANCELLED" || booking.status === "REJECTED") cancelled += 1;
    }
    const totalBookings = bookings.length;
    return ok({
      bookingTrends: months,
      popularServices: [...serviceCounts.values()].sort((a, b) => b.count - a.count).slice(0, 5),
      staffPerformance: [...staffCounts.values()].sort((a, b) => b.total - a.total),
      completionRate: totalBookings ? Math.round((completed / Math.max(1, totalBookings - cancelled)) * 100) : 0,
      revenueKobo: payments._sum.vendorEarnings ?? 0,
      profileEngagement: { profileViews: vendor.profileViews, followers, portfolioLikes: likes, portfolioComments: comments },
      totals: { totalBookings, completed, cancelled },
    });
  }

  return fail("Route not found", 404, "NOT_FOUND");
}

type ProviderProfileRecord = {
  id: string;
  profileType: "PROFESSIONAL" | "BUSINESS";
  primaryCategoryId: string | null;
  profileImage: string | null;
  businessName: string;
};

async function updateProviderProfile(userId: string, vendor: ProviderProfileRecord, raw: unknown) {
  const input = z.object({
    businessName: z.string().trim().min(2, "Display name must be at least 2 characters").max(120).optional(),
    businessType: z.enum(BUSINESS_TYPES).optional(),
    description: optionalText(5000),
    profileImage: mediaUrl.nullable().optional(),
    coverImage: mediaUrl.nullable().optional(),
    businessEmail: z.union([z.email(), z.literal("")]).nullable().optional(),
    businessPhone: optionalText(30),
    website: optionalUrlText,
    registeredName: optionalText(160),
    yearsExperience: z.number().int().min(0).max(70).nullable().optional(),
    primaryCategoryId: z.string().min(1).optional(),
    serviceCategoryIds: z.array(z.string().min(1)).min(1).max(20).optional(),
    workArrangements: z.array(z.enum(WORK_ARRANGEMENTS)).max(WORK_ARRANGEMENTS.length).optional(),
    timezone: z.string().refine(validTimezone, "Choose a valid timezone").optional(),
    location: z.object({
      name: optionalText(120),
      address: optionalText(300),
      area: optionalText(120),
      city: z.string().trim().min(1, "City is required").max(100),
      state: z.string().trim().min(1, "State is required").max(100),
      country: z.string().trim().min(2, "Country is required").max(80),
      latitude: z.number().min(-90).max(90).nullable().optional(),
      longitude: z.number().min(-180).max(180).nullable().optional(),
    }).optional(),
  }).parse(raw);

  const data: Prisma.VendorUpdateInput = {};
  if (input.businessName !== undefined) data.businessName = input.businessName;
  if (input.description !== undefined) data.description = input.description;
  if (input.profileImage !== undefined) data.profileImage = input.profileImage;
  if (input.coverImage !== undefined) data.coverImage = input.coverImage;
  if (input.businessEmail !== undefined) data.businessEmail = input.businessEmail || null;
  if (input.businessPhone !== undefined) data.businessPhone = input.businessPhone;
  if (input.website !== undefined) data.website = input.website || null;
  if (input.registeredName !== undefined && vendor.profileType === "BUSINESS") data.registeredName = input.registeredName;
  if (input.businessType !== undefined && vendor.profileType === "BUSINESS") data.businessType = input.businessType;
  if (input.yearsExperience !== undefined && vendor.profileType === "PROFESSIONAL") data.yearsExperience = input.yearsExperience;
  if (input.workArrangements !== undefined && vendor.profileType === "PROFESSIONAL") data.workArrangements = input.workArrangements;
  if (input.timezone !== undefined) data.timezone = input.timezone;

  if (vendor.profileType === "PROFESSIONAL" && input.primaryCategoryId && input.primaryCategoryId !== vendor.primaryCategoryId) {
    const primary = await prisma.category.findFirst({ where: { id: input.primaryCategoryId, kind: "PROFESSIONAL", isActive: true } });
    if (!primary) return fail("Choose a valid professional category.", 422, "VALIDATION_ERROR");
    const allowed = await allowedCategoriesForProvider({ id: vendor.id, profileType: "PROFESSIONAL", primaryCategoryId: primary.id });
    const allowedIds = allowed.map((category) => category.id);
    const [foreignServices, foreignPosts] = await Promise.all([
      prisma.service.count({ where: { vendorId: vendor.id, categoryId: { notIn: allowedIds } } }),
      prisma.post.count({ where: { vendorId: vendor.id, categoryId: { notIn: allowedIds } } }),
    ]);
    if (foreignServices || foreignPosts) return fail("Remove services or portfolio posts outside this category before changing your primary category.", 409, "CATEGORY_CONFLICT");
    data.primaryCategory = { connect: { id: primary.id } };
    data.serviceCategories = { set: allowedIds.map((id) => ({ id })) };
  }

  if (vendor.profileType === "BUSINESS" && input.serviceCategoryIds) {
    const categories = await prisma.category.findMany({ where: { id: { in: input.serviceCategoryIds }, kind: "SERVICE", isActive: true }, select: { id: true } });
    if (categories.length !== new Set(input.serviceCategoryIds).size) return fail("One or more selected categories are invalid.", 422, "VALIDATION_ERROR");
    const allowedIds = categories.map((category) => category.id);
    const [foreignServices, foreignPosts] = await Promise.all([
      prisma.service.count({ where: { vendorId: vendor.id, categoryId: { notIn: allowedIds } } }),
      prisma.post.count({ where: { vendorId: vendor.id, categoryId: { notIn: allowedIds } } }),
    ]);
    if (foreignServices || foreignPosts) return fail("Remove services or portfolio posts from a category before deselecting it.", 409, "CATEGORY_CONFLICT");
    data.serviceCategories = { set: allowedIds.map((id) => ({ id })) };
  }

  if (input.location) {
    const existing = await prisma.vendorLocation.findFirst({ where: { vendorId: vendor.id, isPrimary: true } });
    const locationData = {
      name: input.location.name?.trim() || existing?.name || `${vendor.businessName} location`,
      address: input.location.address?.trim() || input.location.area?.trim() || `${input.location.city}, ${input.location.state}`,
      area: input.location.area ?? null,
      city: input.location.city,
      state: input.location.state,
      country: input.location.country,
      latitude: input.location.latitude ?? null,
      longitude: input.location.longitude ?? null,
      isPrimary: true,
      isActive: true,
    };
    if (existing) await prisma.vendorLocation.update({ where: { id: existing.id }, data: locationData });
    else await prisma.vendorLocation.create({ data: { ...locationData, vendorId: vendor.id } });
  }

  const updated = await prisma.vendor.update({ where: { id: vendor.id }, data });
  if (input.profileImage && input.profileImage !== vendor.profileImage) {
    await prisma.user.update({ where: { id: userId }, data: { image: input.profileImage } });
  }
  const provider = await getProviderDetails(updated.id);
  return ok({ provider });
}

export async function staffWorkspace({ request, segments }: Params) {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;
  if (segments[0] !== "me") return fail("Route not found", 404, "NOT_FOUND");

  if (!segments[1] && request.method === "GET") {
    const memberships = await prisma.vendorStaff.findMany({
      where: { userId: auth.user.id, isActive: true, acceptedAt: { not: null } },
      orderBy: { acceptedAt: "asc" },
      include: {
        vendor: {
          select: {
            id: true,
            slug: true,
            businessName: true,
            profileImage: true,
            profileType: true,
            timezone: true,
            locations: { where: { isActive: true }, orderBy: [{ isPrimary: "desc" }], take: 2 },
            hours: { orderBy: { dayOfWeek: "asc" } },
          },
        },
        services: { where: { isActive: true }, select: { id: true, name: true, price: true, currency: true, durationMinutes: true, category: { select: { name: true } } } },
        hours: { orderBy: { dayOfWeek: "asc" } },
      },
    });
    const ids = memberships.map((member) => member.id);
    const bookings = ids.length
      ? await prisma.booking.findMany({
          where: { staffId: { in: ids } },
          orderBy: { startAt: "desc" },
          take: 50,
          include: {
            customer: { select: { name: true, username: true, image: true } },
            service: { select: { name: true, durationMinutes: true, price: true, currency: true } },
            vendor: { select: { id: true, slug: true, businessName: true } },
          },
        })
      : [];
    return ok({
      memberships: memberships.map((member) => ({
        id: member.id,
        role: member.role === "MANAGER" ? "MANAGER" : "STAFF",
        title: member.title,
        acceptedAt: member.acceptedAt,
        business: member.vendor,
        services: member.services,
        hours: member.hours,
      })),
      bookings,
    });
  }

  if (segments[1] === "bookings" && segments[2] && request.method === "PATCH") {
    const input = z.object({ status: z.enum(["COMPLETED", "CANCELLED", "REJECTED"]) }).parse(await body(request));
    const membership = await prisma.vendorStaff.findFirst({ where: { userId: auth.user.id, isActive: true, acceptedAt: { not: null } } });
    if (!membership) return fail("Staff access is required.", 403, "FORBIDDEN");
    const booking = await prisma.booking.findFirst({ where: { id: segments[2], staffId: membership.id, vendorId: membership.vendorId } });
    if (!booking) return fail("Booking not found.", 404, "NOT_FOUND");
    if (input.status === "COMPLETED" && booking.status !== "CONFIRMED") return fail("Only confirmed bookings can be completed.", 409, "VALIDATION_ERROR");
    if (input.status === "CANCELLED" && !["PENDING_PAYMENT", "CONFIRMED"].includes(booking.status)) return fail("Booking cannot be cancelled.", 409, "VALIDATION_ERROR");
    if (input.status === "REJECTED" && booking.status !== "PENDING_PAYMENT") return fail("Only pending requests can be rejected.", 409, "VALIDATION_ERROR");
    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: input.status,
        ...(input.status === "COMPLETED" ? { completedAt: new Date() } : {}),
        ...(input.status === "CANCELLED" ? { cancelledAt: new Date() } : {}),
      },
    });
    return ok({ booking: updated });
  }

  return fail("Route not found", 404, "NOT_FOUND");
}
