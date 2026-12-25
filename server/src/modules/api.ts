import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { fail, ok, pageMeta } from "@/lib/api-response";
import { currentUser, cursorPage, requireAdmin, requireUser } from "@/lib/request";
import { calculateDeposit, createBookingSchema } from "./booking";
import { initializeTransaction, paymentReference, refundTransaction, verifyTransaction } from "@/lib/paystack";
import { isManagedMediaUrl } from "@/lib/media-url";
import { allowedCategoriesForProvider } from "@/lib/onboarding";

export type Params = { request: Request; segments: string[] };
const idSchema = z.string().min(1);
const uploadedMediaUrl = z.url().refine(isManagedMediaUrl, "Upload media to Blook storage before saving it");
async function body(request: Request) { return request.json().catch(() => ({})); }
function partsAtZone(value: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(value);
  const values = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return { year: Number(values.year), month: Number(values.month), day: Number(values.day), hour: Number(values.hour), minute: Number(values.minute) };
}
function dateTimeAtZoneToUtc(year: number, month: number, day: number, hour: number, minute: number, timezone: string) {
  const target = Date.UTC(year, month - 1, day, hour, minute); let utc = target;
  for (let i = 0; i < 3; i++) { const seen = partsAtZone(new Date(utc), timezone); utc += target - Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute); }
  return new Date(utc);
}
function validTimezone(value: string) { try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; } }
function timeMinutes(value: string) { const [hour, minute] = value.split(":").map(Number); return hour! * 60 + minute!; }
function pageResult<T extends { id: string }>(rows: T[], take: number) { const hasMore = rows.length > take; const data = hasMore ? rows.slice(0, take) : rows; return { data, meta: pageMeta(data.at(-1)?.id ?? null, hasMore) }; }
function isPrismaUniqueConflict(error: unknown) { return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"; }
async function providerCategoryAccess(vendor: { id: string; profileType: "PROFESSIONAL" | "BUSINESS"; primaryCategoryId: string | null }) {
  const allowed = await allowedCategoriesForProvider(vendor);
  return { allowed, ids: new Set(allowed.map((category) => category.id)) };
}
function categoryBlockedMessage(vendor: { profileType: "PROFESSIONAL" | "BUSINESS" }, categoryName: string) {
  return vendor.profileType === "PROFESSIONAL"
    ? `Your professional category does not allow ${categoryName} services or posts.`
    : `Your selected business categories do not support ${categoryName}.`;
}
async function resolvePostTaxonomy(
  vendor: { id: string; profileType: "PROFESSIONAL" | "BUSINESS"; primaryCategoryId: string | null },
  input: { categoryId?: string; templateId?: string | null },
  current?: { categoryId: string; templateId: string | null },
) {
  const categoryId = input.categoryId ?? current?.categoryId;
  if (!categoryId) return { error: fail("Choose a category for this post.", 422, "VALIDATION_ERROR") } as const;
  const categoryChanged = !current || categoryId !== current.categoryId;
  if (categoryChanged) {
    const category = await prisma.category.findFirst({ where: { id: categoryId, isActive: true, kind: "SERVICE" }, select: { name: true } });
    if (!category) return { error: fail("Category not found", 404, "NOT_FOUND") } as const;
    const { allowed, ids } = await providerCategoryAccess(vendor);
    if (!allowed.length) return { error: fail("Choose your service categories before adding portfolio posts.", 409, "NO_SERVICE_CATEGORIES") } as const;
    if (!ids.has(categoryId)) return { error: fail(categoryBlockedMessage(vendor, category.name), 403, "CATEGORY_NOT_ALLOWED") } as const;
  }
  const templateId = input.templateId !== undefined ? input.templateId : current?.templateId;
  if (!current || categoryChanged || input.templateId !== undefined) {
    if (!templateId) return { error: fail(current && categoryChanged ? "Choose a sub-service for the new category." : "Choose a sub-service for this post.", 422, "VALIDATION_ERROR") } as const;
    const template = await prisma.serviceTemplate.findFirst({ where: { id: templateId, categoryId, isActive: true }, select: { id: true } });
    if (!template) return { error: fail("Choose a valid sub-service for this category.", 422, "VALIDATION_ERROR") } as const;
  }
  return { categoryId, templateId: templateId ?? null } as const;
}

export async function users({ request, segments }: Params) {
  if (segments[0] === "me" && request.method === "GET") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response;
    const user = await prisma.user.findUnique({ where: { id: auth.user.id }, include: { vendor: { include: { locations: true } } } });
    return ok(user);
  }
  if (segments[0] === "me" && request.method === "PATCH") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response;
    const input = z.object({ name: z.string().min(1).max(100).optional(), username: z.string().regex(/^[a-zA-Z0-9_.]{3,30}$/).optional(), phoneNumber: z.string().max(30).nullable().optional(), bio: z.string().max(1000).nullable().optional(), image: uploadedMediaUrl.nullable().optional() }).parse(await body(request));
    return ok(await prisma.user.update({ where: { id: auth.user.id }, data: input, select: { id: true, name: true, username: true, email: true, phoneNumber: true, bio: true, image: true, role: true } }));
  }
  if (segments.length === 1 && request.method === "GET") {
    const username = decodeURIComponent(segments[0]!);
    const user = await prisma.user.findUnique({ where: { username }, select: { id: true, name: true, username: true, image: true, bio: true, vendor: { select: { id: true, slug: true, businessName: true, averageRating: true, totalReviews: true } } } });
    return user ? ok(user) : fail("User not found", 404, "NOT_FOUND");
  }
  return fail("Route not found", 404, "NOT_FOUND");
}

