import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required to seed the database");
const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });

const serviceCategories = [
  { name: "Braids", slug: "braids", templates: ["Knotless braids", "Box braids", "Cornrows", "Boho braids", "Passion braids", "Other"] },
  { name: "Locs", slug: "locs", templates: ["Loc retwist", "Starter locs", "Faux locs", "Loc styling", "Other"] },
  { name: "Natural Hair", slug: "natural-hair", templates: ["Natural hair styling", "Twist out", "Silk press", "Other"] },
  { name: "Wigs", slug: "wigs", templates: ["Wig installation", "Wig revamping", "Wig customisation", "Wig styling", "Other"] },
  { name: "Wig Installation", slug: "wig-installation", templates: ["Wig installation", "Wig revamping", "Wig customisation", "Wig styling", "Other"] },
  { name: "Weaving", slug: "weaving", templates: ["Sew-in weave", "Closure sew-in", "Weave styling", "Other"] },
  { name: "Haircuts", slug: "haircuts", templates: ["Haircut", "Fade", "Taper", "Haircut and beard grooming", "Other"] },
  { name: "Barbing", slug: "barbing", templates: ["Beard trimming", "Beard grooming", "Hairline touch-up", "Hair colouring", "Other"] },
  { name: "Nails", slug: "nails", templates: ["Acrylic nails", "Gel extensions", "BIAB", "Nail art", "Manicure", "Pedicure", "Nail repairs", "Other"] },
  { name: "Lashes", slug: "lashes", templates: ["Classic lashes", "Hybrid lashes", "Volume lashes", "Mega volume lashes", "Lash refill", "Lash removal", "Other"] },
  { name: "Makeup", slug: "makeup", templates: ["Bridal makeup", "Birthday makeup", "Event makeup", "Natural makeup", "Photoshoot makeup", "Other"] },
  { name: "Brows", slug: "brows", templates: ["Brow shaping", "Brow tinting", "Brow lamination", "Brow grooming", "Other"] },
  { name: "Skincare", slug: "skincare", templates: ["Facial", "Skin consultation", "Acne treatment", "Body treatment", "Other"] },
  { name: "Hair Treatments", slug: "hair-treatments", templates: ["Hair washing", "Hair treatment", "Deep conditioning", "Scalp treatment", "Hair steaming", "Other"] },
  { name: "Hair Colouring", slug: "hair-colouring", templates: ["Colour and highlights", "Root touch-up", "Blonde service", "Other"] },
  { name: "Other Beauty Services", slug: "other-beauty-services", templates: ["Other"] },
] as const;

const professionalCategories = [
  { name: "Hairstylist", slug: "hairstylist", allowed: ["braids", "locs", "natural-hair", "wigs", "weaving", "hair-treatments", "hair-colouring"] },
  { name: "Barber", slug: "barber", allowed: ["haircuts", "barbing", "hair-colouring"] },
  { name: "Nail technician", slug: "nail-technician", allowed: ["nails"] },
  { name: "Lash technician", slug: "lash-technician", allowed: ["lashes"] },
  { name: "Makeup artist", slug: "makeup-artist", allowed: ["makeup"] },
  { name: "Brow artist", slug: "brow-artist", allowed: ["brows"] },
  { name: "Wig installer", slug: "wig-installer", allowed: ["wigs", "wig-installation"] },
  { name: "Other", slug: "other-professional", allowed: [] },
] as const;

