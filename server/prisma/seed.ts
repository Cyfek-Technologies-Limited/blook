import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required to seed the database");
const prisma = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });
const categories = [
  ["Braids", "braids", ["Knotless Braids", "Cornrows", "Box Braids"]], ["Wigs", "wigs", ["Wig Installation", "Frontal Installation"]],
  ["Natural Hair", "natural-hair", ["Locs", "Twists"]], ["Haircuts", "haircuts", ["Fades", "Women’s Haircuts"]],
  ["Nails", "nails", ["Acrylic Nails", "Gel Nails", "Nail Art"]], ["Lashes", "lashes", ["Classic Lashes", "Volume Lashes"]],
  ["Makeup", "makeup", ["Bridal Makeup", "Soft Glam"]], ["Brows", "brows", ["Brow Shaping"]],
  ["Hair Treatments", "hair-treatments", ["Deep Conditioning"]], ["Hair Colouring", "hair-colouring", ["Colour and Highlights"]], ["Other Beauty Services", "other-beauty-services", []],
] as const;
const demoVendors = [
  { username: "dev_amara", name: "Amara Demo", email: "amara@example.invalid", businessName: "Amara Braids Studio", slug: "amara-braids-demo", city: "Lagos", state: "Lagos", type: "INDEPENDENT_STYLIST" as const, service: "Boho Knotless Braids", category: "braids", price: 8500000, duration: 240, image: "https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=900" },
  { username: "dev_tunde", name: "Tunde Demo", email: "tunde@example.invalid", businessName: "Lekki Fresh Cuts", slug: "lekki-fresh-cuts-demo", city: "Lekki", state: "Lagos", type: "BARBERSHOP" as const, service: "Low Taper Fade", category: "haircuts", price: 1500000, duration: 45, image: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=900" },
  { username: "dev_ada", name: "Ada Demo", email: "ada@example.invalid", businessName: "Yaba Nail Room", slug: "yaba-nail-room-demo", city: "Yaba", state: "Lagos", type: "NAIL_STUDIO" as const, service: "Acrylic Nail Set", category: "nails", price: 2400000, duration: 120, image: "https://images.unsplash.com/photo-1604654894610-df63bc536371?w=900" },
  { username: "dev_ife", name: "Ife Demo", email: "ife@example.invalid", businessName: "Ikeja Lash Loft", slug: "ikeja-lash-loft-demo", city: "Ikeja", state: "Lagos", type: "LASH_STUDIO" as const, service: "Soft Volume Lashes", category: "lashes", price: 2600000, duration: 120, image: "https://images.unsplash.com/photo-1583001931096-959e9a1a6223?w=900" },
  { username: "dev_zara", name: "Zara Demo", email: "zara@example.invalid", businessName: "Zara Beauty Room", slug: "zara-beauty-room-demo", city: "Victoria Island", state: "Lagos", type: "MAKEUP_STUDIO" as const, service: "Soft Glam Makeup", category: "makeup", price: 4500000, duration: 90, image: "https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=900" },
];

async function main() {
  const categoryIds = new Map<string, string>();
  for (let i = 0; i < categories.length; i++) {
    const [name, slug, children] = categories[i]!;
    const parent = await prisma.category.upsert({ where: { slug }, create: { name, slug, sortOrder: i }, update: { name, sortOrder: i, isActive: true } }); categoryIds.set(slug, parent.id);
    for (let j = 0; j < children.length; j++) { const childSlug = `${slug}-${children[j]!.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`; const child = await prisma.category.upsert({ where: { slug: childSlug }, create: { name: children[j]!, slug: childSlug, parentId: parent.id, sortOrder: j }, update: { name: children[j]!, parentId: parent.id, sortOrder: j, isActive: true } }); if (j === 0) categoryIds.set(`${slug}-first`, child.id); }
  }
  for (const [index, demo] of demoVendors.entries()) {
    const user = await prisma.user.upsert({ where: { email: demo.email }, create: { username: demo.username, name: demo.name, email: demo.email, isVerified: false, emailVerified: false, role: "VENDOR", image: demo.image }, update: { username: demo.username, name: demo.name, role: "VENDOR" } });
    const vendor = await prisma.vendor.upsert({ where: { userId: user.id }, create: { userId: user.id, businessName: demo.businessName, slug: demo.slug, businessType: demo.type, description: `Development demo profile for ${demo.businessName}. Replace with real business details.`, verificationStatus: "APPROVED", profileImage: demo.image }, update: { businessName: demo.businessName, isActive: true } });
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
  console.info("Seeded Blook development categories and demo profiles. Demo users have no login credentials and are not verified.");
}
main().finally(() => prisma.$disconnect());