export async function vendors({ request, segments }: Params) {
  const url = new URL(request.url);
  if (segments[0] && segments[1] === "follow") return follows({ request, segments: [segments[0]] });
  if (segments[0] === "me" && segments[1] === "locations") return locations({ request, segments: segments.slice(2) });
  if (segments[0] === "me" && segments[1] === "staff") return staff({ request, segments: segments.slice(2) });
  if (segments[0] === "me" && segments[1] === "services") return services({ request, segments: ["owner", ...segments.slice(2)] });
  if (segments[0] === "me" && segments[1] === "posts") return posts({ request, segments: ["owner", ...segments.slice(2)] });
  if (segments[0] === "me" && segments[1] === "availability") return availability({ request, segments: ["owner", ...segments.slice(2)] });
  if (segments[0] === "me" && segments[1] === "bookings") return bookings({ request, segments: ["vendor", ...segments.slice(2)] });
  if (segments[0] && segments[0] !== "me" && segments[1] === "services" && request.method === "GET") {
    const vendor = await prisma.vendor.findFirst({ where: { OR: [{ id: segments[0] }, { slug: segments[0] }], isActive: true, verificationStatus: "APPROVED" } }); if (!vendor) return fail("Vendor not found", 404);
    return ok(await prisma.service.findMany({ where: { vendorId: vendor.id, isActive: true }, orderBy: { createdAt: "desc" }, include: { category: true } }));
  }
  if (segments[0] && segments[0] !== "me" && segments[1] === "posts" && request.method === "GET") {
    const vendor = await prisma.vendor.findFirst({ where: { OR: [{ id: segments[0] }, { slug: segments[0] }], isActive: true, verificationStatus: "APPROVED" }, select: { id: true } }); if (!vendor) return fail("Vendor not found", 404);
    const { take, cursor } = cursorPage(url); const rows = await prisma.post.findMany({ where: { vendorId: vendor.id, status: "PUBLISHED" }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { createdAt: "desc" }, include: { media: { orderBy: { displayOrder: "asc" } }, service: true, category: true, template: { select: { id: true, name: true } } } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta);
  }
  if (segments[0] && segments[0] !== "me" && segments[1] === "locations") {
    const vendor = await prisma.vendor.findFirst({ where: { OR: [{ id: segments[0] }, { slug: segments[0] }], isActive: true } }); if (!vendor) return fail("Vendor not found", 404);
    if (request.method === "GET") return ok(await prisma.vendorLocation.findMany({ where: { vendorId: vendor.id, isActive: true }, orderBy: { isPrimary: "desc" } }));
    const auth = await requireUser(request); if ("response" in auth) return auth.response; if (vendor.userId !== auth.user.id) return fail("Forbidden", 403);
    return locations({ request, segments: segments.slice(2) });
  }
  if (segments[0] && segments[0] !== "me" && segments[1] === "availability") {
    const vendor = await prisma.vendor.findFirst({ where: { OR: [{ id: segments[0] }, { slug: segments[0] }], isActive: true } }); if (!vendor) return fail("Vendor not found", 404);
    if (request.method === "GET") return ok(await prisma.vendor.findUnique({ where: { id: vendor.id }, include: { hours: true, exceptions: { where: { date: { gte: new Date() } }, orderBy: { date: "asc" } } } }));
    const auth = await requireUser(request); if ("response" in auth) return auth.response; if (vendor.userId !== auth.user.id) return fail("Forbidden", 403);
    return availability({ request, segments: ["owner", ...segments.slice(2)] });
  }
  if (segments[0] === "search" || segments.length === 0 && request.method === "GET") {
    const q = url.searchParams.get("q")?.trim(); const category = url.searchParams.get("category"); const city = url.searchParams.get("city");
    const minRating = Number(url.searchParams.get("minRating") ?? 0); const type = url.searchParams.get("type"); const sort = url.searchParams.get("sort"); const providerType = url.searchParams.get("providerType");
    const priceMin = Number(url.searchParams.get("priceMin")); const priceMax = Number(url.searchParams.get("priceMax"));
    const serviceFilter: Prisma.ServiceWhereInput = { isActive: true, ...(category ? { category: { slug: category } } : {}), ...(Number.isFinite(priceMin) ? { price: { gte: priceMin } } : {}), ...(Number.isFinite(priceMax) ? { price: { lte: priceMax } } : {}) };
    const where: Prisma.VendorWhereInput = { isActive: true, verificationStatus: "APPROVED", averageRating: { gte: Number.isFinite(minRating) ? minRating : 0 }, ...(type ? { businessType: type as never } : {}), ...(providerType === "PROFESSIONAL" || providerType === "BUSINESS" ? { profileType: providerType } : {}), ...(city ? { locations: { some: { city: { contains: city, mode: "insensitive" }, isActive: true } } } : {}), ...(q ? { OR: [{ businessName: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { services: { some: { ...serviceFilter, name: { contains: q, mode: "insensitive" } } } }] } : {}), ...(category || Number.isFinite(priceMin) || Number.isFinite(priceMax) ? { services: { some: serviceFilter } } : {}) };
    const { take, cursor } = cursorPage(url);
    const orderBy: Prisma.VendorOrderByWithRelationInput = sort === "rating" ? { averageRating: "desc" } : sort === "popular" ? { totalBookings: "desc" } : { createdAt: "desc" };
    const rows = await prisma.vendor.findMany({ where, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy, include: { primaryCategory: { select: { id: true, name: true, slug: true } }, serviceCategories: { where: { isActive: true, kind: "SERVICE" }, select: { id: true, name: true, slug: true }, orderBy: { sortOrder: "asc" } }, locations: { where: { isActive: true }, take: 1 }, services: { where: serviceFilter, take: 4, orderBy: { price: "asc" }, include: { category: true } }, _count: { select: { follows: true } } } });
    const page = pageResult(rows, take); return ok(page.data, 200, page.meta);
  }
  if (segments[0] === "me" && request.method === "GET") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response;
    return ok(await prisma.vendor.findUnique({ where: { userId: auth.user.id }, include: { locations: { where: { isActive: true }, orderBy: [{ isPrimary: "desc" }] }, services: { include: { category: true, staff: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } }, hours: { orderBy: { dayOfWeek: "asc" } }, primaryCategory: true, serviceCategories: { where: { kind: "SERVICE" }, orderBy: { sortOrder: "asc" } }, staff: { where: { isActive: true }, include: { services: { select: { id: true, name: true } }, hours: { orderBy: { dayOfWeek: "asc" } } } } } }));
  }
  if ((segments[0] === "me" || !segments.length) && request.method === "POST") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response;
    const input = z.object({ businessName: z.string().min(2).max(120), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), description: z.string().max(5000).optional(), businessEmail: z.email().optional(), businessPhone: z.string().max(30).optional(), timezone: z.string().refine(validTimezone, "Timezone must be a valid IANA timezone").default("Africa/Lagos"), businessType: z.enum(["INDEPENDENT_STYLIST","SALON","BARBERSHOP","NAIL_STUDIO","LASH_STUDIO","MAKEUP_STUDIO","BROW_STUDIO","OTHER"]).default("INDEPENDENT_STYLIST") }).parse(await body(request));
    const vendor = await prisma.vendor.create({ data: { ...input, userId: auth.user.id } });
    await prisma.user.update({ where: { id: auth.user.id }, data: { role: "VENDOR" } });
    return ok(vendor, 201);
  }
  if (segments[0] === "me" && segments[1] && request.method === "PATCH") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response;
    const input = z.object({ businessName: z.string().min(2).max(120).optional(), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(), description: z.string().max(5000).nullable().optional(), businessEmail: z.email().nullable().optional(), businessPhone: z.string().max(30).nullable().optional(), timezone: z.string().refine(validTimezone).optional(), profileImage: uploadedMediaUrl.nullable().optional(), coverImage: uploadedMediaUrl.nullable().optional(), businessType: z.enum(["INDEPENDENT_STYLIST","SALON","BARBERSHOP","NAIL_STUDIO","LASH_STUDIO","MAKEUP_STUDIO","BROW_STUDIO","OTHER"]).optional() }).parse(await body(request));
    const vendor = await prisma.vendor.findFirst({ where: { id: segments[1], userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404, "NOT_FOUND");
    return ok(await prisma.vendor.update({ where: { id: vendor.id }, data: input }));
  }
  if (segments[0] === "me" && segments[1] === "reviews" && request.method === "GET") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response;
    const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id }, select: { id: true } }); if (!vendor) return fail("Vendor not found", 404, "NOT_FOUND");
    const { take, cursor } = cursorPage(url); const rows = await prisma.review.findMany({ where: { vendorId: vendor.id, status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), include: { customer: { select: { username: true, name: true, image: true } }, booking: { select: { service: { select: { name: true } } } } } });
    const page = pageResult(rows, take); return ok(page.data, 200, page.meta);
  }
  if (segments[0] && segments[0] !== "me" && segments[1] === "reviews" && request.method === "GET") return reviews({ request, segments: [segments[0]] });
  if (segments[0] && segments[0] !== "me" && segments[1] === "bookings") return bookings({ request, segments: ["vendor", segments[0], ...segments.slice(2)] });
  if (segments.length === 1 && request.method === "PATCH") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; const vendor = await prisma.vendor.findFirst({ where: { id: segments[0], userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404);
    const input = z.object({ businessName: z.string().min(2).max(120).optional(), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(), description: z.string().max(5000).nullable().optional(), businessEmail: z.email().nullable().optional(), businessPhone: z.string().max(30).nullable().optional(), timezone: z.string().refine(validTimezone).optional(), profileImage: uploadedMediaUrl.nullable().optional(), coverImage: uploadedMediaUrl.nullable().optional(), businessType: z.enum(["INDEPENDENT_STYLIST","SALON","BARBERSHOP","NAIL_STUDIO","LASH_STUDIO","MAKEUP_STUDIO","BROW_STUDIO","OTHER"]).optional() }).parse(await body(request)); return ok(await prisma.vendor.update({ where: { id: vendor.id }, data: input }));
  }
  const slugOrId = segments[0];
  if (slugOrId && request.method === "GET") {
    const vendor = await prisma.vendor.findFirst({ where: { OR: [{ slug: slugOrId }, { id: slugOrId }], isActive: true, verificationStatus: "APPROVED" }, include: { primaryCategory: { select: { id: true, name: true, slug: true } }, serviceCategories: { where: { isActive: true, kind: "SERVICE" }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, slug: true } }, locations: { where: { isActive: true }, orderBy: [{ isPrimary: "desc" }] }, hours: { orderBy: { dayOfWeek: "asc" } }, staff: { where: { isActive: true, acceptedAt: { not: null } }, select: { id: true, name: true, title: true, profileImage: true, role: true, services: { where: { isActive: true }, select: { id: true, name: true } }, user: { select: { username: true } } } }, services: { where: { isActive: true }, include: { category: true }, orderBy: { createdAt: "desc" } }, posts: { where: { status: "PUBLISHED" }, take: 12, orderBy: { createdAt: "desc" }, include: { media: { orderBy: { displayOrder: "asc" } }, template: { select: { id: true, name: true } }, _count: { select: { likes: true, comments: true } } } }, _count: { select: { follows: true } } } });
    return vendor ? ok(vendor) : fail("Vendor not found", 404, "NOT_FOUND");
  }
  return fail("Route not found", 404, "NOT_FOUND");
}

export async function locations({ request, segments }: Params) {
  const auth = await requireUser(request); if ("response" in auth) return auth.response;
  const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Create a vendor profile first", 404, "NOT_FOUND");
  if (!segments.length && request.method === "GET") return ok(await prisma.vendorLocation.findMany({ where: { vendorId: vendor.id }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] }));
  if (!segments.length && request.method === "POST") {
    const input = z.object({ name: z.string().min(1).max(100), address: z.string().min(3).max(300), city: z.string().min(1), state: z.string().min(1), country: z.string().default("Nigeria"), latitude: z.number().min(-90).max(90).optional(), longitude: z.number().min(-180).max(180).optional(), isPrimary: z.boolean().default(false) }).parse(await body(request));
    const record = await prisma.vendorLocation.create({ data: { ...input, vendorId: vendor.id } }); return ok(record, 201);
  }
  const id = segments[0]; if (!id) return fail("Route not found", 404, "NOT_FOUND");
  if (request.method === "PATCH") { const input = z.object({ name: z.string().min(1).optional(), address: z.string().min(3).optional(), city: z.string().optional(), state: z.string().optional(), isPrimary: z.boolean().optional(), isActive: z.boolean().optional() }).parse(await body(request)); const owns = await prisma.vendorLocation.count({ where: { id, vendorId: vendor.id } }); if (!owns) return fail("Location not found", 404, "NOT_FOUND"); return ok(await prisma.vendorLocation.update({ where: { id }, data: input })); }
  if (request.method === "DELETE") { const owns = await prisma.vendorLocation.count({ where: { id, vendorId: vendor.id } }); if (!owns) return fail("Location not found", 404, "NOT_FOUND"); await prisma.vendorLocation.delete({ where: { id } }); return ok({ deleted: true }); }
  return fail("Route not found", 404, "NOT_FOUND");
}