const demoVendors = [
  { username: "dev_amara", name: "Amara Demo", email: "amara@example.invalid", businessName: "Amara Braids Studio", slug: "amara-braids-demo", city: "Lagos", state: "Lagos", type: "INDEPENDENT_STYLIST" as const, service: "Boho Knotless Braids", category: "braids", price: 8500000, duration: 240, image: "https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=900" },
  { username: "dev_tunde", name: "Tunde Demo", email: "tunde@example.invalid", businessName: "Lekki Fresh Cuts", slug: "lekki-fresh-cuts-demo", city: "Lekki", state: "Lagos", type: "BARBERSHOP" as const, service: "Low Taper Fade", category: "haircuts", price: 1500000, duration: 45, image: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=900" },
  { username: "dev_ada", name: "Ada Demo", email: "ada@example.invalid", businessName: "Yaba Nail Room", slug: "yaba-nail-room-demo", city: "Yaba", state: "Lagos", type: "NAIL_STUDIO" as const, service: "Acrylic Nail Set", category: "nails", price: 2400000, duration: 120, image: "https://images.unsplash.com/photo-1604654894610-df63bc536371?w=900" },
  { username: "dev_ife", name: "Ife Demo", email: "ife@example.invalid", businessName: "Ikeja Lash Loft", slug: "ikeja-lash-loft-demo", city: "Ikeja", state: "Lagos", type: "LASH_STUDIO" as const, service: "Soft Volume Lashes", category: "lashes", price: 2600000, duration: 120, image: "https://images.unsplash.com/photo-1583001931096-959e9a1a6223?w=900" },
  { username: "dev_zara", name: "Zara Demo", email: "zara@example.invalid", businessName: "Zara Beauty Room", slug: "zara-beauty-room-demo", city: "Victoria Island", state: "Lagos", type: "MAKEUP_STUDIO" as const, service: "Soft Glam Makeup", category: "makeup", price: 4500000, duration: 90, image: "https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=900" },
];

async function seedCatalogue() {
  const categoryIds = new Map<string, string>();
  for (let i = 0; i < serviceCategories.length; i++) {
    const entry = serviceCategories[i]!;
    const category = await prisma.category.upsert({
      where: { slug: entry.slug },
      create: { name: entry.name, slug: entry.slug, kind: "SERVICE", sortOrder: i },
      update: { name: entry.name, kind: "SERVICE", sortOrder: i, isActive: true },
    });
    categoryIds.set(entry.slug, category.id);
    for (let j = 0; j < entry.templates.length; j++) {
      await prisma.serviceTemplate.upsert({
        where: { categoryId_name: { categoryId: category.id, name: entry.templates[j]! } },
        create: { categoryId: category.id, name: entry.templates[j]!, sortOrder: j },
        update: { sortOrder: j, isActive: true },
      });
    }
  }
  for (let i = 0; i < professionalCategories.length; i++) {
    const entry = professionalCategories[i]!;
    await prisma.category.upsert({
      where: { slug: entry.slug },
      create: { name: entry.name, slug: entry.slug, kind: "PROFESSIONAL", allowedCategorySlugs: [...entry.allowed], sortOrder: i },
      update: { name: entry.name, kind: "PROFESSIONAL", allowedCategorySlugs: [...entry.allowed], sortOrder: i, isActive: true },
    });
  }
  await prisma.subscriptionPlan.upsert({
    where: { slug: "free" },
    create: { slug: "free", name: "Free launch plan", description: "Blook launch access with no limits while subscriptions are not enabled." },
    update: { name: "Free launch plan", isActive: true },
  });
  return categoryIds;
}

async function main() {
  const categoryIds = await seedCatalogue();
  for (const [index, demo] of demoVendors.entries()) {
    const user = await prisma.user.upsert({ where: { email: demo.email }, create: { username: demo.username, name: demo.name, email: demo.email, isVerified: false, emailVerified: false, role: "VENDOR", image: demo.image, onboardingStatus: "COMPLETED", onboardingCompletedAt: new Date() }, update: { username: demo.username, name: demo.name, role: "VENDOR" } });
    const vendor = await prisma.vendor.upsert({ where: { userId: user.id }, create: { userId: user.id, businessName: demo.businessName, slug: demo.slug, businessType: demo.type, profileType: "BUSINESS", description: `Development demo profile for ${demo.businessName}. Replace with real business details.`, verificationStatus: "APPROVED", isPublished: true, onboardingCompleted: true, profileImage: demo.image }, update: { businessName: demo.businessName, isActive: true, isPublished: true, onboardingCompleted: true } });
    const location = await prisma.vendorLocation.upsert({ where: { id: `seed-location-${index}` }, create: { id: `seed-location-${index}`, vendorId: vendor.id, name: `${demo.city} studio`, address: `Demo address, ${demo.city}`, city: demo.city, state: demo.state, isPrimary: true }, update: { vendorId: vendor.id, name: `${demo.city} studio`, city: demo.city } });
    const catId = categoryIds.get(demo.category)!;
    const service = await prisma.service.upsert({ where: { id: `seed-service-${index}` }, create: { id: `seed-service-${index}`, vendorId: vendor.id, categoryId: catId, name: demo.service, description: "Development sample service. Pricing is stored in kobo.", price: demo.price, durationMinutes: demo.duration, depositPercentage: 10, image: demo.image }, update: { vendorId: vendor.id, categoryId: catId, name: demo.service, price: demo.price, isActive: true } });
    for (let day = 1; day <= 6; day++) await prisma.businessHour.upsert({ where: { vendorId_dayOfWeek: { vendorId: vendor.id, dayOfWeek: day } }, create: { vendorId: vendor.id, dayOfWeek: day, openTime: "09:00", closeTime: "18:00" }, update: { openTime: "09:00", closeTime: "18:00", isClosed: false } });
    const postId = `seed-post-${index}`; const post = await prisma.post.upsert({ where: { id: postId }, create: { id: postId, vendorId: vendor.id, serviceId: service.id, categoryId: catId, locationId: location.id, caption: `${demo.service} — development example portfolio`, status: "PUBLISHED" }, update: { status: "PUBLISHED", caption: `${demo.service} — development example portfolio` } });
    const existingMedia = await prisma.postMedia.findFirst({ where: { postId: post.id } }); if (!existingMedia) await prisma.postMedia.create({ data: { postId: post.id, mediaUrl: demo.image, mediaType: "IMAGE", displayOrder: 0, width: 900, height: 1200 } });
  }
  const customer = await prisma.user.upsert({ where: { email: "customer@example.invalid" }, create: { username: "dev_customer", name: "Demo Customer", email: "customer@example.invalid", isVerified: false }, update: { username: "dev_customer", name: "Demo Customer" } });
  const firstVendor = await prisma.vendor.findUniqueOrThrow({ where: { slug: demoVendors[0]!.slug } });
  await prisma.follow.upsert({ where: { userId_vendorId: { userId: customer.id, vendorId: firstVendor.id } }, create: { userId: customer.id, vendorId: firstVendor.id }, update: {} });
  const firstPost = await prisma.post.findUniqueOrThrow({ where: { id: "seed-post-0" } });
  await prisma.postLike.upsert({ where: { postId_userId: { postId: firstPost.id, userId: customer.id } }, create: { postId: firstPost.id, userId: customer.id }, update: {} });
  await prisma.comment.upsert({ where: { id: "seed-comment-0" }, create: { id: "seed-comment-0", postId: firstPost.id, userId: customer.id, content: "Beautiful work! (development sample)" }, update: { content: "Beautiful work! (development sample)" } });
  const sampleService = await prisma.service.findUniqueOrThrow({ where: { id: "seed-service-0" } });
  const startAt = new Date(Date.now() - 10 * 86_400_000); const endAt = new Date(startAt.getTime() + sampleService.durationMinutes * 60_000);
  await prisma.booking.upsert({ where: { id: "seed-completed-booking" }, create: { id: "seed-completed-booking", customerId: customer.id, vendorId: firstVendor.id, serviceId: sampleService.id, startAt, endAt, status: "COMPLETED", price: sampleService.price, depositAmount: Math.round(sampleService.price * sampleService.depositPercentage / 100), balanceAmount: sampleService.price - Math.round(sampleService.price * sampleService.depositPercentage / 100), currency: "NGN", completedAt: endAt }, update: { status: "COMPLETED" } });
  await prisma.review.upsert({ where: { bookingId: "seed-completed-booking" }, create: { bookingId: "seed-completed-booking", customerId: customer.id, vendorId: firstVendor.id, rating: 5, comment: "A lovely development example review.", status: "PUBLISHED" }, update: { rating: 5, comment: "A lovely development example review." } });
  const rating = await prisma.review.aggregate({ where: { vendorId: firstVendor.id, status: "PUBLISHED" }, _avg: { rating: true }, _count: true });
  await prisma.vendor.update({ where: { id: firstVendor.id }, data: { averageRating: rating._avg.rating ?? 0, totalReviews: rating._count } });
  console.info("Seeded Blook categories, service templates, plans, and demo profiles. Demo users have no login credentials and are not verified.");
}
main().finally(() => prisma.$disconnect());
