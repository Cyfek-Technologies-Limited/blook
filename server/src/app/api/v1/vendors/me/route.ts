import { z } from "zod";
import { bindApi } from "@/lib/route-handler";
import { ok } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/request";

function validTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const endpoint = bindApi(async ({ request }) => {
  const auth = await requireUser(request);
  if ("response" in auth) return auth.response;

  if (request.method === "GET") {
    const vendor = await prisma.vendor.findUnique({
      where: { userId: auth.user.id },
      include: {
        primaryCategory: true,
        serviceCategories: { where: { kind: "SERVICE", isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] },
        locations: { where: { isActive: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
        services: { orderBy: { createdAt: "asc" }, include: { category: true, staff: { select: { id: true, name: true } } } },
        hours: { orderBy: { dayOfWeek: "asc" } },
        staff: {
          where: { isActive: true },
          orderBy: { createdAt: "asc" },
          include: { services: { select: { id: true, name: true } }, hours: { orderBy: { dayOfWeek: "asc" } } },
        },
      },
    });
    return ok(vendor);
  }

  if (request.method === "POST") {
    const input = z.object({
      businessName: z.string().min(2).max(120),
      slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      description: z.string().max(5000).optional(),
      businessEmail: z.email().optional(),
      businessPhone: z.string().max(30).optional(),
      timezone: z.string().refine(validTimezone, "Timezone must be a valid IANA timezone").default("Africa/Lagos"),
      businessType: z.enum(["INDEPENDENT_STYLIST", "SALON", "BARBERSHOP", "NAIL_STUDIO", "LASH_STUDIO", "MAKEUP_STUDIO", "BROW_STUDIO", "OTHER"]).default("INDEPENDENT_STYLIST"),
    }).parse(await request.json().catch(() => ({})));

    const vendor = await prisma.vendor.create({ data: { ...input, userId: auth.user.id } });
    await prisma.user.update({ where: { id: auth.user.id }, data: { role: "VENDOR" } });
    return ok(vendor, 201);
  }

  return new Response(null, { status: 405 });
});

export const GET = endpoint;
export const POST = endpoint;