export async function staff({ request, segments }: Params) {
  const auth = await requireUser(request); if ("response" in auth) return auth.response;
  const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404);
  if (!segments.length && request.method === "GET") return ok(await prisma.vendorStaff.findMany({ where: { vendorId: vendor.id }, orderBy: { createdAt: "asc" } }));
  if (!segments.length && request.method === "POST") { const input = z.object({ name: z.string().min(2).max(100), email: z.email().optional(), phoneNumber: z.string().max(30).optional(), role: z.string().min(2).max(60).default("PROFESSIONAL"), userId: z.string().optional() }).parse(await body(request)); if (input.userId && !(await prisma.user.count({ where: { id: input.userId, isActive: true } }))) return fail("User not found", 404); return ok(await prisma.vendorStaff.create({ data: { ...input, vendorId: vendor.id } }), 201); }
  const id = segments[0]; if (!id) return fail("Route not found", 404);
  const owned = await prisma.vendorStaff.count({ where: { id, vendorId: vendor.id } }); if (!owned) return fail("Staff member not found", 404);
  if (request.method === "PATCH") { const input = z.object({ name: z.string().min(2).max(100).optional(), email: z.email().nullable().optional(), phoneNumber: z.string().max(30).nullable().optional(), role: z.string().min(2).max(60).optional(), isActive: z.boolean().optional(), userId: z.string().nullable().optional() }).parse(await body(request)); return ok(await prisma.vendorStaff.update({ where: { id }, data: input })); }
  if (request.method === "DELETE") return ok(await prisma.vendorStaff.update({ where: { id }, data: { isActive: false } }));
  return fail("Route not found", 404);
}

export async function services({ request, segments }: Params) {
  const url = new URL(request.url);
  const ownerMode = segments[0] === "owner";
  if (ownerMode) segments = segments.slice(1);
  if (!ownerMode && !segments.length && request.method === "GET") {
    const q = url.searchParams.get("q")?.trim(); const category = url.searchParams.get("category"); const city = url.searchParams.get("city"); const minPrice = Number(url.searchParams.get("minPrice")); const maxPrice = Number(url.searchParams.get("maxPrice"));
    const { take, cursor } = cursorPage(url); const rows = await prisma.service.findMany({ where: { isActive: true, vendor: { isActive: true, verificationStatus: "APPROVED", ...(city ? { locations: { some: { city: { contains: city, mode: "insensitive" } } } } : {}) }, ...(category ? { category: { slug: category } } : {}), ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { vendor: { businessName: { contains: q, mode: "insensitive" } } }] } : {}), ...(Number.isFinite(minPrice) || Number.isFinite(maxPrice) ? { price: { ...(Number.isFinite(minPrice) ? { gte: minPrice } : {}), ...(Number.isFinite(maxPrice) ? { lte: maxPrice } : {}) } } : {}) }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: url.searchParams.get("sort") === "price" ? { price: "asc" } : { createdAt: "desc" }, include: { category: true, vendor: { select: { id: true, slug: true, businessName: true, averageRating: true, profileImage: true, locations: { where: { isActive: true }, take: 1 } } } } });
    const page = pageResult(rows, take); return ok(page.data, 200, page.meta);
  }
  if (!ownerMode && segments[0] && request.method === "GET") { const record = await prisma.service.findUnique({ where: { id: segments[0] }, include: { category: true, vendor: { select: { id: true, slug: true, businessName: true, averageRating: true, isActive: true, verificationStatus: true } } } }); return record?.isActive && record.vendor.isActive && record.vendor.verificationStatus === "APPROVED" ? ok(record) : fail("Service not found", 404, "NOT_FOUND"); }
  const auth = await requireUser(request); if ("response" in auth) return auth.response;
  const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Create a vendor profile first", 404, "NOT_FOUND");
  if (ownerMode && !segments.length && request.method === "GET") return ok(await prisma.service.findMany({ where: { vendorId: vendor.id }, orderBy: { createdAt: "desc" }, include: { category: true, staff: { select: { id: true, name: true } } } }));
  if (!segments.length && request.method === "POST") {
    const input = z.object({ categoryId: idSchema, name: z.string().min(2).max(120), description: z.string().max(3000).optional(), price: z.number().int().min(0).max(2_000_000_000), pricingType: z.enum(["FIXED", "STARTING_FROM", "CONSULTATION"]).optional(), currency: z.literal("NGN").default("NGN"), durationMinutes: z.number().int().min(5).max(1440).default(60), preparationTimeMinutes: z.number().int().min(0).max(480).default(0), cleanupTimeMinutes: z.number().int().min(0).max(480).default(0), depositPercentage: z.number().int().min(0).max(100).default(10), image: uploadedMediaUrl.optional() }).parse(await body(request));
    const category = await prisma.category.findFirst({ where: { id: input.categoryId, isActive: true, kind: "SERVICE" }, select: { id: true, name: true } }); if (!category) return fail("Category not found", 404, "NOT_FOUND");
    const { allowed, ids } = await providerCategoryAccess(vendor);
    if (!allowed.length) return fail("Choose your service categories before adding services.", 409, "NO_SERVICE_CATEGORIES");
    if (!ids.has(input.categoryId)) return fail(categoryBlockedMessage(vendor, category.name), 403, "CATEGORY_NOT_ALLOWED");
    const pricingType = input.pricingType ?? "FIXED";
    const data = { ...input, price: pricingType === "CONSULTATION" ? 0 : input.price, pricingType, vendorId: vendor.id };
    return ok(await prisma.service.create({ data }), 201);
  }
  const id = segments[0]; if (!id) return fail("Route not found", 404, "NOT_FOUND");
  if (request.method === "GET") { const record = await prisma.service.findUnique({ where: { id }, include: { category: true, vendor: { select: { id: true, slug: true, businessName: true, averageRating: true } } } }); return record?.isActive ? ok(record) : fail("Service not found", 404, "NOT_FOUND"); }
  const own = await prisma.service.findFirst({ where: { id, vendorId: vendor.id } }); if (!own) return fail("Service not found", 404, "NOT_FOUND");
  if (request.method === "PATCH") { const input = z.object({ categoryId: z.string().optional(), name: z.string().min(2).optional(), description: z.string().max(3000).nullable().optional(), price: z.number().int().min(0).optional(), pricingType: z.enum(["FIXED", "STARTING_FROM", "CONSULTATION"]).optional(), durationMinutes: z.number().int().min(5).optional(), preparationTimeMinutes: z.number().int().min(0).optional(), cleanupTimeMinutes: z.number().int().min(0).optional(), depositPercentage: z.number().int().min(0).max(100).optional(), image: uploadedMediaUrl.nullable().optional(), isActive: z.boolean().optional() }).parse(await body(request)); if (input.categoryId && input.categoryId !== own.categoryId) { const category = await prisma.category.findFirst({ where: { id: input.categoryId, isActive: true, kind: "SERVICE" }, select: { name: true } }); if (!category) return fail("Category not found", 404, "NOT_FOUND"); const { ids } = await providerCategoryAccess(vendor); if (!ids.has(input.categoryId)) return fail(categoryBlockedMessage(vendor, category.name), 403, "CATEGORY_NOT_ALLOWED"); } const pricingType = input.pricingType ?? own.pricingType; const data = { ...input, ...((input.pricingType !== undefined || input.price !== undefined) ? { pricingType, price: pricingType === "CONSULTATION" ? 0 : (input.price ?? own.price) } : {}) }; return ok(await prisma.service.update({ where: { id }, data })); }
  if (request.method === "DELETE") return ok(await prisma.service.update({ where: { id }, data: { isActive: false } }));
  return fail("Route not found", 404, "NOT_FOUND");
}

export async function categories({ request, segments }: Params) {
  if (!segments.length && request.method === "GET") { const rows = await prisma.category.findMany({ where: { isActive: true }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }, { name: "asc" }], include: { children: { where: { isActive: true }, orderBy: { sortOrder: "asc" } }, templates: { where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }, _count: { select: { services: true, posts: true } } } }); return ok(rows); }
  if (segments[0] === "admin" || request.method !== "GET") {
    const admin = await requireAdmin(request); if ("response" in admin) return admin.response;
    if (!segments.length && request.method === "POST") { const input = z.object({ name: z.string().min(2), slug: z.string().regex(/^[a-z0-9-]+$/), description: z.string().optional(), image: z.url().optional(), parentId: z.string().optional(), kind: z.enum(["SERVICE", "PROFESSIONAL"]).default("SERVICE"), allowedCategorySlugs: z.array(z.string()).default([]), sortOrder: z.number().int().default(0) }).parse(await body(request)); return ok(await prisma.category.create({ data: input }), 201); }
    if (segments[0] && request.method === "PATCH") { const input = z.object({ name: z.string().min(2).optional(), slug: z.string().regex(/^[a-z0-9-]+$/).optional(), description: z.string().nullable().optional(), image: z.url().nullable().optional(), parentId: z.string().nullable().optional(), kind: z.enum(["SERVICE", "PROFESSIONAL"]).optional(), allowedCategorySlugs: z.array(z.string()).optional(), sortOrder: z.number().int().optional(), isActive: z.boolean().optional() }).parse(await body(request)); return ok(await prisma.category.update({ where: { id: segments[0] }, data: input })); }
  }
  const slug = segments[0]; if (slug) { const c = await prisma.category.findUnique({ where: { slug }, include: { children: { where: { isActive: true } } } }); return c?.isActive ? ok(c) : fail("Category not found", 404, "NOT_FOUND"); }
  return fail("Route not found", 404, "NOT_FOUND");
}

