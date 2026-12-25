import { fail, ok } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { currentUser } from "@/lib/request";
import type { Params } from "@/modules/api";

const publicPostInclude = {
  media: { orderBy: { displayOrder: "asc" as const } },
  category: { select: { id: true, name: true, slug: true } },
  template: { select: { id: true, name: true } },
  service: { select: { id: true, name: true } },
  staff: { select: { id: true, name: true } },
  _count: { select: { likes: true, comments: true } },
};

const publicReviewInclude = {
  customer: { select: { name: true, username: true, image: true } },
  booking: { select: { service: { select: { name: true } } } },
};

export async function profiles({ request, segments }: Params) {
  if (request.method !== "GET") return fail("Route not found", 404, "NOT_FOUND");
  const kind = segments[0];
  const handle = segments[1] ? decodeURIComponent(segments[1]) : "";
  if (!handle) return fail("Profile not found", 404, "NOT_FOUND");
  const viewer = await currentUser(request);

  if (kind === "professionals") {
    const vendor = await prisma.vendor.findFirst({
      where: {
        profileType: "PROFESSIONAL",
        onboardingCompleted: true,
        isPublished: true,
        isActive: true,
        OR: [{ slug: handle }, { user: { username: handle } }],
      },
      include: {
        user: { select: { username: true } },
        primaryCategory: { select: { id: true, name: true, slug: true } },
        serviceCategories: { where: { isActive: true, kind: "SERVICE" }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, slug: true } },
        locations: { where: { isActive: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
        services: {
          where: { isActive: true },
          orderBy: { price: "asc" },
          include: { category: { select: { id: true, name: true, slug: true } } },
        },
        posts: { where: { status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: 24, include: publicPostInclude },
        hours: { orderBy: { dayOfWeek: "asc" } },
        reviews: { where: { status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: 6, include: publicReviewInclude },
        _count: { select: { follows: true, posts: true, reviews: true, bookings: true } },
      },
    });
    if (!vendor) return fail("Professional profile not found", 404, "NOT_FOUND");
    const isFollowing = viewer
      ? Boolean(await prisma.follow.findUnique({ where: { userId_vendorId: { userId: viewer.id, vendorId: vendor.id } }, select: { id: true } }))
      : false;
    await prisma.vendor.update({ where: { id: vendor.id }, data: { profileViews: { increment: 1 } } }).catch(() => undefined);
    return ok({
      kind: "PROFESSIONAL" as const,
      id: vendor.id,
      userId: vendor.userId,
      handle: vendor.user.username,
      slug: vendor.slug,
      displayName: vendor.businessName,
      bio: vendor.description,
      profileImage: vendor.profileImage,
      coverImage: vendor.coverImage,
      primaryCategory: vendor.primaryCategory,
      categories: vendor.serviceCategories,
      yearsExperience: vendor.yearsExperience,
      workArrangements: vendor.workArrangements,
      location: vendor.locations[0] ?? null,
      locations: vendor.locations,
      services: vendor.services,
      portfolio: vendor.posts,
      hours: vendor.hours,
      reviews: vendor.reviews,
      verified: vendor.verificationStatus === "APPROVED",
      averageRating: vendor.averageRating,
      totalReviews: vendor.totalReviews,
      counts: {
        followers: vendor._count.follows,
        posts: vendor._count.posts,
        reviews: vendor._count.reviews,
        bookings: vendor._count.bookings,
      },
      isFollowing,
      timezone: vendor.timezone,
    });
  }

  if (kind === "businesses") {
    const vendor = await prisma.vendor.findFirst({
      where: {
        profileType: "BUSINESS",
        onboardingCompleted: true,
        isPublished: true,
        isActive: true,
        slug: handle,
      },
      include: {
        user: { select: { username: true } },
        serviceCategories: { where: { isActive: true, kind: "SERVICE" }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, slug: true } },
        locations: { where: { isActive: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
        services: {
          where: { isActive: true },
          orderBy: { price: "asc" },
          include: { category: { select: { id: true, name: true, slug: true } }, staff: { select: { id: true, name: true } } },
        },
        staff: {
          where: { isActive: true, acceptedAt: { not: null } },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            title: true,
            profileImage: true,
            role: true,
            user: { select: { username: true, image: true } },
            services: { where: { isActive: true }, select: { id: true, name: true } },
          },
        },
        posts: { where: { status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: 30, include: publicPostInclude },
        hours: { orderBy: { dayOfWeek: "asc" } },
        reviews: { where: { status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: 6, include: publicReviewInclude },
        _count: { select: { follows: true, posts: true, reviews: true, bookings: true, staff: true } },
      },
    });
    if (!vendor) return fail("Business profile not found", 404, "NOT_FOUND");
    const isFollowing = viewer
      ? Boolean(await prisma.follow.findUnique({ where: { userId_vendorId: { userId: viewer.id, vendorId: vendor.id } }, select: { id: true } }))
      : false;
    await prisma.vendor.update({ where: { id: vendor.id }, data: { profileViews: { increment: 1 } } }).catch(() => undefined);
    return ok({
      kind: "BUSINESS" as const,
      id: vendor.id,
      userId: vendor.userId,
      handle: vendor.user.username,
      slug: vendor.slug,
      displayName: vendor.businessName,
      registeredName: vendor.registeredName,
      description: vendor.description,
      profileImage: vendor.profileImage,
      coverImage: vendor.coverImage,
      businessType: vendor.businessType,
      businessEmail: vendor.businessEmail,
      businessPhone: vendor.businessPhone,
      website: vendor.website,
      categories: vendor.serviceCategories,
      location: vendor.locations[0] ?? null,
      locations: vendor.locations,
      services: vendor.services,
      team: vendor.staff,
      portfolio: vendor.posts,
      hours: vendor.hours,
      reviews: vendor.reviews,
      verified: vendor.verificationStatus === "APPROVED",
      averageRating: vendor.averageRating,
      totalReviews: vendor.totalReviews,
      counts: {
        followers: vendor._count.follows,
        posts: vendor._count.posts,
        reviews: vendor._count.reviews,
        bookings: vendor._count.bookings,
        team: vendor._count.staff,
      },
      isFollowing,
      timezone: vendor.timezone,
    });
  }

  return fail("Profile not found", 404, "NOT_FOUND");
}