export async function posts({ request, segments }: Params) {
  const url = new URL(request.url); const user = await currentUser(request);
  const ownerMode = segments[0] === "owner";
  if (ownerMode) segments = segments.slice(1);
  if (!ownerMode && !segments.length && request.method === "GET") {
    const { take, cursor } = cursorPage(url); const category = url.searchParams.get("category"); const q = url.searchParams.get("q");
    const rows = await prisma.post.findMany({ where: { status: "PUBLISHED", ...(category ? { category: { slug: category } } : {}), ...(q ? { caption: { contains: q, mode: "insensitive" } } : {}) }, orderBy: { createdAt: "desc" }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), include: { vendor: { select: { id: true, slug: true, businessName: true, profileImage: true, averageRating: true, profileType: true } }, service: { select: { name: true, price: true, currency: true } }, category: { select: { name: true, slug: true } }, template: { select: { id: true, name: true } }, staff: { select: { id: true, name: true } }, media: { orderBy: { displayOrder: "asc" } }, _count: { select: { likes: true, comments: true } }, ...(user ? { likes: { where: { userId: user.id }, select: { id: true } }, saves: { where: { userId: user.id }, select: { id: true } } } : {}) } });
    const page = pageResult(rows, take); return ok(page.data, 200, page.meta);
  }
  if ((segments[0] === "me" || ownerMode && !segments.length || !segments.length) && request.method === "POST") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Vendor profile required", 403, "FORBIDDEN");
    if (!vendor.onboardingCompleted) return fail("Complete onboarding before publishing portfolio posts.", 403, "ONBOARDING_REQUIRED");
    const input = z.object({ categoryId: z.string(), templateId: z.string().min(1, "Choose a sub-service for this post"), serviceId: z.string().optional(), staffId: z.string().optional(), locationId: z.string().optional(), caption: z.string().max(5000).optional(), status: z.enum(["DRAFT","PUBLISHED"]).default("PUBLISHED"), media: z.array(z.object({ mediaUrl: uploadedMediaUrl, thumbnailUrl: uploadedMediaUrl.optional(), mediaType: z.enum(["IMAGE","VIDEO"]).default("IMAGE"), width: z.number().int().optional(), height: z.number().int().optional() })).min(1).max(10) }).parse(await body(request));
    const placement = await resolvePostTaxonomy(vendor, input); if ("error" in placement) return placement.error;
    if (input.serviceId && !(await prisma.service.count({ where: { id: input.serviceId, vendorId: vendor.id } }))) return fail("Service not found for this vendor", 404, "NOT_FOUND");
    if (input.staffId && (vendor.profileType !== "BUSINESS" || !(await prisma.vendorStaff.count({ where: { id: input.staffId, vendorId: vendor.id, isActive: true } })))) return fail("Staff member not found for this business", 404, "NOT_FOUND");
    if (input.locationId && !(await prisma.vendorLocation.count({ where: { id: input.locationId, vendorId: vendor.id } }))) return fail("Location not found for this vendor", 404, "NOT_FOUND");
    const record = await prisma.post.create({ data: { vendorId: vendor.id, categoryId: placement.categoryId, templateId: placement.templateId, serviceId: input.serviceId, staffId: input.staffId, locationId: input.locationId, caption: input.caption, status: input.status, media: { create: input.media.map((m, displayOrder) => ({ ...m, displayOrder })) } }, include: { media: true } }); return ok(record, 201);
  }
  if (ownerMode && !segments.length && request.method === "GET") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404);
    const { take, cursor } = cursorPage(url); const rows = await prisma.post.findMany({ where: { vendorId: vendor.id }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { createdAt: "desc" }, include: { media: { orderBy: { displayOrder: "asc" } }, category: true, template: { select: { id: true, name: true } }, service: true, staff: { select: { id: true, name: true } }, _count: { select: { likes: true, comments: true } } } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta);
  }
  if (segments[0] === "me" && segments[1]) {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404, "NOT_FOUND");
    const id = segments[1]; const own = await prisma.post.findFirst({ where: { id, vendorId: vendor.id } }); if (!own) return fail("Post not found", 404, "NOT_FOUND");
    if (request.method === "PATCH") { const input = z.object({ caption: z.string().max(5000).nullable().optional(), status: z.enum(["DRAFT","PUBLISHED","ARCHIVED"]).optional(), categoryId: z.string().optional(), templateId: z.string().nullable().optional(), serviceId: z.string().nullable().optional(), staffId: z.string().nullable().optional(), locationId: z.string().nullable().optional() }).parse(await body(request)); const placement = await resolvePostTaxonomy(vendor, input, own); if ("error" in placement) return placement.error; if (input.serviceId && !(await prisma.service.count({ where: { id: input.serviceId, vendorId: vendor.id } }))) return fail("Service not found for this vendor", 404, "NOT_FOUND"); if (input.staffId) { if (vendor.profileType !== "BUSINESS" || !(await prisma.vendorStaff.count({ where: { id: input.staffId, vendorId: vendor.id, isActive: true } }))) return fail("Staff member not found for this business", 404, "NOT_FOUND"); } if (input.locationId && !(await prisma.vendorLocation.count({ where: { id: input.locationId, vendorId: vendor.id } }))) return fail("Location not found for this vendor", 404, "NOT_FOUND"); return ok(await prisma.post.update({ where: { id }, data: { ...input, ...placement } })); }
    if (request.method === "DELETE") return ok(await prisma.post.update({ where: { id }, data: { status: "ARCHIVED" } }));
  }
  if (segments[0] && !["like", "save", "comments"].includes(segments[1] ?? "") && request.method === "GET") {
    const p = await prisma.post.findFirst({ where: { id: segments[0], status: "PUBLISHED" }, include: { vendor: true, service: true, category: true, template: { select: { id: true, name: true } }, media: { orderBy: { displayOrder: "asc" } }, _count: { select: { likes: true, comments: true } }, ...(user ? { likes: { where: { userId: user.id }, select: { id: true } }, saves: { where: { userId: user.id }, select: { id: true } } } : {}) } }); return p ? ok(p) : fail("Post not found", 404, "NOT_FOUND");
  }
  if (segments[0] && ["PATCH", "DELETE"].includes(request.method)) {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404);
    const id = segments[0]; const own = await prisma.post.findFirst({ where: { id, vendorId: vendor.id }, select: { id: true, categoryId: true, templateId: true } }); if (!own) return fail("Post not found", 404);
    if (request.method === "DELETE") return ok(await prisma.post.update({ where: { id }, data: { status: "ARCHIVED" } }));
    const input = z.object({ caption: z.string().max(5000).nullable().optional(), status: z.enum(["DRAFT","PUBLISHED","ARCHIVED"]).optional(), categoryId: z.string().optional(), templateId: z.string().nullable().optional() }).parse(await body(request));
    const placement = await resolvePostTaxonomy(vendor, input, own); if ("error" in placement) return placement.error;
    return ok(await prisma.post.update({ where: { id }, data: { ...input, ...placement } }));
  }
  if (segments[0] && segments[1] === "like" && request.method === "POST") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; if (!(await prisma.post.count({ where: { id: segments[0], status: "PUBLISHED" } }))) return fail("Post not found", 404, "NOT_FOUND");
    const existing = await prisma.postLike.findUnique({ where: { postId_userId: { postId: segments[0], userId: auth.user.id } } });
    if (existing) { await prisma.postLike.delete({ where: { id: existing.id } }); return ok({ liked: false }); }
    await prisma.postLike.create({ data: { postId: segments[0], userId: auth.user.id } }); return ok({ liked: true }, 201);
  }
  if (segments[0] && segments[1] === "like" && request.method === "DELETE") { const auth = await requireUser(request); if ("response" in auth) return auth.response; await prisma.postLike.deleteMany({ where: { postId: segments[0], userId: auth.user.id } }); return ok({ liked: false }); }
  if (segments[0] && segments[1] === "save" && request.method === "POST") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; if (!(await prisma.post.count({ where: { id: segments[0], status: "PUBLISHED" } }))) return fail("Post not found", 404, "NOT_FOUND");
    const existing = await prisma.savedPost.findUnique({ where: { postId_userId: { postId: segments[0], userId: auth.user.id } } });
    if (existing) { await prisma.savedPost.delete({ where: { id: existing.id } }); return ok({ saved: false }); }
    await prisma.savedPost.create({ data: { postId: segments[0], userId: auth.user.id } }); return ok({ saved: true }, 201);
  }
  if (segments[0] && segments[1] === "save" && request.method === "DELETE") { const auth = await requireUser(request); if ("response" in auth) return auth.response; await prisma.savedPost.deleteMany({ where: { postId: segments[0], userId: auth.user.id } }); return ok({ saved: false }); }
  if (segments[0] && segments[1] === "comments") {
    if (request.method === "GET") { const { take, cursor } = cursorPage(url); const rows = await prisma.comment.findMany({ where: { postId: segments[0], parentId: null }, orderBy: { createdAt: "desc" }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), include: { user: { select: { id: true, username: true, name: true, image: true } }, replies: { take: 3, orderBy: { createdAt: "asc" }, include: { user: { select: { username: true, name: true, image: true } } } }, _count: { select: { replies: true } } } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta); }
    if (request.method === "POST") { const auth = await requireUser(request); if ("response" in auth) return auth.response; const input = z.object({ content: z.string().trim().min(1).max(2000), parentId: z.string().optional() }).parse(await body(request)); if (!(await prisma.post.count({ where: { id: segments[0], status: "PUBLISHED" } }))) return fail("Post not found", 404, "NOT_FOUND"); if (input.parentId && !(await prisma.comment.count({ where: { id: input.parentId, postId: segments[0] } }))) return fail("Comment not found", 404, "NOT_FOUND"); const c = await prisma.comment.create({ data: { ...input, postId: segments[0], userId: auth.user.id } }); return ok(c, 201); }
  }
  return fail("Route not found", 404, "NOT_FOUND");
}

export async function follows({ request, segments }: Params) {
  const auth = await requireUser(request); if ("response" in auth) return auth.response;
  const vendorId = segments[0]; if (!vendorId) return fail("Vendor id is required", 400);
  if (request.method === "POST" || request.method === "DELETE") {
    const vendor = await prisma.vendor.findFirst({ where: { OR: [{ id: vendorId }, { slug: vendorId }], isActive: true } }); if (!vendor) return fail("Vendor not found", 404, "NOT_FOUND"); if (vendor.userId === auth.user.id) return fail("You cannot follow your own business", 400);
    if (request.method === "DELETE") { await prisma.follow.deleteMany({ where: { userId: auth.user.id, vendorId: vendor.id } }); return ok({ following: false }); }
    try { await prisma.follow.create({ data: { userId: auth.user.id, vendorId: vendor.id } }); } catch (e) { if (!isPrismaUniqueConflict(e)) throw e; }
    return ok({ following: true }, 201);
  }
  return fail("Route not found", 404, "NOT_FOUND");
}

export async function availability({ request, segments }: Params) {
  const url = new URL(request.url);
  if (segments[0] === "slots" && request.method === "GET") {
    const vendorId = url.searchParams.get("vendorId"); const serviceId = url.searchParams.get("serviceId"); const date = url.searchParams.get("date");
    if (!vendorId || !serviceId || !date) return fail("vendorId, serviceId, date are required", 422, "VALIDATION_ERROR");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Invalid date", 422, "VALIDATION_ERROR"); const [year, month, dayNumber] = date.split("-").map(Number); const day = new Date(Date.UTC(year!, month! - 1, dayNumber!)); if (day.toISOString().slice(0, 10) !== date) return fail("Invalid date", 422, "VALIDATION_ERROR");
    const service = await prisma.service.findFirst({ where: { id: serviceId, vendorId, isActive: true }, include: { vendor: { include: { hours: true, exceptions: { where: { date: day } } } } } }); if (!service || !service.vendor.isActive) return fail("Service not found", 404, "NOT_FOUND");
    const dayEnd = new Date(day); dayEnd.setUTCDate(dayEnd.getUTCDate() + 1); const hours = service.vendor.hours.find((h) => h.dayOfWeek === day.getUTCDay()); const exception = service.vendor.exceptions[0];
    const open = exception ? (exception.isClosed ? null : exception.openTime) : (hours && !hours.isClosed ? hours.openTime : null); const close = exception ? exception.closeTime : hours?.closeTime;
    if (!open || !close) return ok({ slots: [] });
    const [oh, om] = open.split(":").map(Number); const [ch, cm] = close.split(":").map(Number); const timezone = service.vendor.timezone; const opening = dateTimeAtZoneToUtc(year!, month!, dayNumber!, oh!, om!, timezone); const closing = dateTimeAtZoneToUtc(year!, month!, dayNumber!, ch!, cm!, timezone); const utcDayStart = dateTimeAtZoneToUtc(year!, month!, dayNumber!, 0, 0, timezone); const utcDayEnd = dateTimeAtZoneToUtc(year!, month!, dayNumber! + 1, 0, 0, timezone);
    const duration = (service.preparationTimeMinutes + service.durationMinutes + service.cleanupTimeMinutes) * 60000; const step = Math.max(15, Math.min(service.durationMinutes, 60)) * 60000;
    const bookings = await prisma.booking.findMany({ where: { vendorId, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] }, startAt: { lt: utcDayEnd }, endAt: { gt: utcDayStart } }, select: { staffId: true, startAt: true, endAt: true } });
    const holds = await prisma.bookingHold.findMany({ where: { vendorId, expiresAt: { gt: new Date() }, startAt: { lt: utcDayEnd }, endAt: { gt: utcDayStart } }, select: { staffId: true, startAt: true, endAt: true } });
    const slots: { startAt: string; endAt: string; staffId: string | null }[] = [];
    for (let start = opening.getTime(); start + duration <= closing.getTime(); start += step) {
      const end = start + duration; if (start < Date.now()) continue;
      const blocked = [...bookings, ...holds].some((x) => x.startAt.getTime() < end && start < x.endAt.getTime());
      if (!blocked) slots.push({ startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString(), staffId: null });
    }
    return ok({ slots });
  }
  const auth = await requireUser(request); if ("response" in auth) return auth.response;
  if (segments[0] === "exceptions" && segments[1] && request.method === "DELETE") { const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404); const result = await prisma.availabilityException.deleteMany({ where: { id: segments[1], vendorId: vendor.id } }); return result.count ? ok({ deleted: true }) : fail("Availability exception not found", 404); }
  const ownerMode = segments[0] === "owner"; if (ownerMode) segments = segments.slice(1);
  if (ownerMode && !segments.length && request.method === "PUT") {
    const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404, "NOT_FOUND");
    const hours = z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6), openTime: z.string().regex(/^\d{2}:\d{2}$/), closeTime: z.string().regex(/^\d{2}:\d{2}$/), breakStart: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(), breakEnd: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(), isClosed: z.boolean().default(false) })).length(7).parse(await body(request));
    await prisma.$transaction(async (tx) => { await tx.businessHour.deleteMany({ where: { vendorId: vendor.id } }); await tx.businessHour.createMany({ data: hours.map((h) => ({ ...h, vendorId: vendor.id })) }); }); return ok({ hours });
  }
  if (ownerMode && segments[0] === "exceptions" && request.method === "POST") {
    const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404, "NOT_FOUND"); const input = z.object({ date: z.iso.date(), openTime: z.string().regex(/^\d{2}:\d{2}$/).optional(), closeTime: z.string().regex(/^\d{2}:\d{2}$/).optional(), isClosed: z.boolean().default(true), reason: z.string().max(300).optional() }).parse(await body(request));
    const exceptionDate = new Date(`${input.date}T00:00:00Z`);
    const exceptionData = { openTime: input.openTime ?? null, closeTime: input.closeTime ?? null, isClosed: input.isClosed, reason: input.reason ?? null };
    return ok(await prisma.availabilityException.upsert({ where: { vendorId_date: { vendorId: vendor.id, date: exceptionDate } }, create: { ...exceptionData, date: exceptionDate, vendorId: vendor.id }, update: exceptionData }), 201);
  }
  if (ownerMode && !segments.length && request.method === "GET") { const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id }, include: { hours: true, exceptions: { where: { date: { gte: new Date() } }, orderBy: { date: "asc" }, take: 100 } } }); return vendor ? ok({ hours: vendor.hours, exceptions: vendor.exceptions }) : fail("Vendor not found", 404); }
  return fail("Route not found", 404, "NOT_FOUND");
}

export async function bookings({ request, segments }: Params) {
  const url = new URL(request.url);
  if (segments[0] === "availability" && request.method === "GET") return availability({ request, segments: ["slots"] });
  if (segments[0] === "hold" && request.method === "POST") return bookings({ request, segments: ["holds"] });
  if (segments[0] === "vendor") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Vendor not found", 404);
    const requestedVendorId = segments[1]; if (requestedVendorId && requestedVendorId !== vendor.id) return fail("Forbidden", 403);
    if (request.method === "GET") { const { take, cursor } = cursorPage(url); const rows = await prisma.booking.findMany({ where: { vendorId: vendor.id }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { startAt: "desc" }, include: { customer: { select: { username: true, name: true, image: true } }, service: true, location: true, payments: true, staff: { select: { id: true, name: true } } } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta); }
    const bookingId = segments[2] ?? (requestedVendorId ? undefined : segments[1]);
    if (bookingId && request.method === "PATCH") { const booking = await prisma.booking.findFirst({ where: { id: bookingId, vendorId: vendor.id } }); if (!booking) return fail("Booking not found", 404); const input = z.object({ status: z.enum(["REJECTED","COMPLETED","NO_SHOW"]), cancellationReason: z.string().max(1000).optional() }).parse(await body(request)); if (input.status === "COMPLETED" && booking.status !== "CONFIRMED") return fail("Only confirmed bookings can be completed", 409); return ok(await prisma.booking.update({ where: { id: booking.id }, data: { status: input.status, ...(input.status === "COMPLETED" ? { completedAt: new Date() } : {}), cancellationReason: input.cancellationReason } })); }
    return fail("Route not found", 404);
  }
  if (segments[0] === "holds" && request.method === "POST") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response;
    const input = z.object({ serviceId: z.string(), locationId: z.string().optional(), staffId: z.string().optional(), startAt: z.coerce.date() }).parse(await body(request)); const service = await prisma.service.findFirst({ where: { id: input.serviceId, isActive: true, vendor: { isActive: true, verificationStatus: "APPROVED" } }, include: { vendor: { select: { timezone: true } } } }); if (!service) return fail("Service not found", 404);
    const duration = service.durationMinutes + service.preparationTimeMinutes + service.cleanupTimeMinutes; const endAt = new Date(input.startAt.getTime() + duration * 60000); if (input.startAt <= new Date()) return fail("Appointment must be in the future", 422, "INVALID_SLOT");
    if (input.staffId && !(await prisma.vendorStaff.count({ where: { id: input.staffId, vendorId: service.vendorId, isActive: true } }))) return fail("Staff member not found", 404);
    if (input.locationId && !(await prisma.vendorLocation.count({ where: { id: input.locationId, vendorId: service.vendorId, isActive: true } }))) return fail("Location not found for this vendor", 404);
    const timezone = service.vendor.timezone; const localStart = partsAtZone(input.startAt, timezone); const day = new Date(Date.UTC(localStart.year, localStart.month - 1, localStart.day)); const dayOfWeek = day.getUTCDay();
    const [hours, exception, staffHours] = await Promise.all([
      prisma.businessHour.findUnique({ where: { vendorId_dayOfWeek: { vendorId: service.vendorId, dayOfWeek } } }),
      prisma.availabilityException.findUnique({ where: { vendorId_date: { vendorId: service.vendorId, date: day } } }),
      input.staffId ? prisma.staffHour.findUnique({ where: { staffId_dayOfWeek: { staffId: input.staffId, dayOfWeek } } }) : Promise.resolve(null),
    ]);
    const openTime = exception ? (exception.isClosed ? null : exception.openTime) : hours && !hours.isClosed ? hours.openTime : null;
    const closeTime = exception ? exception.closeTime : hours?.closeTime;
    if (!openTime || !closeTime || staffHours?.isClosed) return fail("The vendor is not available at that time", 409, "SLOT_UNAVAILABLE");
    const localEnd = partsAtZone(new Date(input.startAt.getTime() + duration * 60000), timezone);
    const effectiveOpen = staffHours && !staffHours.isClosed ? staffHours.openTime : openTime;
    const effectiveClose = staffHours && !staffHours.isClosed ? staffHours.closeTime : closeTime;
    if (localStart.hour * 60 + localStart.minute < timeMinutes(effectiveOpen) || localEnd.hour * 60 + localEnd.minute > timeMinutes(effectiveClose) || localEnd.year !== localStart.year || localEnd.month !== localStart.month || localEnd.day !== localStart.day) return fail("The requested slot is outside working hours", 409, "SLOT_UNAVAILABLE");
    const now = new Date();
    try {
      const hold = await prisma.$transaction(async (tx) => {
        await tx.bookingHold.deleteMany({ where: { expiresAt: { lte: now } } });
        const staffScope = input.staffId ? { OR: [{ staffId: null }, { staffId: input.staffId }] } : {};
        const conflict = await tx.booking.findFirst({ where: { vendorId: service.vendorId, status: { in: ["PENDING_PAYMENT","CONFIRMED"] }, startAt: { lt: endAt }, endAt: { gt: input.startAt }, ...staffScope } });
        const held = await tx.bookingHold.findFirst({ where: { vendorId: service.vendorId, expiresAt: { gt: now }, startAt: { lt: endAt }, endAt: { gt: input.startAt }, ...staffScope } });
        if (conflict || held) throw new Error("SLOT_UNAVAILABLE");
        return tx.bookingHold.create({ data: { userId: auth.user.id, vendorId: service.vendorId, serviceId: service.id, staffId: input.staffId, locationId: input.locationId, startAt: input.startAt, endAt, expiresAt: new Date(now.getTime() + 5 * 60000) } });
      }, { isolationLevel: "Serializable" });
      return ok(hold, 201);
    } catch (e) { if (e instanceof Error && e.message === "SLOT_UNAVAILABLE") return fail("This appointment time is no longer available", 409, "SLOT_UNAVAILABLE"); throw e; }
  }
  if (!segments.length && request.method === "POST") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; const input = createBookingSchema.parse(await body(request)); const hold = await prisma.bookingHold.findFirst({ where: { token: input.holdToken, userId: auth.user.id, expiresAt: { gt: new Date() } } }); if (!hold || hold.serviceId !== input.serviceId || hold.startAt.getTime() !== input.startAt.getTime()) return fail("Booking hold is missing or expired", 409, "HOLD_EXPIRED");
    const service = await prisma.service.findUnique({ where: { id: hold.serviceId } }); if (!service || !service.isActive || service.vendorId !== hold.vendorId) return fail("Service no longer available", 409, "SERVICE_UNAVAILABLE"); const amounts = calculateDeposit(service.price, service.depositPercentage);
    const booking = await prisma.$transaction(async (tx) => { await tx.bookingHold.delete({ where: { id: hold.id } }); const created = await tx.booking.create({ data: { customerId: auth.user.id, vendorId: service.vendorId, serviceId: service.id, locationId: hold.locationId, staffId: hold.staffId, startAt: hold.startAt, endAt: hold.endAt, timezone: input.timezone, price: service.price, ...amounts, status: amounts.depositAmount === 0 ? "CONFIRMED" : "PENDING_PAYMENT", currency: service.currency, customerNote: input.customerNote }, include: { service: true, vendor: { select: { userId: true, businessName: true } } } }); await tx.notification.create({ data: { userId: created.vendor.userId, type: "BOOKING", title: "New booking request", body: `A customer booked ${created.service.name}.`, data: { bookingId: created.id } } }); return created; });
    return ok(booking, 201);
  }
  if (!segments.length && request.method === "GET") {
    const auth = await requireUser(request); if ("response" in auth) return auth.response; const { take, cursor } = cursorPage(url); const rows = await prisma.booking.findMany({ where: { customerId: auth.user.id }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { startAt: "desc" }, include: { service: true, vendor: { select: { id: true, slug: true, businessName: true, profileImage: true } }, location: true, payments: true, review: true } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta);
  }
  const id = segments[0]; if (id && request.method === "GET") { const auth = await requireUser(request); if ("response" in auth) return auth.response; const b = await prisma.booking.findFirst({ where: { id, OR: [{ customerId: auth.user.id }, { vendor: { userId: auth.user.id } }] }, include: { service: true, vendor: true, customer: { select: { id: true, name: true, username: true } }, location: true, staff: true, payments: true, review: true } }); return b ? ok(b) : fail("Booking not found", 404); }
  if (id && segments[1] === "complete" && request.method === "PATCH") { const auth = await requireUser(request); if ("response" in auth) return auth.response; const vendor = await prisma.vendor.findUnique({ where: { userId: auth.user.id } }); if (!vendor) return fail("Forbidden", 403); const booking = await prisma.booking.findFirst({ where: { id, vendorId: vendor.id, status: "CONFIRMED" } }); if (!booking) return fail("Confirmed booking not found", 404); return ok(await prisma.booking.update({ where: { id }, data: { status: "COMPLETED", completedAt: new Date() } })); }
  if (id && request.method === "PATCH") { const auth = await requireUser(request); if ("response" in auth) return auth.response; const b = await prisma.booking.findFirst({ where: { id, customerId: auth.user.id } }); if (!b) return fail("Booking not found", 404); if (!["PENDING_PAYMENT","CONFIRMED"].includes(b.status)) return fail("Booking cannot be cancelled", 409); const input = z.object({ cancellationReason: z.string().max(1000).optional() }).parse(await body(request)); return ok(await prisma.booking.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancellationReason: input.cancellationReason } })); }
  return fail("Route not found", 404);
}

export async function payments({ request, segments }: Params) {
  if (segments[0] === "webhook" && request.method === "POST") {
    const { verifyWebhookSignature } = await import("@/lib/paystack");
    const raw = await request.text(); const signature = request.headers.get("x-paystack-signature") ?? request.headers.get("paystack-signature");
    if (!verifyWebhookSignature(raw, signature)) return fail("Invalid webhook signature", 401, "INVALID_SIGNATURE");
    const event = JSON.parse(raw) as { event?: string; data?: { reference?: string; amount?: number; currency?: string; id?: number; status?: string; paid_at?: string } };
    const ref = event.data?.reference;
    if (!event.event || !ref) return fail("Invalid webhook payload", 422, "INVALID_WEBHOOK");
    const eventId = `${event.event}:${ref}:${event.data?.id ?? "unknown"}`;
    try {
      await prisma.$transaction(async (tx) => {
        await tx.webhookEvent.create({ data: { provider: "PAYSTACK", eventId, event: event.event! } });
        const payment = await tx.payment.findUnique({ where: { reference: ref } });
        if (event.event === "charge.success" && payment && event.data?.amount === payment.amount && event.data.currency === payment.currency) {
          const changed = await tx.payment.updateMany({ where: { id: payment.id, status: { not: "SUCCESSFUL" } }, data: { status: "SUCCESSFUL", paidAt: event.data.paid_at ? new Date(event.data.paid_at) : new Date(), providerId: String(event.data.id ?? "") } });
          if (changed.count) {
            const booking = await tx.booking.findUnique({ where: { id: payment.bookingId }, select: { vendorId: true, customerId: true } });
            const confirmed = await tx.booking.updateMany({ where: { id: payment.bookingId, status: "PENDING_PAYMENT" }, data: { status: "CONFIRMED" } });
            if (confirmed.count && booking) {
              await tx.vendor.update({ where: { id: booking.vendorId }, data: { totalBookings: { increment: 1 } } });
              await tx.notification.create({ data: { userId: booking.customerId, type: "PAYMENT", title: "Deposit received", body: "Your booking deposit was confirmed.", data: { bookingId: payment.bookingId } } });
            }
          }
        } else if (event.event === "charge.failed" && payment && payment.status === "INITIALIZED") {
          await tx.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
        } else if (event.event === "refund.processed" && payment?.type === "REFUND" && payment.status !== "SUCCESSFUL") {
          await tx.payment.update({ where: { id: payment.id }, data: { status: "SUCCESSFUL", paidAt: new Date(), providerId: String(event.data?.id ?? payment.providerId ?? "") } });
          const original = payment.originalPaymentId ? await tx.payment.findUnique({ where: { id: payment.originalPaymentId }, select: { id: true, amount: true, platformFee: true, vendorEarnings: true, refundDeductions: true } }) : null;
          if (original) { const platformReduction = Math.round(original.platformFee * payment.amount / original.amount); await tx.payment.update({ where: { id: original.id }, data: { platformFee: { decrement: platformReduction }, vendorEarnings: { decrement: payment.amount - platformReduction }, ...(original.refundDeductions >= original.amount ? { status: "REFUNDED" as const } : {}) } }); }
        } else if (event.event === "refund.failed" && payment?.type === "REFUND" && payment.status === "INITIALIZED") {
          await tx.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
          if (payment.originalPaymentId) await tx.payment.update({ where: { id: payment.originalPaymentId }, data: { refundDeductions: { decrement: payment.amount } } });
        }
        await tx.webhookEvent.update({ where: { eventId }, data: { processedAt: new Date() } });
      });
    } catch (e) { if (isPrismaUniqueConflict(e)) return ok({ received: true, duplicate: true }); throw e; }
    return ok({ received: true });
  }
  if (segments[0] === "refund" && request.method === "POST") {
    const admin = await requireAdmin(request); if ("response" in admin) return admin.response;
    const input = z.object({ paymentId: z.string(), amount: z.number().int().positive().optional(), customerNote: z.string().max(500).optional(), merchantNote: z.string().max(500).optional() }).parse(await body(request));
    const original = await prisma.payment.findUnique({ where: { id: input.paymentId } }); if (!original || original.type === "REFUND" || original.status !== "SUCCESSFUL") return fail("A successful original payment is required", 409, "PAYMENT_NOT_REFUNDABLE");
    const amount = input.amount ?? original.amount - original.refundDeductions; if (amount < 1 || amount > original.amount - original.refundDeductions) return fail("Refund amount exceeds the unrefunded payment amount", 422, "INVALID_REFUND_AMOUNT");
    const reference = paymentReference();
    const refund = await prisma.$transaction(async (tx) => {
      const reserved = await tx.payment.updateMany({ where: { id: original.id, status: "SUCCESSFUL", refundDeductions: { lte: original.amount - amount } }, data: { refundDeductions: { increment: amount } } });
      if (!reserved.count) throw new Error("REFUND_AMOUNT_RACE");
      return tx.payment.create({ data: { bookingId: original.bookingId, originalPaymentId: original.id, customerId: original.customerId, vendorId: original.vendorId, type: "REFUND", amount, currency: original.currency, reference, metadata: { customerNote: input.customerNote, merchantNote: input.merchantNote } } });
    }).catch((error) => { if (error instanceof Error && error.message === "REFUND_AMOUNT_RACE") return null; throw error; });
    if (!refund) return fail("The available refund balance changed; retry with the updated balance", 409, "REFUND_AMOUNT_RACE");
    const providerRefund = await refundTransaction({ transaction: original.reference, amount, reference, customer_note: input.customerNote, merchant_note: input.merchantNote });
    if (providerRefund.status === "failed") {
      await prisma.$transaction([prisma.payment.update({ where: { id: refund.id }, data: { status: "FAILED", providerId: String(providerRefund.id) } }), prisma.payment.update({ where: { id: original.id }, data: { refundDeductions: { decrement: amount } } })]);
      return fail("Paystack could not process the refund", 502, "REFUND_FAILED");
    }
    if (providerRefund.status === "processed") await prisma.$transaction(async (tx) => { const changed = await tx.payment.updateMany({ where: { id: refund.id, status: "INITIALIZED" }, data: { status: "SUCCESSFUL", providerId: String(providerRefund.id), paidAt: new Date() } }); if (changed.count) { const platformReduction = Math.round(original.platformFee * amount / original.amount); await tx.payment.update({ where: { id: original.id }, data: { platformFee: { decrement: platformReduction }, vendorEarnings: { decrement: amount - platformReduction }, ...(original.refundDeductions + amount >= original.amount ? { status: "REFUNDED" } : {}) } }); } });
    return ok({ refundId: refund.id, reference, providerStatus: providerRefund.status, amount, currency: original.currency }, 202);
  }
  const auth = await requireUser(request); if ("response" in auth) return auth.response;
  if (segments[0] === "initialize" && request.method === "POST") {
    const input = z.object({ bookingId: z.string(), callbackUrl: z.url().optional() }).parse(await body(request)); const booking = await prisma.booking.findFirst({ where: { id: input.bookingId, customerId: auth.user.id } }); if (!booking) return fail("Booking not found", 404); if (booking.status !== "PENDING_PAYMENT") return fail("Booking is not awaiting payment", 409);
    const commissionSetting = await prisma.platformSetting.findUnique({ where: { key: "platformCommissionPercent" } }); const settingValue = commissionSetting?.value; const commissionPercentage = typeof settingValue === "number" ? settingValue : 0; if (!Number.isFinite(commissionPercentage) || commissionPercentage < 0 || commissionPercentage > 100) return fail("Platform commission setting is invalid", 500, "INVALID_PLATFORM_SETTING");
    const existing = await prisma.payment.findFirst({ where: { bookingId: booking.id, type: "DEPOSIT", status: "INITIALIZED", checkoutUrl: { not: null } }, orderBy: { createdAt: "desc" } }); if (existing) return ok({ paymentId: existing.id, reference: existing.reference, checkoutUrl: existing.checkoutUrl, amount: existing.amount, currency: existing.currency });
    const reference = paymentReference(); const remote = await initializeTransaction({ email: auth.user.email, amount: booking.depositAmount, reference, callback_url: input.callbackUrl, metadata: { bookingId: booking.id, customerId: auth.user.id } });
    const platformFee = Math.round(booking.depositAmount * commissionPercentage / 100); const payment = await prisma.payment.create({ data: { bookingId: booking.id, customerId: auth.user.id, vendorId: booking.vendorId, amount: booking.depositAmount, platformFee, vendorEarnings: booking.depositAmount - platformFee, currency: booking.currency, reference, checkoutUrl: remote.authorization_url, metadata: { accessCode: remote.access_code } } }); return ok({ paymentId: payment.id, reference, checkoutUrl: remote.authorization_url, amount: booking.depositAmount, currency: booking.currency }, 201);
  }
  if (segments[0] === "verify" && request.method === "POST") {
    const input = z.object({ reference: z.string().min(5).max(100) }).parse(await body(request)); const payment = await prisma.payment.findUnique({ where: { reference: input.reference }, include: { booking: true } }); if (!payment || payment.booking.customerId !== auth.user.id) return fail("Payment reference not found", 404, "NOT_FOUND"); const result = await verifyTransaction(input.reference);
    if (result.reference !== payment.reference || result.amount !== payment.amount || result.currency !== payment.currency) return fail("Payment verification details do not match", 409, "PAYMENT_MISMATCH");
    if (result.status === "success") {
      await prisma.$transaction(async (tx) => {
        const changed = await tx.payment.updateMany({ where: { id: payment.id, status: { not: "SUCCESSFUL" } }, data: { status: "SUCCESSFUL", paidAt: result.paid_at ? new Date(result.paid_at) : new Date(), providerId: String(result.id) } });
        if (changed.count) { const booking = await tx.booking.findUnique({ where: { id: payment.bookingId }, select: { vendorId: true } }); const confirmed = await tx.booking.updateMany({ where: { id: payment.bookingId, status: "PENDING_PAYMENT" }, data: { status: "CONFIRMED" } }); if (booking && confirmed.count) await tx.vendor.update({ where: { id: booking.vendorId }, data: { totalBookings: { increment: 1 } } }); }
      });
      return ok({ status: "SUCCESSFUL", bookingId: payment.bookingId });
    }
    await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } }); return ok({ status: "FAILED", bookingId: payment.bookingId });
  }
  return fail("Route not found", 404);
}

export async function reviews({ request, segments }: Params) {
  const url = new URL(request.url);
  if (request.method === "GET") { const vendorId = segments[0] ?? url.searchParams.get("vendorId"); if (!vendorId) return fail("vendorId is required", 422); const { take, cursor } = cursorPage(url); const rows = await prisma.review.findMany({ where: { vendor: { OR: [{ id: vendorId }, { slug: vendorId }] }, status: "PUBLISHED" }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { createdAt: "desc" }, include: { customer: { select: { username: true, name: true, image: true } }, booking: { select: { service: { select: { name: true } } } } } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta); }
  const auth = await requireUser(request); if ("response" in auth) return auth.response;
  if (!segments.length && request.method === "POST") { const input = z.object({ bookingId: z.string(), rating: z.number().int().min(1).max(5), comment: z.string().max(3000).optional() }).parse(await body(request)); const b = await prisma.booking.findFirst({ where: { id: input.bookingId, customerId: auth.user.id, status: "COMPLETED" } }); if (!b) return fail("A completed booking is required to review", 403, "BOOKING_REQUIRED"); const review = await prisma.$transaction(async (tx) => { const created = await tx.review.create({ data: { ...input, customerId: auth.user.id, vendorId: b.vendorId } }); const agg = await tx.review.aggregate({ where: { vendorId: b.vendorId, status: "PUBLISHED" }, _avg: { rating: true }, _count: true }); await tx.vendor.update({ where: { id: b.vendorId }, data: { averageRating: agg._avg.rating ?? 0, totalReviews: agg._count } }); return created; }); return ok(review, 201); }
  if (segments[0] && request.method === "PATCH") { const review = await prisma.review.findFirst({ where: { id: segments[0], customerId: auth.user.id } }); if (!review) return fail("Review not found", 404); const input = z.object({ rating: z.number().int().min(1).max(5).optional(), comment: z.string().max(3000).nullable().optional() }).parse(await body(request)); const updated = await prisma.review.update({ where: { id: review.id }, data: input }); const aggregate = await prisma.review.aggregate({ where: { vendorId: review.vendorId, status: "PUBLISHED" }, _avg: { rating: true }, _count: true }); await prisma.vendor.update({ where: { id: review.vendorId }, data: { averageRating: aggregate._avg.rating ?? 0, totalReviews: aggregate._count } }); return ok(updated); }
  return fail("Route not found", 404);
}

export async function feed({ request }: Params) { return posts({ request, segments: [] }); }

export async function conversations({ request, segments }: Params) {
  const auth = await requireUser(request); if ("response" in auth) return auth.response; const url = new URL(request.url);
  if (!segments.length && request.method === "GET") { const { take, cursor } = cursorPage(url); const rows = await prisma.conversation.findMany({ where: { participants: { some: { userId: auth.user.id } } }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { updatedAt: "desc" }, include: { participants: { include: { user: { select: { id: true, name: true, username: true, image: true } } } }, messages: { take: 1, orderBy: { createdAt: "desc" } } } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta); }
  if (!segments.length && request.method === "POST") { const input = z.object({ userId: z.string(), message: z.string().trim().min(1).max(4000) }).parse(await body(request)); if (input.userId === auth.user.id) return fail("Cannot message yourself", 400); const other = await prisma.user.findFirst({ where: { id: input.userId, isActive: true } }); if (!other) return fail("User not found", 404); const found = await prisma.conversation.findFirst({ where: { AND: [{ participants: { some: { userId: auth.user.id } } }, { participants: { some: { userId: input.userId } } }, { participants: { every: { userId: { in: [auth.user.id, input.userId] } } } }] } }); const c = found ?? await prisma.conversation.create({ data: { participants: { create: [{ userId: auth.user.id }, { userId: input.userId }] } } }); const message = await prisma.message.create({ data: { conversationId: c.id, senderId: auth.user.id, content: input.message } }); return ok({ conversationId: c.id, message }, found ? 200 : 201); }
  const id = segments[0]; if (!id) return fail("Route not found", 404); const member = await prisma.conversationParticipant.count({ where: { conversationId: id, userId: auth.user.id } }); if (!member) return fail("Conversation not found", 404);
  if (segments[1] === "messages" && request.method === "GET") { const { take, cursor } = cursorPage(url); const rows = await prisma.message.findMany({ where: { conversationId: id }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { createdAt: "desc" }, include: { sender: { select: { id: true, name: true, username: true, image: true } } } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta); }
  if (segments[1] === "messages" && request.method === "POST") { const input = z.object({ content: z.string().trim().min(1).max(4000), type: z.enum(["TEXT","IMAGE","VIDEO"]).default("TEXT"), attachmentUrl: uploadedMediaUrl.optional() }).parse(await body(request)); const m = await prisma.$transaction(async (tx) => { const msg = await tx.message.create({ data: { ...input, conversationId: id, senderId: auth.user.id } }); await tx.conversation.update({ where: { id }, data: { updatedAt: new Date() } }); const recipients = await tx.conversationParticipant.findMany({ where: { conversationId: id, userId: { not: auth.user.id } } }); if (recipients.length) await tx.notification.createMany({ data: recipients.map((r) => ({ userId: r.userId, type: "MESSAGE" as const, title: "New message", body: "You received a message on Blook", data: { conversationId: id } })) }); return msg; }); return ok(m, 201); }
  return fail("Route not found", 404);
}

export async function notifications({ request, segments }: Params) {
  const auth = await requireUser(request); if ("response" in auth) return auth.response; const url = new URL(request.url);
  if (!segments.length && request.method === "GET") { const { take, cursor } = cursorPage(url); const rows = await prisma.notification.findMany({ where: { userId: auth.user.id }, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { createdAt: "desc" } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta); }
  if (segments[0] === "read-all" && request.method === "POST") { await prisma.notification.updateMany({ where: { userId: auth.user.id, readAt: null }, data: { readAt: new Date() } }); return ok({ read: true }); }
  if (segments[0] === "read-all" && request.method === "PATCH") { await prisma.notification.updateMany({ where: { userId: auth.user.id, readAt: null }, data: { readAt: new Date() } }); return ok({ read: true }); }
  if (segments[0] && request.method === "PATCH") { const id = segments[0] === "read" ? segments[1] : segments[0]; if (!id) return fail("Notification id is required", 422); const n = await prisma.notification.updateMany({ where: { id, userId: auth.user.id }, data: { readAt: new Date() } }); return n.count ? ok({ read: true }) : fail("Notification not found", 404); }
  return fail("Route not found", 404);
}

export async function admin({ request, segments }: Params) {
  const auth = await requireAdmin(request); if ("response" in auth) return auth.response; const url = new URL(request.url);
  if (segments[0] === "vendors" && request.method === "GET") { const { take, cursor } = cursorPage(url); const rows = await prisma.vendor.findMany({ where: url.searchParams.get("status") ? { verificationStatus: url.searchParams.get("status") as never } : {}, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { createdAt: "desc" }, include: { user: { select: { email: true, name: true } } } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta); }
  if (segments[0] === "vendors" && segments[1] && request.method === "PATCH") { const input = z.object({ verificationStatus: z.enum(["PENDING","APPROVED","REJECTED"]).optional(), isActive: z.boolean().optional() }).parse(await body(request)); return ok(await prisma.vendor.update({ where: { id: segments[1] }, data: input })); }
  if (segments[0] === "reports" && request.method === "GET") { const { take, cursor } = cursorPage(url); const rows = await prisma.report.findMany({ where: url.searchParams.get("status") ? { status: url.searchParams.get("status") as never } : {}, take: take + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { createdAt: "desc" }, include: { reporter: { select: { id: true, name: true, username: true } } } }); const page = pageResult(rows, take); return ok(page.data, 200, page.meta); }
  if (segments[0] === "reports" && segments[1] && request.method === "PATCH") { const input = z.object({ status: z.enum(["OPEN","REVIEWING","RESOLVED","DISMISSED"]) }).parse(await body(request)); return ok(await prisma.report.update({ where: { id: segments[1] }, data: input })); }
  if (segments[0] === "settings" && request.method === "GET") return ok(await prisma.platformSetting.findMany());
  if (segments[0] === "settings" && request.method === "PUT") { const input = z.object({ key: z.string().min(2).max(100), value: z.unknown() }).parse(await body(request)); return ok(await prisma.platformSetting.upsert({ where: { key: input.key }, create: { key: input.key, value: input.value as Prisma.InputJsonValue }, update: { value: input.value as Prisma.InputJsonValue } })); }
  if (segments[0] === "analytics" && request.method === "GET") { const [users, vendors, bookings, revenue] = await Promise.all([prisma.user.count(), prisma.vendor.count(), prisma.booking.count(), prisma.payment.aggregate({ where: { status: { in: ["SUCCESSFUL", "REFUNDED"] }, type: { not: "REFUND" } }, _sum: { amount: true, platformFee: true, vendorEarnings: true, transactionFee: true } })]); return ok({ users, vendors, bookings, grossRevenueKobo: revenue._sum.amount ?? 0, platformEarningsKobo: (revenue._sum.platformFee ?? 0) - (revenue._sum.transactionFee ?? 0), vendorEarningsKobo: revenue._sum.vendorEarnings ?? 0 }); }
  return fail("Route not found", 404);
}

export async function reports({ request }: Params) { const auth = await requireUser(request); if ("response" in auth) return auth.response; if (request.method !== "POST") return fail("Route not found", 404); const input = z.object({ targetType: z.enum(["POST","VENDOR","USER","COMMENT"]), targetId: z.string().min(1), reason: z.string().min(3).max(200), details: z.string().max(2000).optional() }).parse(await body(request)); return ok(await prisma.report.create({ data: { ...input, reporterId: auth.user.id } }), 201); }

export async function uploads({ request }: Pick<Params, "request">) {
  const auth = await requireUser(request); if ("response" in auth) return auth.response;
  const input = z.object({ contentType: z.string(), size: z.number().int().positive(), purpose: z.enum(["avatar", "cover", "post", "message"]) }).parse(await body(request));
  const { createUploadUrl, StorageError } = await import("@/lib/storage");
  try {
    return ok(await createUploadUrl({ ...input, ownerId: auth.user.id }), 201);
  } catch (error) {
    if (error instanceof StorageError) return fail(error.message, error.status, error.code);
    throw error;
  }
}

export async function comments({ request, segments }: Params) {
  const auth = await requireUser(request); if ("response" in auth) return auth.response;
  const id = segments[0]; if (!id) return fail("Comment id is required", 422);
  if (segments[1] === "replies" && request.method === "POST") {
    const parent = await prisma.comment.findUnique({ where: { id } }); if (!parent) return fail("Comment not found", 404);
    const input = z.object({ content: z.string().trim().min(1).max(2000) }).parse(await body(request));
    return ok(await prisma.comment.create({ data: { ...input, postId: parent.postId, parentId: parent.id, userId: auth.user.id } }), 201);
  }
  if (request.method === "DELETE") {
    const comment = await prisma.comment.findUnique({ where: { id }, include: { post: { include: { vendor: true } } } });
    if (!comment) return fail("Comment not found", 404);
    if (comment.userId !== auth.user.id && comment.post.vendor.userId !== auth.user.id && (auth.user as { role?: string }).role !== "ADMIN") return fail("Forbidden", 403);
    await prisma.comment.delete({ where: { id } }); return ok({ deleted: true });
  }
  return fail("Route not found", 404);
}

